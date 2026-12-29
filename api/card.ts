// GET /api/card → the card's switches and limit · PATCH /api/card { frozen?, online?, contactless?, limitCents? }
// POST /api/card { action: 'test-payment', channel: 'online' | 'contactless', amountCents? } → approved or declined
import { requireUser } from '../server/auth';
import { getCard, testCardPayment, updateCard } from '../server/cards';
import { db } from '../server/db';
import { bearer, HttpError, preflight, readJson, reply, route } from '../server/http';

export const OPTIONS = preflight;

export const GET = route(async (request) => {
  const user = await requireUser(bearer(request));
  return reply({ card: await getCard(db, user.id) });
});

export const PATCH = route(async (request) => {
  const user = await requireUser(bearer(request));
  return reply({ card: await updateCard(user, await readJson(request)) });
});

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  const body = await readJson(request);
  if (body.action !== 'test-payment') throw new HttpError(400, 'Unknown action.', 'bad_action');
  return reply(await testCardPayment(user, body));
});
