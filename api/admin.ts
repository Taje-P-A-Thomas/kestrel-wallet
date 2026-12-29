// GET /api/admin → stats, recent transfers and users (admins: everyone; the demo: its sandbox only)
// POST /api/admin { action: 'flag' | 'unflag', id, reason? } | { action: 'reverse', id, reason? }
import { flag, overview, reverse } from '../server/admin';
import { requireUser } from '../server/auth';
import { bearer, HttpError, preflight, readJson, reply, route } from '../server/http';

export const OPTIONS = preflight;

export const GET = route(async (request) => reply(await overview(await requireUser(bearer(request)))));

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  const body = await readJson(request);
  if (body.action === 'flag' || body.action === 'unflag') return reply(await flag(user, body));
  if (body.action === 'reverse') return reply(await reverse(user, body));
  throw new HttpError(400, 'Unknown action.', 'bad_action');
});
