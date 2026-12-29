// Accounts and sessions. Passwords are hashed with scrypt and a per-user salt; a session is a random
// 32-byte token that the app keeps, while the server stores only its SHA-256 hash.
import { createHash, randomBytes, scrypt, timingSafeEqual, type BinaryLike, type ScryptOptions } from 'node:crypto';
import { db, transaction, type Db } from './db';
import { HttpError } from './http';
import { post, systemAccount } from './ledger';
import { ensureDemo, DEMO_HANDLE } from './seed';
import * as v from './validate';

const SESSION_DAYS = 30;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
/** Sign-in and sign-up tries allowed from one IP in ten minutes. */
export const AUTH_LIMIT = 10;
/** Demo sign-ins allowed from one IP in ten minutes. */
export const DEMO_LIMIT = 30;
/** Demo money every new account starts with. */
export const WELCOME_CENTS = 25_000;

export type Role = 'user' | 'admin';
export type UserKind = 'person' | 'demo' | 'sample';
export type User = { id: number; email: string | null; handle: string; name: string; role: Role; kind: UserKind };

function scryptAsync(pw: BinaryLike, salt: BinaryLike, len: number, opts: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(pw, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** "scrypt$<salt>$<hash>", both base64. */
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Compares in constant time. A missing or malformed hash never matches. */
export async function verifyPassword(pw: string, stored: string | null) {
  const [scheme, salt, hash] = (stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash) {
    // Spend the same time as a real check, so a missing account can't be told apart by timing.
    await scryptAsync(pw, 'kestrel-no-user', 64, SCRYPT);
    return false;
  }
  const expected = Buffer.from(hash, 'base64');
  const key = await scryptAsync(pw, Buffer.from(salt, 'base64'), expected.length, SCRYPT);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

const userCols = 'id, email, handle, name, role, kind';
type UserRow = { id: string; email: string | null; handle: string; name: string; role: Role; kind: UserKind };
export const toUser = (r: UserRow): User => ({ ...r, id: Number(r.id) });

/** Emails in ADMIN_EMAILS (comma separated) get the admin role when they sign up or sign in. */
export function adminEmails(env: Record<string, string | undefined> = process.env) {
  return new Set(
    (env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Counts this IP's recent tries and records this one; throws 429 when over the limit. */
export async function rateLimit(dbc: Db, ip: string, action: 'auth' | 'demo', limit: number) {
  const { rows } = await dbc.query<{ n: string }>(
    `select count(*) as n from auth_attempts where ip = $1 and action = $2 and at > now() - interval '10 minutes'`,
    [ip, action],
  );
  if (Number(rows[0].n) >= limit) {
    throw new HttpError(429, 'Too many tries from this network. Wait ten minutes, then try again.', 'rate_limited');
  }
  await dbc.query('insert into auth_attempts (ip, action) values ($1, $2)', [ip, action]);
  if (Math.random() < 0.05) await dbc.query(`delete from auth_attempts where at < now() - interval '1 day'`);
}

/** Starts a session and returns its token (shown once, to the app). */
export async function createSession(dbc: Db, userId: number) {
  const token = randomBytes(32).toString('base64url');
  await dbc.query(
    `insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`,
    [tokenHash(token), userId],
  );
  return token;
}

/** Creates a user's main and savings accounts and card. */
export async function openWallet(dbc: Db, userId: number) {
  await dbc.query(
    `insert into accounts (user_id, kind) values ($1, 'main'), ($1, 'savings') on conflict (user_id, kind) do nothing`,
    [userId],
  );
  await dbc.query('insert into cards (user_id) values ($1) on conflict (user_id) do nothing', [userId]);
}

/** A handle made from the name when none was chosen, e.g. "Maya Chen" → "@mayachen" or "@mayachen42". */
async function freeHandle(dbc: Db, wanted: string | null, fullName: string) {
  if (wanted) {
    const { rowCount } = await dbc.query('select 1 from users where handle = $1', [wanted]);
    if (rowCount) throw new HttpError(409, `${wanted} is taken. Try another handle.`, 'handle_taken');
    return wanted;
  }
  const base = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 14)
    .padEnd(3, 'x');
  for (let i = 0; i < 6; i++) {
    const h = `@${base}${i ? Math.floor(Math.random() * 9000 + 100) : ''}`;
    const { rowCount } = await dbc.query('select 1 from users where handle = $1', [h]);
    if (!rowCount) return h;
  }
  return `@${base}${randomBytes(3).toString('hex')}`;
}

export async function signUp(body: Record<string, unknown>, ip: string) {
  const mail = v.email(body.email);
  const pw = v.password(body.password);
  const fullName = v.name(body.name);
  const wanted = body.handle ? v.handle(body.handle) : null;
  await rateLimit(db, ip, 'auth', AUTH_LIMIT);
  const hash = await hashPassword(pw);
  const role: Role = adminEmails().has(mail) ? 'admin' : 'user';
  return transaction(async (c) => {
    const taken = await c.query('select 1 from users where email = $1', [mail]);
    if (taken.rowCount)
      throw new HttpError(409, 'An account with that email already exists. Sign in instead.', 'email_taken');
    const h = await freeHandle(c, wanted, fullName);
    const { rows } = await c.query<UserRow>(
      `insert into users (email, handle, name, password_hash, role) values ($1, $2, $3, $4, $5) returning ${userCols}`,
      [mail, h, fullName, hash, role],
    );
    const user = toUser(rows[0]);
    await openWallet(c, user.id);
    const { rows: acct } = await c.query<{ id: string }>(
      `select id from accounts where user_id = $1 and kind = 'main'`,
      [user.id],
    );
    await post(c, { kind: 'welcome', title: 'Welcome credit (demo money)', category: 'income', createdBy: user.id }, [
      { accountId: await systemAccount(c, 'funding'), cents: -WELCOME_CENTS },
      { accountId: Number(acct[0].id), cents: WELCOME_CENTS },
    ]);
    return { user, token: await createSession(c, user.id) };
  });
}

export async function signIn(body: Record<string, unknown>, ip: string) {
  const mail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const pw = typeof body.password === 'string' ? body.password : '';
  if (!mail || !pw) throw new HttpError(400, 'Enter your email and password.', 'missing');
  await rateLimit(db, ip, 'auth', AUTH_LIMIT);
  const { rows } = await db.query<UserRow & { password_hash: string | null }>(
    `select ${userCols}, password_hash from users where email = $1 and kind = 'person'`,
    [mail],
  );
  const ok = await verifyPassword(pw, rows[0]?.password_hash ?? null);
  if (!rows[0] || !ok) throw new HttpError(401, "That email and password don't match an account.", 'bad_login');
  let user = toUser(rows[0]);
  const shouldBeAdmin = adminEmails().has(mail);
  if (shouldBeAdmin && user.role !== 'admin') {
    await db.query(`update users set role = 'admin' where id = $1`, [user.id]);
    user = { ...user, role: 'admin' };
  }
  return { user, token: await createSession(db, user.id) };
}

/** One tap into the shared demo account (reset when it gets old or crowded). */
export async function demoSignIn(ip: string) {
  await rateLimit(db, ip, 'demo', DEMO_LIMIT);
  await ensureDemo();
  const { rows } = await db.query<UserRow>(`select ${userCols} from users where handle = $1`, [DEMO_HANDLE]);
  const user = toUser(rows[0]);
  return { user, token: await createSession(db, user.id) };
}

/** The signed-in user for a bearer token, or null when it's unknown or expired. */
export async function userForToken(token: string | null) {
  if (!token) return null;
  const { rows } = await db.query<UserRow>(
    `select u.id, u.email, u.handle, u.name, u.role, u.kind from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash(token)],
  );
  return rows[0] ? toUser(rows[0]) : null;
}

/** The signed-in user, or a 401 the app answers by asking to sign in again. */
export async function requireUser(token: string | null) {
  const user = await userForToken(token);
  if (!user) throw new HttpError(401, 'Your session has ended. Sign in again.', 'signed_out');
  return user;
}

export async function signOut(token: string | null) {
  if (token) await db.query('delete from sessions where token_hash = $1', [tokenHash(token)]);
  if (Math.random() < 0.05) await db.query('delete from sessions where expires_at < now()');
}

/** What the app shows about the signed-in user. The demo account sees a sandboxed admin view. */
export function publicUser(u: User) {
  return {
    handle: u.handle,
    name: u.name,
    email: u.kind === 'demo' ? null : u.email,
    role: u.role,
    demo: u.kind === 'demo',
    admin: u.role === 'admin' ? ('full' as const) : u.kind === 'demo' ? ('sandbox' as const) : null,
  };
}
