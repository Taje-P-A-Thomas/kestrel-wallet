// The app's client for the Kestrel server (Vercel functions next to the web version).
// On the web it calls the same site; on a phone it calls the live web address. Every call has a
// timeout, and an unreachable server (or one without a database, 503) counts as "offline", so the
// app can keep working on the phone instead.
import { Platform } from 'react-native';
import type { Insights } from './insights';
import { WEB_PREVIEW_URL } from './paypal';

/** Where the API lives: same origin on the web, the live web address on a phone. */
export const apiBase = (os: string = Platform.OS) => (os === 'web' ? '' : WEB_PREVIEW_URL);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
  /** The server can't be reached or has no database: fall back to the phone. */
  get offline() {
    return this.status === 0 || this.status === 503 || this.code === 'offline';
  }
}

export type ApiUser = {
  handle: string;
  name: string;
  email: string | null;
  role: 'user' | 'admin';
  demo: boolean;
  admin: 'full' | 'sandbox' | null;
};
export type ApiPerson = { handle: string; name: string; sample?: boolean };
export type ApiTx = {
  id: string;
  kind: string;
  title: string;
  category: string;
  amountCents: number;
  at: number;
  note: string | null;
  status: 'completed' | 'pending' | 'reversed';
  flagged: boolean;
  counterparty: ApiPerson | null;
};
export type ApiRequest = {
  id: string;
  direction: 'incoming' | 'outgoing';
  person: ApiPerson;
  amountCents: number;
  note: string | null;
  status: 'pending' | 'paid' | 'declined' | 'cancelled';
  at: number;
  resolvedAt: number | null;
};
export type ApiCard = {
  frozen: boolean;
  online: boolean;
  contactless: boolean;
  limitCents: number;
  spentCents: number;
};
export type Summary = {
  user: ApiUser;
  balanceCents: number;
  savingsCents: number;
  card: ApiCard;
  requests: ApiRequest[];
  contacts: ApiPerson[];
  recent: ApiTx[];
  next: string | null;
};
export type Page = { items: ApiTx[]; next: string | null };
export type AdminTransfer = {
  id: string;
  at: number;
  kind: string;
  amountCents: number;
  from: ApiPerson;
  to: ApiPerson;
  note: string | null;
  status: string;
  flagged: boolean;
  flagReason: string | null;
};
export type AdminOverview = {
  scope: 'full' | 'sandbox';
  stats: { users: number; transfers24h: number; volume24hCents: number; flagged: number; ledgerBalanced: boolean };
  transfers: AdminTransfer[];
  users: {
    handle: string;
    name: string;
    email: string | null;
    kind: string;
    role: string;
    joined: number;
    balanceCents: number;
  }[];
};

type Options = { method?: string; body?: unknown; token?: string | null; timeoutMs?: number; fetchImpl?: typeof fetch };

const timeout = (ms: number) => (typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(ms) : undefined);

