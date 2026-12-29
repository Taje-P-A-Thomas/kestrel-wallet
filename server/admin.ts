// The operations view: recent transfers, flagging, reversing, and the users list.
// Admins (ADMIN_EMAILS) see everyone. The demo account gets a sandboxed copy: only the demo and the
// sample people, so a visitor never sees a real user's name, email or money.
import type { User } from './auth';
import { db, transaction, type Db } from './db';
import { HttpError, str } from './http';
import { balanceCents, ledgerTotal, lockAccounts, post } from './ledger';

export type Scope = 'full' | 'sandbox';

export function scopeFor(user: User): Scope {
  if (user.role === 'admin') return 'full';
  if (user.kind === 'demo') return 'sandbox';
  throw new HttpError(403, 'Only Kestrel admins can open this.', 'forbidden');
}

/** In the sandbox, both sides of a transfer must be the demo or a sample person. */
const sandboxClause = (alias: string) => `${alias}.kind in ('demo', 'sample')`;

const TRANSFERS = (scope: Scope) => `
  select j.id, j.created_at, j.note, j.status, j.flagged, j.flag_reason, j.kind,
         pe.amount_cents, fu.handle as from_handle, fu.name as from_name, tu.handle as to_handle, tu.name as to_name
  from journal j
  join entries ne on ne.journal_id = j.id and ne.amount_cents < 0
  join accounts fa on fa.id = ne.account_id join users fu on fu.id = fa.user_id
  join entries pe on pe.journal_id = j.id and pe.amount_cents > 0
  join accounts ta on ta.id = pe.account_id join users tu on tu.id = ta.user_id
  where j.kind in ('transfer', 'reversal') ${scope === 'sandbox' ? `and ${sandboxClause('fu')} and ${sandboxClause('tu')}` : ''}`;

type TransferRow = {
  id: string;
  created_at: Date;
  note: string | null;
  status: string;
  flagged: boolean;
  flag_reason: string | null;
  kind: string;
  amount_cents: string;
  from_handle: string;
  from_name: string;
  to_handle: string;
  to_name: string;
};

const toTransfer = (r: TransferRow) => ({
  id: `j${r.id}`,
  at: r.created_at.getTime(),
  kind: r.kind,
  amountCents: Number(r.amount_cents),
  from: { handle: r.from_handle, name: r.from_name },
  to: { handle: r.to_handle, name: r.to_name },
  note: r.note,
  status: r.status,
  flagged: r.flagged,
  flagReason: r.flag_reason,
});

export async function overview(user: User) {
  const scope = scopeFor(user);
  const sandbox = scope === 'sandbox';
  const [transfers, users, stats] = await Promise.all([
    db.query<TransferRow>(`${TRANSFERS(scope)} order by j.created_at desc, j.id desc limit 40`),
    db.query<{
      handle: string;
      name: string;
      email: string | null;
      kind: string;
      role: string;
      created_at: Date;
      balance: string;
    }>(
      `select u.handle, u.name, u.email, u.kind, u.role, u.created_at,
              coalesce((select sum(e.amount_cents) from entries e join accounts a on a.id = e.account_id
                        where a.user_id = u.id and a.kind = 'main'), 0) as balance
       from users u ${sandbox ? `where ${sandboxClause('u')}` : ''}
       order by u.created_at desc limit 50`,
    ),
    db.query<{ users: string; transfers: string; volume: string; flagged: string }>(
      `select (select count(*) from users ${sandbox ? `u where ${sandboxClause('u')}` : ''}) as users,
              count(*) filter (where t.created_at > now() - interval '24 hours') as transfers,
              coalesce(sum(t.amount_cents) filter (where t.created_at > now() - interval '24 hours'), 0) as volume,
              count(*) filter (where t.flagged) as flagged
       from (${TRANSFERS(scope)}) t`,
    ),
  ]);
  const s = stats.rows[0];
  return {
    scope,
    stats: {
      users: Number(s.users),
      transfers24h: Number(s.transfers),
      volume24hCents: Number(s.volume),
      flagged: Number(s.flagged),
      // Every journal adds up to zero, so the whole ledger must too.
      ledgerBalanced: (await ledgerTotal(db)) === 0,
    },
    transfers: transfers.rows.map(toTransfer),
    users: users.rows.map((u) => ({
      handle: u.handle,
      name: u.name,
      email: sandbox ? null : u.email,
      kind: u.kind,
      role: u.role,
      joined: u.created_at.getTime(),
      balanceCents: Number(u.balance),
    })),
  };
}

/** Loads one transfer the admin may act on; 404 when it is outside their scope. */
async function transferInScope(dbc: Db, scope: Scope, raw: unknown) {
  const m = typeof raw === 'string' ? /^j(\d{1,18})$/.exec(raw) : null;
  if (!m) throw new HttpError(404, 'Transfer not found.', 'not_found');
  const { rows } = await dbc.query<TransferRow & { from_account: string; to_account: string }>(
    `select t.*, (select account_id from entries where journal_id = t.id and amount_cents < 0) as from_account,
            (select account_id from entries where journal_id = t.id and amount_cents > 0) as to_account
     from (${TRANSFERS(scope)}) t where t.id = $1 and t.kind = 'transfer'`,
    [m[1]],
  );
  if (!rows[0]) throw new HttpError(404, 'Transfer not found.', 'not_found');
  return rows[0];
}

export async function flag(user: User, body: Record<string, unknown>) {
  const scope = scopeFor(user);
  const t = await transferInScope(db, scope, body.id);
  const on = body.action !== 'unflag';
  const reason = on ? str(body.reason, 80) || 'Flagged for review' : null;
  await db.query('update journal set flagged = $2, flag_reason = $3 where id = $1', [t.id, on, reason]);
  return { id: `j${t.id}`, flagged: on, flagReason: reason };
}

/** Sends a completed transfer back, as a new reversal journal; the original is marked reversed. */
export async function reverse(user: User, body: Record<string, unknown>) {
  const scope = scopeFor(user);
  return transaction(async (c) => {
    const t = await transferInScope(c, scope, body.id);
    const from = Number(t.from_account);
    const to = Number(t.to_account);
    await lockAccounts(c, [from, to]);
    const { rows } = await c.query<{ status: string }>('select status from journal where id = $1 for update', [t.id]);
    if (rows[0].status !== 'completed')
      throw new HttpError(409, 'Only a completed transfer can be reversed.', 'not_reversible');
    const amount = Number(t.amount_cents);
    if ((await balanceCents(c, to)) < amount) {
      throw new HttpError(409, "The recipient's balance is too low to reverse this. Flag it instead.", 'insufficient');
    }
    const id = await post(
      c,
      {
        kind: 'reversal',
        title: 'Transfer reversed by Kestrel',
        category: 'transfer',
        note: str(body.reason, 60) || 'Reversed after review',
        createdBy: user.id,
        reverses: Number(t.id),
      },
      [
        { accountId: to, cents: -amount },
        { accountId: from, cents: amount },
      ],
    );
    await c.query(`update journal set status = 'reversed' where id = $1`, [t.id]);
    return { id: `j${t.id}`, reversal: `j${id}`, status: 'reversed' };
  });
}
