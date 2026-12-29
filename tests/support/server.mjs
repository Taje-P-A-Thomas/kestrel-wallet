// Runs the Vercel functions against a local Postgres. Set TEST_DATABASE_URL, e.g.
//   TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/kestrel_wallet_test npm test
// Without it the server tests are skipped (they never fail for lack of a database).
// Each test file gets its own schema, so files can run side by side.
import pg from 'pg';

export const TEST_URL = process.env.TEST_DATABASE_URL || '';
export const skip = TEST_URL ? false : 'TEST_DATABASE_URL is not set';

/** Points the server at a fresh schema and returns helpers to call the api/ routes. */
export async function setupServer(schema) {
  const admin = new pg.Pool({ connectionString: TEST_URL });
  await admin.query(`drop schema if exists ${schema} cascade; create schema ${schema}`);
  await admin.end();
  const sep = TEST_URL.includes('?') ? '&' : '?';
  process.env.DATABASE_URL = `${TEST_URL}${sep}options=${encodeURIComponent(`-c search_path=${schema}`)}`;
  const { closeDb, db } = await import('../../server/db.ts');
  return { closeDb, db };
}

let ipCounter = 0;
/** A fresh IP per caller, so the sign-in rate limit only trips where a test wants it to. */
export const freshIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

/** Calls a route module's handler like Vercel would and returns { status, body }. */
export async function call(mod, method, { body, token, query = '', ip = '10.9.9.9', headers = {} } = {}) {
  const init = {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };
  const res = await mod[method](new Request(`http://localhost/api/x${query}`, init));
  return { status: res.status, body: await res.json() };
}

/** Signs up a new person and returns their token and handle. */
export async function signUp(auth, name = 'Test Person', extra = {}) {
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}.${Math.random().toString(36).slice(2, 8)}@example.com`;
  const r = await call(auth, 'POST', {
    body: { action: 'signup', email, password: 'kestrel123', name, ...extra },
    ip: freshIp(),
  });
  if (r.status !== 201) throw new Error(`sign-up failed: ${JSON.stringify(r.body)}`);
  return { token: r.body.token, handle: r.body.user.handle, email };
}

export const key = () => `k_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