/** One call to the API. Throws ApiError; status 0 means the server couldn't be reached. */
export async function api<T>(
  path: string,
  { method = 'GET', body, token, timeoutMs = 12_000, fetchImpl = fetch }: Options = {},
) {
  let res: Response;
  try {
    res = await fetchImpl(`${apiBase()}/api/${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: timeout(timeoutMs),
    });
  } catch {
    throw new ApiError("Can't reach Kestrel right now.", 0, 'offline');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  // The local dev server answers /api with a web page, not JSON: that is "offline" too.
  if (!data) throw new ApiError("Can't reach Kestrel right now.", res.status === 503 ? 503 : 0, 'offline');
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Try again.', res.status, data.code || 'error');
  return data as T;
}

/** A fresh key for one payment, so a double tap or a retry can't send it twice. */
export const newIdempotencyKey = (random = Math.random, now = Date.now) =>
  `pay_${now().toString(36)}_${Math.floor(random() * 2 ** 48).toString(36)}`;

/** Dollars to whole cents. */
export const toCentsInt = (usd: number) => Math.round(usd * 100);

type Auth = { user: ApiUser; token: string };

/** Every endpoint the app uses, with the session token passed in. */
export const endpoints = {
  signIn: (email: string, password: string) =>
    api<Auth>('auth', { method: 'POST', body: { action: 'signin', email, password } }),
  signUp: (body: { name: string; email: string; password: string; handle?: string }) =>
    api<Auth>('auth', { method: 'POST', body: { action: 'signup', ...body } }),
  demo: () => api<Auth>('auth', { method: 'POST', body: { action: 'demo' } }),
  signOut: (token: string) =>
    api<{ ok: true }>('auth', { method: 'POST', body: { action: 'signout' }, token, timeoutMs: 5000 }),
  summary: (token: string) => api<Summary>('wallet', { token }),
  savings: (token: string, amountCents: number, action: 'save' | 'withdraw' = 'save') =>
    api<{ balanceCents: number; savingsCents: number }>('wallet', {
      method: 'POST',
      body: { action, amountCents },
      token,
    }),
  resetDemo: (token: string) => api<Summary>('wallet', { method: 'POST', body: { action: 'reset-demo' }, token }),
  history: (token: string, q: { q?: string; filter?: string; cursor?: string | null; limit?: number }) => {
    const p = new URLSearchParams();
    if (q.q) p.set('q', q.q);
    if (q.filter && q.filter !== 'all') p.set('filter', q.filter);
    if (q.cursor) p.set('cursor', q.cursor);
    if (q.limit) p.set('limit', String(q.limit));
    return api<Page>(`transactions?${p.toString()}`, { token });
  },
  receipt: (token: string, id: string) => api<{ item: ApiTx }>(`transactions?id=${encodeURIComponent(id)}`, { token }),
  lookup: (token: string, to: string) =>
    api<{ person: ApiPerson }>(`transfers?to=${encodeURIComponent(to)}`, { token, timeoutMs: 8000 }),
  send: (token: string, body: { to: string; amountCents: number; note?: string; idempotencyKey: string }) =>
    api<{ id: string; replayed: boolean; to: ApiPerson; amountCents: number; balanceCents: number }>('transfers', {
      method: 'POST',
      body,
      token,
    }),
  requestMoney: (token: string, body: { from: string; amountCents: number; note?: string }) =>
    api<{ id: string; items: ApiRequest[] }>('requests', {
      method: 'POST',
      body: { action: 'create', ...body },
      token,
    }),
  payRequest: (token: string, id: string) =>
    api<{ id: string; balanceCents: number; items: ApiRequest[] }>('requests', {
      method: 'POST',
      body: { action: 'pay', id },
      token,
    }),
  closeRequest: (token: string, id: string, action: 'decline' | 'cancel') =>
    api<{ items: ApiRequest[] }>('requests', { method: 'POST', body: { action, id }, token }),
  insights: (token: string, monthsBack: number) =>
    api<Insights>(`insights?monthsBack=${monthsBack}&tz=${new Date().getTimezoneOffset()}`, { token }),
  updateCard: (token: string, patch: Partial<Omit<ApiCard, 'spentCents'>>) =>
    api<{ card: ApiCard }>('card', { method: 'PATCH', body: patch, token }),
  testPayment: (token: string, channel: 'online' | 'contactless') =>
    api<{ approved: boolean; reason: string; card: ApiCard }>('card', {
      method: 'POST',
      body: { action: 'test-payment', channel },
      token,
    }),
  topUp: (token: string, body: { method: 'card' | 'paypal'; amountCents: number; orderId?: string; ref?: string }) =>
    api<{ id: string; balanceCents: number }>('topup', { method: 'POST', body, token, timeoutMs: 20_000 }),
  admin: (token: string) => api<AdminOverview>('admin', { token }),
  adminAction: (token: string, action: 'flag' | 'unflag' | 'reverse', id: string, reason?: string) =>
    api<{ id: string }>('admin', { method: 'POST', body: { action, id, reason }, token }),
};
