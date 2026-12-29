// GET /api/wallet → balances, card, requests, contacts and recent history in one answer.
// POST /api/wallet { action: 'save' | 'withdraw', amountCents } moves money to or from savings;
// { action: 'reset-demo' } resets the shared demo account.
import { requireUser } from '../server/auth';
import { bearer, HttpError, preflight, readJson, reply, route } from '../server/http';
import { resetDemoNow } from '../server/seed';
import { moveSavings } from '../server/transfers';
import { summary } from '../server/wallet';

export const OPTIONS = preflight;

export const GET = route(async (request) => reply(await summary(await requireUser(bearer(request)))));

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  const body = await readJson(request);
  if (body.action === 'save' || body.action === 'withdraw') {
    return reply(await moveSavings(user, body.amountCents, body.action === 'save' ? 'in' : 'out'));
  }
  if (body.action === 'reset-demo') {
    if (user.kind !== 'demo') throw new HttpError(403, 'Only the demo account can be reset.', 'forbidden');
    await resetDemoNow();
    return reply(await summary(user));
  }
  throw new HttpError(400, 'Unknown action.', 'bad_action');
});
