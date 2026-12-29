// Sending money between Kestrel users. Both accounts are locked (in id order) before the balance
// check, and an idempotency key per sender means a double tap or a retry can never send twice.
import type { PoolClient } from 'pg';
import type { User } from './auth';
import { transaction, type Db } from './db';
import { HttpError } from './http';
import { accountOf, balanceCents, lockAccounts, post } from './ledger';
import * as v from './validate';

/** The most one transfer can move, and the most a person can send in 24 hours. */
export const MAX_TRANSFER = 500_000;
export const DAILY_SEND_LIMIT = 1_000_000;

export type Person = { id: number; handle: string; name: string; kind: User['kind'] };

/** Finds a person by @handle or email. Only their handle and name ever go back to the app. */
export async function findPerson(db: Db, raw: unknown): Promise<Person> {
  const who = v.recipient(raw);
  const { rows } = await db.query<{ id: string; handle: string; name: string; kind: User['kind'] }>(
    'email' in who
      ? `select id, handle, name, kind from users where email = $1`
      : `select id, handle, name, kind from users where handle = $1`,
    ['email' in who ? who.email : who.handle],
  );
  if (!rows[0]) throw new HttpError(404, 'No Kestrel user has that handle or email.', 'no_user');
  return { ...rows[0], id: Number(rows[0].id) };
}

/**
 * The shared demo account is a sandbox: it can only pay and ask the sample people, and nobody
 * else can pay it or ask it for money, so a reset never touches a real user's history.
 */
export function checkSandbox(from: Pick<User, 'id' | 'kind'>, to: Person) {
  if (from.id === to.id) throw new HttpError(400, "You can't send money to yourself.", 'self');
  if (from.kind === 'demo' && to.kind !== 'sample') {
    throw new HttpError(403, 'The demo account can only pay the sample contacts.', 'sandbox');
  }
  if (to.kind === 'demo' && from.kind !== 'sample') {
    throw new HttpError(403, 'The shared demo account can’t receive money.', 'sandbox');
  }
}

export type SendInput = { to: unknown; amountCents: unknown; note?: unknown; idempotencyKey: unknown };

type Sent = { journalId: number; replayed: boolean; to: Person; amountCents: number; balanceCents: number };

/** Moves money from `from` to a person. Runs its own transaction unless one is passed in. */
export async function send(from: User, input: SendInput, client?: PoolClient): Promise<Sent> {
  const amount = v.cents(input.amountCents, { max: MAX_TRANSFER });
  const memo = v.note(input.note);
  const key = v.idempotencyKey(input.idempotencyKey);
  const run = async (c: PoolClient): Promise<Sent> => {
    const to = await findPerson(c, input.to);
    checkSandbox(from, to);
    const fromAcct = await accountOf(c, from.id);
    const toAcct = await accountOf(c, to.id);
    await lockAccounts(c, [fromAcct, toAcct]);
    // With the sender's account locked, a retry with the same key finds the first send here.
    const prior = await c.query<{ id: string; amount: string; payee: string }>(
      `select j.id, -e.amount_cents as amount, (select a.user_id from entries e2 join accounts a on a.id = e2.account_id
         where e2.journal_id = j.id and e2.amount_cents > 0 limit 1) as payee
       from journal j join entries e on e.journal_id = j.id and e.account_id = $3
       where j.created_by = $1 and j.idempotency_key = $2`,
      [from.id, key, fromAcct],
    );
    if (prior.rows[0]) {
      const p = prior.rows[0];
      if (Number(p.amount) !== amount || Number(p.payee) !== to.id) {
        throw new HttpError(409, 'That payment key was already used for a different payment.', 'key_reused');
      }
      return {
        journalId: Number(p.id),
        replayed: true,
        to,
        amountCents: amount,
        balanceCents: await balanceCents(c, fromAcct),
      };
    }
    const balance = await balanceCents(c, fromAcct);
    if (amount > balance)
      throw new HttpError(409, `That's more than your balance of ${v.usd(balance)}.`, 'insufficient');
    if (from.kind === 'person') {
      const { rows } = await c.query<{ total: string }>(
        `select coalesce(sum(-e.amount_cents), 0) as total from entries e join journal j on j.id = e.journal_id
         where e.account_id = $1 and j.kind = 'transfer' and e.amount_cents < 0 and j.created_at > now() - interval '24 hours'`,
        [fromAcct],
      );
      if (Number(rows[0].total) + amount > DAILY_SEND_LIMIT) {
        throw new HttpError(409, `You can send up to ${v.usd(DAILY_SEND_LIMIT)} in 24 hours.`, 'daily_limit');
      }
    }
    const journalId = await post(
      c,
      {
        kind: 'transfer',
        title: 'Transfer',
        category: 'transfer',
        note: memo,
        createdBy: from.id,
        idempotencyKey: key,
      },
      [
        { accountId: fromAcct, cents: -amount },
        { accountId: toAcct, cents: amount },
      ],
    );
    return { journalId, replayed: false, to, amountCents: amount, balanceCents: balance - amount };
  };
  return client ? run(client) : transaction(run);
}

/** Moves money between the user's own main account and savings vault. */
export async function moveSavings(user: User, amountCents: unknown, direction: 'in' | 'out' = 'in') {
  const amount = v.cents(amountCents, { max: 10_000_000 });
  return transaction(async (c) => {
    const main = await accountOf(c, user.id);
    const savings = await accountOf(c, user.id, 'savings');
    await lockAccounts(c, [main, savings]);
    const source = direction === 'in' ? main : savings;
    const available = await balanceCents(c, source);
    if (amount > available) {
      throw new HttpError(409, `That's more than the ${v.usd(available)} available.`, 'insufficient');
    }
    await post(
      c,
      {
        kind: 'savings',
        title: direction === 'in' ? 'To Savings vault' : 'From Savings vault',
        category: 'transfer',
        createdBy: user.id,
      },
      [
        { accountId: main, cents: direction === 'in' ? -amount : amount },
        { accountId: savings, cents: direction === 'in' ? amount : -amount },
      ],
    );
    return { balanceCents: await balanceCents(c, main), savingsCents: await balanceCents(c, savings) };
  });
}
