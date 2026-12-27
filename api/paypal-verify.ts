// Vercel serverless function next to the static web preview: POST /api/paypal-verify
// Body: { orderId, amount: "12.50", ref }. Asks PayPal (sandbox) whether the order really paid
// that amount for that checkout. Needs PAYPAL_CLIENT_SECRET on the server; without it the
// answer is "unverified" and the app marks the payment "test, not server-checked".
import { isOrderId, isRef, parseAmount } from '../src/lib/paypal';
import { verifyPaypalOrder } from '../src/lib/paypalVerify';

const headers = {
  'cache-control': 'no-store',
  // The phone apps call this from outside the browser; the web preview calls it from the same site.
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });

export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    orderId?: unknown;
    amount?: unknown;
    ref?: unknown;
  } | null;
  const usd = parseAmount(body?.amount);
  if (!body || !isOrderId(body.orderId) || !isRef(body.ref) || usd === null) {
    return reply({ ok: false, reason: 'orderId, amount and ref are needed' }, 400);
  }
  const check = await verifyPaypalOrder(body.orderId, usd, body.ref);
  return reply(check, check.ok ? 200 : 409);
}
