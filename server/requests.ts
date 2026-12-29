// Requesting money: ask another Kestrel user, who can pay (a normal transfer) or decline. The
// sample people answer demo requests straight away, so the flow can be tried end to end.
import type { User } from './auth';
import { db, transaction, type Db } from './db';
import { HttpError } from './http';
import { checkSandbox, findPerson, MAX_TRANSFER, send } from './transfers';
import * as v from './validate';

/** Sample people pay requests up to this amount at once. */
export const SAMPLE_AUTO_PAY = 25_000;
const MAX_PENDING = 20;

export type ApiRequest = {
  id: string;
  direction: 'incoming' | 'outgoing';
  person: { handle: string; name: string };
  amountCents: number;
  note: string | null;
  status: 'pending' | 'paid' | 'declined' | 'cancelled';
  at: number;
  resolvedAt: number | null;
};

type Row = {
  id: string;
  requester_id: string;
  amount_cents: string;
  note: string | null;
  status: ApiRequest['status'];
  created_at: Date;
  resolved_at: Date | null;
  handle: string;
  name: string;
};

const toApi = (r: Row, me: number): ApiRequest => ({
  id: `r${r.id}`,
  direction: Number(r.requester_id) === me ? 'outgoing' : 'incoming',
  person: { handle: r.handle, name: r.name },
  amountCents: Number(r.amount_cents),
  note: r.note,
  status: r.status,
  at: r.created_at.getTime(),
  resolvedAt: r.resolved_at ? r.resolved_at.getTime() : null,
});

/** Incoming requests still waiting, then the latest 20 either way. */
export async function listRequests(dbc: Db, user: User) {
  const { rows } = await dbc.query<Row>(
    `select r.*, u.handle, u.name from money_requests r
     join users u on u.id = case when r.requester_id = $1 then r.payer_id else r.requester_id end
     where r.requester_id = $1 or r.payer_id = $1
     order by (r.status = 'pending' and r.payer_id = $1) desc, r.created_at desc
     limit 30`,
    [user.id],
  );
  return rows.map((r) => toApi(r, user.id));
}

const idOf = (raw: unknown) => {
  const m = typeof raw === 'string' ? /^r(\d{1,18})$/.exec(raw) : null;
  if (!m) throw new HttpError(404, 'Request not found.', 'not_found');
  return m[1];
};

export async function createRequest(user: User, body: Record<string, unknown>) {
  const amount = v.cents(body.amountCents, { max: MAX_TRANSFER });
  const memo = v.note(body.note);
  const payer = await findPerson(db, body.from);
  checkSandbox(user, payer);
  const { rows: open } = await db.query<{ n: string }>(
    `select count(*) as n from money_requests where requester_id = $1 and status = 'pending'`,
    [user.id],
  );
  if (Number(open[0].n) >= MAX_PENDING) {
    throw new HttpError(409, 'You have 20 requests waiting. Cancel some first.', 'too_many');
  }
  const { rows } = await db.query<{ id: string }>(
    `insert into money_requests (requester_id, payer_id, amount_cents, note) values ($1, $2, $3, $4) returning id`,
    [user.id, payer.id, amount, memo],
  );
  const id = `r${rows[0].id}`;
  if (payer.kind === 'sample' && amount <= SAMPLE_AUTO_PAY) {
    const sample: User = {
      id: payer.id,
      handle: payer.handle,
      name: payer.name,
      email: null,
      role: 'user',
      kind: 'sample',
    };
    // The sample person pays at once; if they can't (their balance ran low), it just stays pending.
    await payRequest(sample, id).catch(() => {});
  }
  return id;
}

/** The payer pays a pending request: one transfer, keyed by the request, so it can't be paid twice. */
export async function payRequest(user: User, rawId: unknown) {
  const id = idOf(rawId);
  return transaction(async (c) => {
    const { rows } = await c.query<{
      requester_id: string;
      payer_id: string;
      amount_cents: string;
      note: string | null;
      status: string;
      handle: string;
    }>(
      `select r.requester_id, r.payer_id, r.amount_cents, r.note, r.status, u.handle from money_requests r
       join users u on u.id = r.requester_id where r.id = $1 for update of r`,
      [id],
    );
    const r = rows[0];
    if (!r || Number(r.payer_id) !== user.id) throw new HttpError(404, 'Request not found.', 'not_found');
    if (r.status !== 'pending') throw new HttpError(409, `This request was already ${r.status}.`, 'not_pending');
    const sent = await send(
      user,
      { to: r.handle, amountCents: Number(r.amount_cents), note: r.note, idempotencyKey: `request-${id}` },
      c,
    );
    await c.query(`update money_requests set status = 'paid', journal_id = $2, resolved_at = now() where id = $1`, [
      id,
      sent.journalId,
    ]);
    return sent;
  });
}

/** The payer declines, or the requester cancels, a pending request. */
export async function closeRequest(user: User, rawId: unknown, how: 'declined' | 'cancelled') {
  const id = idOf(rawId);
  const who = how === 'declined' ? 'payer_id' : 'requester_id';
  const { rowCount } = await db.query(
    `update money_requests set status = $3, resolved_at = now() where id = $1 and ${who} = $2 and status = 'pending'`,
    [id, user.id, how],
  );
  if (!rowCount) throw new HttpError(409, 'That request is no longer waiting.', 'not_pending');
}
