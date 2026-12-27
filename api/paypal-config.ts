// Vercel serverless function: GET /api/paypal-config
// Tells the phone apps whether "Pay with PayPal (test sandbox)" is switched on for this preview.
// It only says yes or no; it never shows the client ID or secret.
import { isPaypalEnabled } from '../src/lib/paypal';

export function GET() {
  const enabled = isPaypalEnabled(process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || process.env.EXPO_PUBLIC_PAYPAL_CLIENT_ID);
  return Response.json(
    { enabled, sandbox: (process.env.PAYPAL_ENV || '').trim().toLowerCase() !== 'live' },
    { headers: { 'cache-control': 'no-store', 'access-control-allow-origin': '*' } },
  );
}
