// GET /api/transactions?q=&filter=all|in|out|<category>&cursor=&limit=  → a page of history, searched on the server
// GET /api/transactions?id=j123 → one receipt
import { requireUser } from '../server/auth';
import { db } from '../server/db';
import { listHistory, oneTx } from '../server/history';
import { bearer, preflight, reply, route } from '../server/http';

export const OPTIONS = preflight;

export const GET = route(async (request) => {
  const user = await requireUser(bearer(request));
  const p = new URL(request.url).searchParams;
  const id = p.get('id');
  if (id) return reply({ item: await oneTx(db, user.id, id) });
  return reply(
    await listHistory(db, user.id, {
      q: p.get('q') || '',
      filter: p.get('filter') || 'all',
      cursor: p.get('cursor') || undefined,
      limit: Number(p.get('limit')) || 40,
    }),
  );
});
