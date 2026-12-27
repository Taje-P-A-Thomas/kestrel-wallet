// Pure pieces of the optional "Pay with PayPal (test sandbox)" payment, kept apart from the screens
// so they can be tested. PayPal is only offered when a public client ID is set; without it the app
// adds money exactly as before, from the demo debit card.

/** The app's web preview. Phones open its PayPal page, and ask its server to check a payment. */
export const WEB_PREVIEW_URL = 'https://kestrel-wallet.vercel.app';
/** The app's own link scheme (app.json "scheme"), used to come back to the app after paying. */
export const APP_SCHEME = 'kestrel';
/** Where the app picks up a finished PayPal payment. */
export const RETURN_PATH = 'paypal-return';
/** What the buyer is told on every PayPal screen. */
export const TEST_NOTE = 'Test payment in the PayPal sandbox. No real money moves.';

const CLIENT_ID = (process.env.EXPO_PUBLIC_PAYPAL_CLIENT_ID || '').trim();

/** The public PayPal client ID built into this copy of the app ('' when not set). */
export function paypalClientId() {
  return CLIENT_ID;
}

export function isPaypalEnabled(clientId: string | undefined) {
  return (clientId || '').trim().length > 0;
}

export function paypalSdkUrl(clientId: string) {
  return `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture`;
}

/** The wallet is in US dollars, like PayPal, so an amount only needs rounding to the cent. */
export const toCents = (usd: number) => Math.round(usd * 100) / 100;

export const usdText = (usd: number) => `US$${usd.toFixed(2)}`;

/** The order PayPal creates: one purchase unit in US dollars, tagged with the app's own reference. */
export function paypalOrder(description: string, usd: number, ref: string) {
  return {
    intent: 'CAPTURE' as const,
    purchase_units: [
      {
        description: description.slice(0, 127), // PayPal's limit
        custom_id: ref,
        amount: { currency_code: 'USD', value: usd.toFixed(2) },
      },
    ],
  };
}

/** A capture only counts when PayPal says COMPLETED and gives an order id. */
export function capturedOrderId(details: unknown): string | null {
  const d = details as { status?: unknown; id?: unknown } | null | undefined;
  return d?.status === 'COMPLETED' && typeof d.id === 'string' ? d.id : null;
}

/** A fresh reference that ties one PayPal payment to one checkout. */
export function newPaymentRef(random = Math.random, now = Date.now) {
  return `${APP_SCHEME.toUpperCase()}-${now().toString(36).toUpperCase()}-${Math.floor(random() * 46656)
    .toString(36)
    .toUpperCase()
    .padStart(3, '0')}`;
}

export const isRef = (raw: unknown): raw is string => typeof raw === 'string' && /^[A-Za-z0-9-]{4,40}$/.test(raw);
/** PayPal order ids are short runs of capital letters and digits. */
export const isOrderId = (raw: unknown): raw is string => typeof raw === 'string' && /^[A-Z0-9]{5,40}$/.test(raw);

/** Reads a US-dollar amount like "12.50"; null unless it is a sensible positive amount. */
export function parseAmount(raw: unknown): number | null {
  const s = typeof raw === 'number' ? raw.toFixed(2) : typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100) / 100;
  return n > 0 && n <= 10000 ? n : null;
}

/**
 * Only app links may be returned to, never a website: the app's own scheme, or Expo Go's
 * exp:// links while developing. Anything else falls back to the app's own return link.
 */
export function safeReturnUrl(raw: unknown) {
  const fallback = `${APP_SCHEME}://${RETURN_PATH}`;
  if (typeof raw !== 'string' || raw.length > 300) return fallback;
  const ok = raw.startsWith(`${APP_SCHEME}://`) || /^exps?:\/\/[^/?#\s]+\/--\/paypal-return$/.test(raw);
  return ok && !/\s/.test(raw) ? raw : fallback;
}

/** The web page a phone opens to pay with PayPal. */
export function checkoutPageUrl(usd: number, ref: string, back?: string) {
  const q = new URLSearchParams({ amount: usd.toFixed(2), ref });
  if (back) q.set('return', back);
  return `${WEB_PREVIEW_URL}/paypal-checkout?${q.toString()}`;
}

/** The link that brings the buyer back to the app with their PayPal order id. */
export function returnLink(back: string, orderId: string, ref: string) {
  const base = safeReturnUrl(back);
  const q = new URLSearchParams({ order: orderId, ref });
  return `${base}${base.includes('?') ? '&' : '?'}${q.toString()}`;
}

/** The server check of a payment: same site on the web, the web preview's server on a phone. */
export function verifyUrl(os: string) {
  return os === 'web' ? '/api/paypal-verify' : `${WEB_PREVIEW_URL}/api/paypal-verify`;
}

export type PaymentCheck = { ok: true; checked: boolean; note?: string } | { ok: false; reason: string };

/**
 * Asks the app's server whether PayPal really took this payment.
 * - checked: PayPal confirmed a completed payment of exactly this amount for this checkout.
 * - not checked: there is no server check yet (no secret set, or the server can't be reached), so the
 *   order goes through marked "test, not server-checked".
 * - rejected: PayPal answered and the payment doesn't match this checkout.
 */
export async function checkPayment(
  input: { orderId: string; usd: number; ref: string },
  { url, fetchImpl = fetch }: { url: string; fetchImpl?: typeof fetch },
): Promise<PaymentCheck> {
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId: input.orderId, amount: input.usd.toFixed(2), ref: input.ref }),
      // Don't keep the buyer waiting: after 10 seconds the payment goes through as not server-checked.
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined,
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: unknown;
      status?: unknown;
      reason?: unknown;
    } | null;
    if (body && body.ok === false) {
      return { ok: false, reason: typeof body.reason === 'string' ? body.reason : 'PayPal did not confirm it' };
    }
    if (res.ok && body && body.ok === true) {
      return body.status === 'verified'
        ? { ok: true, checked: true }
        : { ok: true, checked: false, note: typeof body.reason === 'string' ? body.reason : undefined };
    }
    return { ok: true, checked: false, note: `payment check unavailable (${res.status})` };
  } catch {
    return { ok: true, checked: false, note: 'payment check unreachable' };
  }
}
