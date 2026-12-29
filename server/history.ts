// Transaction history for the signed-in user's main account: server-side search, filters by
// direction or category, and keyset pagination (newest first).
import type { Db } from './db';
import { HttpError } from './http';
import { accountOf } from './ledger';

/** One line of history as the app receives it. Amounts are in cents; negative means money out. */
export type ApiTx = {
  id: string;
  kind: string;
  title: string;
  category: string;
  amountCents: number;
  at: number;
  note: string | null;
  status: 'completed' | 'pending' | 'reversed';
  flagged: boolean;
  counterparty: { handle: string; name: string } | null;
};

type Row = {
  id: string;
  kind: string;
  title: string;
  category: string;
  note: string | null;
  status: ApiTx['status'];
  flagged: boolean;
  created_at: Date;
  amount_cents: string;
  cp_handle: string | null;
  cp_name: string | null;
  at_us: string;
};

const CATEGORIES = new Set([
  'food',
  'groceries',
  'transport',
  'shopping',
  'bills',
  'entertainment',
  'income',
  'transfer',
]);

/** The line's title from the user's side of it: "To Maya Chen", "From Jordan Reid", or the merchant. */
export function titleFor(r: Pick<Row, 'kind' | 'title' | 'cp_name'>, cents: number) {
  if (r.kind === 'transfer' && r.cp_name) return cents < 0 ? `To ${r.cp_name}` : `From ${r.cp_name}`;
  if (r.kind === 'reversal' && r.cp_name) return `Reversed transfer · ${r.cp_name}`;
  if (r.kind === 'savings') return cents < 0 ? 'To Savings vault' : 'From Savings vault';
  return r.title;
}

export function toApiTx(r: Row): ApiTx {
  const cents = Number(r.amount_cents);
  return {
    id: `j${r.id}`,
    kind: r.kind,
    title: titleFor(r, cents),
    category: r.category,
    amountCents: cents,
    at: r.created_at.getTime(),
    note: r.note,
    status: r.status,
    flagged: r.flagged,
    counterparty: r.cp_handle && r.cp_name ? { handle: r.cp_handle, name: r.cp_name } : null,
  };
}

const SELECT = `
  select j.id, j.kind, j.title, j.category, j.note, j.status, j.flagged, j.created_at, e.amount_cents,
         (extract(epoch from j.created_at) * 1000000)::bigint as at_us,
         cp.handle as cp_handle, cp.name as cp_name
  from entries e
  join journal j on j.id = e.journal_id
  left join lateral (
    select u.handle, u.name from entries e2
    join accounts a2 on a2.id = e2.account_id
    join users u on u.id = a2.user_id
    where e2.journal_id = j.id and e2.account_id <> e.account_id and a2.kind = 'main'
    limit 1
  ) cp on true
  where e.account_id = $1`;

/** Escapes LIKE wildcards so a search for "50%" means the text "50%". */
const likeText = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export type HistoryQuery = { q?: string; filter?: string; cursor?: string; limit?: number };

/** A page of history. `next` is the cursor for the following page, or null at the end. */
export async function listHistory(db: Db, userId: number, opts: HistoryQuery = {}) {
  const account = await accountOf(db, userId);
  const values: unknown[] = [account];
  let where = '';
  const q = (opts.q || '').trim().slice(0, 60);
  if (q) {
    values.push(likeText(q));
    const p = `$${values.length}`;
    where += ` and (j.title ilike ${p} or j.note ilike ${p} or cp.name ilike ${p} or cp.handle ilike ${p})`;
  }
  const f = opts.filter || 'all';
  if (f === 'in') where += ' and e.amount_cents > 0';
  else if (f === 'out') where += ' and e.amount_cents < 0';
  else if (f !== 'all') {
    if (!CATEGORIES.has(f)) throw new HttpError(400, 'Unknown filter.', 'bad_filter');
    values.push(f);
    where += ` and j.category = $${values.length}`;
  }
  if (opts.cursor) {
    const m = /^(\d{1,18})_(\d{1,18})$/.exec(opts.cursor);
    if (!m) throw new HttpError(400, 'Bad page cursor.', 'bad_cursor');
    values.push(m[1], m[2]);
    const at = `timestamptz 'epoch' + $${values.length - 1}::bigint * interval '1 microsecond'`;
    where += ` and (j.created_at, j.id) < (${at}, $${values.length}::bigint)`;
  }
  const limit = Math.min(Math.max(Math.floor(opts.limit || 40), 1), 100);
  values.push(limit + 1);
  const { rows } = await db.query<Row>(
    `${SELECT}${where} order by j.created_at desc, j.id desc limit $${values.length}`,
    values,
  );
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map(toApiTx),
    next: rows.length > limit && last ? `${last.at_us}_${last.id}` : null,
  };
}

/** One line of the user's own history, for the receipt screen; 404 for anyone else's. */
export async function oneTx(db: Db, userId: number, id: string) {
  const m = /^j(\d{1,18})$/.exec(id);
  if (!m) throw new HttpError(404, 'Payment not found.', 'not_found');
  const account = await accountOf(db, userId);
  const { rows } = await db.query<Row>(`${SELECT} and j.id = $2`, [account, m[1]]);
  if (!rows[0]) throw new HttpError(404, 'Payment not found.', 'not_found');
  return toApiTx(rows[0]);
}
