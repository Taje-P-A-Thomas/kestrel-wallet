// POST /api/auth  { action: 'signup' | 'signin' | 'demo' | 'signout', ... }  ·  GET /api/auth → the signed-in user
import { demoSignIn, publicUser, requireUser, signIn, signOut, signUp } from '../server/auth';
import { bearer, clientIp, HttpError, preflight, readJson, reply, route } from '../server/http';

export const OPTIONS = preflight;

export const GET = route(async (request) => reply({ user: publicUser(await requireUser(bearer(request))) }));

export const POST = route(async (request) => {
  const body = await readJson(request);
  const ip = clientIp(request);
  switch (body.action) {
    case 'signup': {
      const { user, token } = await signUp(body, ip);
      return reply({ user: publicUser(user), token }, 201);
    }
    case 'signin': {
      const { user, token } = await signIn(body, ip);
      return reply({ user: publicUser(user), token });
    }
    case 'demo': {
      const { user, token } = await demoSignIn(ip);
      return reply({ user: publicUser(user), token });
    }
    case 'signout':
      await signOut(bearer(request));
      return reply({ ok: true });
    default:
      throw new HttpError(400, 'Unknown action.', 'bad_action');
  }
});
