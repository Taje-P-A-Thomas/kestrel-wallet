// GET /api/transfers?to=@handle|email → who that is (handle and name only), before paying them
// POST /api/transfers { to: '@handle' | email, amountCents, note?, idempotencyKey }
// (or the Idempotency-Key header). Retrying with the same key returns the first result.
import { requireUser } from '../server/auth';
import { db } from '../server/db';
import { bearer, HttpError, preflight, readJson, reply, route } from '../server/http';
import { checkSandbox, findPerson, send } from '../server/transfers';

export const OPTIONS = preflight;

export const GET = route(async (request) => {
  const user = await requireUser(bearer(request));
  const to = new URL(request.url).searchParams.get('to');
  if (!to) throw new HttpError(400, 'Enter an @handle or email.', 'missing');
  const person = await findPerson(db, to);
  checkSandbox(user, person);
  return reply({ person: { handle: person.handle, name: person.name, sample: person.kind === 'sample' } });
});

export const POST = route(async (request) => {
  const user = await requireUser(bearer(request));
  const body = await readJson(request);
  const key = body.idempotencyKey ?? request.headers.get('idempotency-key');
  const sent = await send(user, { to: body.to, amountCents: body.amountCents, note: body.note, idempotencyKey: key });
  return reply(
    {
      id: `j${sent.journalId}`,
      replayed: sent.replayed,
      to: { handle: sent.to.handle, name: sent.to.name },
      amountCents: sent.amountCents,
      balanceCents: sent.balanceCents,
    },
    sent.replayed ? 200 : 201,
  );
});
