// GET /api/insights?monthsBack=0..5&tz=<minutes from Date#getTimezoneOffset()> → spending insights from the ledger
import { cleanOffset } from '../src/lib/insights';
import { requireUser } from '../server/auth';
import { db } from '../server/db';
import { bearer, preflight, reply, route } from '../server/http';
import { insightsFor } from '../server/insights';

export const OPTIONS = preflight;

export const GET = route(async (request) => {
  const user = await requireUser(bearer(request));
  const p = new URL(request.url).searchParams;
  return reply(
    await insightsFor(db, user.id, {
      tzOffset: cleanOffset(p.get('tz')),
      monthsBack: Number(p.get('monthsBack')) || 0,
    }),
  );
});
