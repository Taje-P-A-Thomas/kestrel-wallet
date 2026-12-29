// POST /api/topup { method: 'card', amountCents } | { method: 'paypal', amountCents, orderId, ref }
// PayPal money is added only after the server confirms the order with PayPal's sandbox.
import { requireUser } from '../server/auth';
import { bearer, preflight, readJson, reply, route } from '../server/http';
import { topUp } from '../server/topups';

export const OPTIONS = preflight;

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  return reply(await topUp(user, await readJson(request)), 201);
});
