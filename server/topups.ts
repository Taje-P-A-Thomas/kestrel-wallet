// Adding demo money: from the demo debit card, or from a PayPal sandbox payment that the server has
// checked with PayPal first. Each PayPal order id can add money once only.
import { isOrderId, isRef } from '../src/lib/paypal';
import { verifyPaypalOrder } from '../src/lib/paypalVerify';
import type { User } from './auth';
import { transaction } from './db';
import { HttpError } from './http';
import { accountOf, balanceCents, post, systemAccount } from './ledger';
import * as v from './validate';

export const MAX_TOPUP = 1_000_000;
/** Most a person can add from the demo card in 24 hours. */
export const DAILY_CARD_TOPUP = 2_000_000;

type Verify = typeof verifyPaypalOrder;

export async function topUp(user: User, body: Record<string, unknown>, verify: Verify = verifyPaypalOrder) {
  const amount = v.cents(body.amountCents, { max: MAX_TOPUP });
  const method = body.method === 'paypal' ? 'paypal' : 'card';
  let orderId: string | null = null;
  if (method === 'paypal') {
    if (!isOrderId(body.orderId) || !isRef(body.ref)) {
      throw new HttpError(400, 'A PayPal top-up needs its order id and reference.', 'bad_paypal');
    }
    orderId = body.orderId;
    const check = await verify(orderId, amount / 100, body.ref);
    if (!check.ok)
      throw new HttpError(
        409,
        `PayPal didn't confirm this payment (${check.reason}). Nothing was added.`,
        'paypal_rejected',
      );
    if (check.status !== 'verified') {
      throw new HttpError(
        503,
        "The server couldn't check this payment with PayPal right now, so nothing was added. Try again soon.",
        'paypal_unverified',
      );
    }
  }
  return transaction(async (c) => {
    const main = await accountOf(c, user.id);
    if (orderId) {
      const used = await c.query('select 1 from journal where paypal_order_id = $1', [orderId]);
      if (used.rowCount) throw new HttpError(409, 'That PayPal payment was already added.', 'paypal_used');
    } else if (user.kind === 'person') {
      const { rows } = await c.query<{ total: string }>(
        `select coalesce(sum(e.amount_cents), 0) as total from entries e join journal j on j.id = e.journal_id
         where e.account_id = $1 and j.kind = 'topup' and j.paypal_order_id is null and j.created_at > now() - interval '24 hours'`,
        [main],
      );
      if (Number(rows[0].total) + amount > DAILY_CARD_TOPUP) {
        throw new HttpError(
          409,
          `You can add up to ${v.usd(DAILY_CARD_TOPUP)} from the demo card in 24 hours.`,
          'daily_limit',
        );
      }
    }
    let journalId: number;
    try {
      journalId = await post(
        c,
        {
          kind: 'topup',
          title: orderId ? 'Top up · PayPal (test sandbox)' : 'Top up · Debit card ••42',
          category: 'income',
          note: orderId ? 'PayPal sandbox test, checked with PayPal' : 'Demo card, no real money',
          createdBy: user.id,
          paypalOrderId: orderId,
        },
        [
          { accountId: await systemAccount(c, 'funding'), cents: -amount },
          { accountId: main, cents: amount },
        ],
      );
    } catch (e) {
      // Two returns from PayPal at once: the unique order id lets only one through.
      if ((e as { code?: string }).code === '23505')
        throw new HttpError(409, 'That PayPal payment was already added.', 'paypal_used');
      throw e;
    }
    return { id: `j${journalId}`, balanceCents: await balanceCents(c, main) };
  });
}
