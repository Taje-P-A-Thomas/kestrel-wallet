// Small helpers shared by every Vercel function in api/: JSON replies, body parsing,
// the caller's IP and bearer token, and one wrapper that turns thrown errors into clean answers.
import { DatabaseUnavailable, dbConfigured } from './db';

/** An error with an HTTP status and a message that is safe to show in the app. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'error',
  ) {
    super(message);
  }
}

const HEADERS = {
  'cache-control': 'no-store',
  // The phone apps call the live web address from outside a browser. Sign-in uses a bearer token,
  // never a cookie, so allowing any origin exposes nothing.
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, idempotency-key',
};

/** A JSON answer with the shared headers. */
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

/** The answer to a CORS preflight. */
export const preflight = () => new Response(null, { status: 204, headers: HEADERS });

/** Reads a JSON object body of at most 16 KB; anything else is a 400. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text().catch(() => '');
  if (text.length > 16_384) throw new HttpError(413, 'That request is too large.');
  if (!text) return {};
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  throw new HttpError(400, 'The request body must be a JSON object.');
}

/** The caller's IP as Vercel reports it, for the sign-in rate limit. */
export function clientIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (forwarded || request.headers.get('x-real-ip') || 'unknown').slice(0, 64);
}

/** The session token from `Authorization: Bearer …`, or null. */
export function bearer(request: Request) {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('authorization') || '');
  return m ? m[1] : null;
}

type Handler = (request: Request) => Promise<Response>;

/**
 * Wraps a route: answers 503 when no database is set up (the app then stays in on-device mode),
 * turns HttpErrors into their status, and hides every other error behind a plain 500.
 */
export function route(fn: Handler): Handler {
  return async (request) => {
    if (!dbConfigured()) return reply({ error: 'The Kestrel server is offline.', code: 'offline' }, 503);
    try {
      return await fn(request);
    } catch (e) {
      if (e instanceof HttpError) return reply({ error: e.message, code: e.code }, e.status);
      if (e instanceof DatabaseUnavailable) {
        return reply({ error: 'The Kestrel server is offline.', code: 'offline' }, 503);
      }
      console.error('kestrel api error', (e as Error)?.name, (e as Error)?.message);
      return reply({ error: 'Something went wrong on the server. Try again.', code: 'server' }, 500);
    }
  };
}

/** Reads a string field, trimmed, or '' when missing. */
export const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
