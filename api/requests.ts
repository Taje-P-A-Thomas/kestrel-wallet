// GET /api/requests → requests to and from you
// POST /api/requests { action: 'create', from, amountCents, note? } | { action: 'pay' | 'decline' | 'cancel', id }
import { requireUser } from '../server/auth';
import { db } from '../server/db';
import { bearer, HttpError, preflight, readJson, reply, route } from '../server/http';
import { closeRequest, createRequest, listRequests, payRequest } from '../server/requests';

export const OPTIONS = preflight;

export const GET = route(async (request) => {
  const user = await requireUser(bearer(request));
  return reply({ items: await listRequests(db, user) });
});

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  const body = await readJson(request);
  switch (body.action) {
    case 'create': {
      const id = await createRequest(user, body);
      return reply({ id, items: await listRequests(db, user) }, 201);
    }
    case 'pay': {
      const sent = await payRequest(user, body.id);
      return reply({ id: `j${sent.journalId}`, balanceCents: sent.balanceCents, items: await listRequests(db, user) });
    }
    case 'decline':
    case 'cancel':
      await closeRequest(user, body.id, body.action === 'decline' ? 'declined' : 'cancelled');
      return reply({ items: await listRequests(db, user) });
    default:
      throw new HttpError(400, 'Unknown action.', 'bad_action');
  }
});
