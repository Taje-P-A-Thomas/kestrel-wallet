// The double-entry core: posting a journal (whose entries must add up to zero), reading a balance
// as the sum of an account's entries, and locking account rows before money leaves them.
import type { Db } from './db';
import { HttpError } from './http';

export type AccountKind = 'main' | 'savings' | 'funding' | 'merchants';
export type JournalKind = 'transfer' | 'topup' | 'spend' | 'savings' | 'reversal' | 'opening' | 'salary' | 'welcome';

export type JournalInput = {
  kind: JournalKind;
  title: string;
  category: string;
  note?: string | null;
  status?: 'completed' | 'pending';
  createdBy?: number | null;
  idempotencyKey?: string | null;
  paypalOrderId?: string | null;
  reverses?: number | null;
  at?: Date;
};

export type Leg = { accountId: number; cents: number };

/** The id of a user's main or savings account. */
export async function accountOf(db: Db, userId: number, kind: 'main' | 'savings' = 'main') {
  const { rows } = await db.query<{ id: string }>('select id from accounts where user_id = $1 and kind = $2', [
    userId,
    kind,
  ]);
  if (!rows[0]) throw new HttpError(404, 'That wallet has no account yet.', 'no_account');
  return Number(rows[0].id);
}

/** The id of a system account: where demo top-ups come from, or where card spending goes. */
export async function systemAccount(db: Db, kind: 'funding' | 'merchants') {
  const { rows } = await db.query<{ id: string }>('select id from accounts where user_id is null and kind = $1', [
    kind,
  ]);
  if (!rows[0]) throw new Error(`system account ${kind} missing`);
  return Number(rows[0].id);
}

/** An account's balance in cents: always the sum of its entries. */
export async function balanceCents(db: Db, accountId: number) {
  const { rows } = await db.query<{ total: string }>(
    'select coalesce(sum(amount_cents), 0) as total from entries where account_id = $1',
    [accountId],
  );
  return Number(rows[0].total);
}

/**
 * Locks account rows (always in id order, so two transfers can't deadlock) until the transaction
 * ends. A second send from the same account waits here, then sees the first one's entries.
 */
export async function lockAccounts(db: Db, ids: number[]) {
  await db.query('select id from accounts where id = any($1::bigint[]) order by id for update', [
    [...new Set(ids)].sort((a, b) => a - b),
  ]);
}

/** Checks that legs balance: at least two, none zero, whole cents, adding up to zero. */
export function assertBalanced(legs: Leg[]) {
  if (legs.length < 2) throw new Error('a journal needs at least two entries');
  let sum = 0;
  for (const l of legs) {
    if (!Number.isSafeInteger(l.cents) || l.cents === 0) throw new Error('entries must be whole, non-zero cents');
    sum += l.cents;
  }
  if (sum !== 0) throw new Error('journal entries must add up to zero');
}

/** Posts one journal and its entries. Call inside a transaction. Returns the journal id. */
export async function post(db: Db, j: JournalInput, legs: Leg[]) {
  assertBalanced(legs);
  const { rows } = await db.query<{ id: string }>(
    `insert into journal (kind, title, category, note, status, created_by, idempotency_key, paypal_order_id, reverses, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10, now())) returning id`,
    [
      j.kind,
      j.title,
      j.category,
      j.note || null,
      j.status || 'completed',
      j.createdBy ?? null,
      j.idempotencyKey ?? null,
      j.paypalOrderId ?? null,
      j.reverses ?? null,
      j.at ?? null,
    ],
  );
  const id = Number(rows[0].id);
  await db.query(
    `insert into entries (journal_id, account_id, amount_cents)
     select $1, a, c from unnest($2::bigint[], $3::bigint[]) as t(a, c)`,
    [id, legs.map((l) => l.accountId), legs.map((l) => l.cents)],
  );
  return id;
}

/** The sum of every entry in the ledger: zero when the books balance. */
export async function ledgerTotal(db: Db) {
  const { rows } = await db.query<{ total: string }>('select coalesce(sum(amount_cents), 0) as total from entries');
  return Number(rows[0].total);
}
