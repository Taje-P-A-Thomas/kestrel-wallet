import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { POST } from '../api/paypal-verify.ts';
import {
  capturedOrderId,
  checkoutPageUrl,
  checkPayment,
  isOrderId,
  isPaypalEnabled,
  isRef,
  newPaymentRef,
  parseAmount,
  paypalOrder,
  paypalSdkUrl,
  returnLink,
  safeReturnUrl,
  toCents,
  usdText,
  verifyUrl,
  WEB_PREVIEW_URL,
} from '../src/lib/paypal.ts';
import { loadPending, pendingFor, savePending } from '../src/lib/paypalCheckout.ts';
import { orderMatches, paypalApiBase, paypalCredentials, verifyPaypalOrder } from '../src/lib/paypalVerify.ts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { paypalNote, paypalUsed, WalletProvider } from '../src/lib/store.tsx';
import { render, reset } from './support/mocks/react.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const paidOrder = (over = {}) => ({
  id: 'ORDER123',
  status: 'COMPLETED',
  purchase_units: [
    {
      custom_id: 'KESTREL-REF-1',
      amount: { currency_code: 'USD', value: '25.50' },
      payments: { captures: [{ status: 'COMPLETED' }] },
    },
  ],
  ...over,
});

describe('PayPal helpers', () => {
  it('is only switched on by a client ID', () => {
    assert.equal(isPaypalEnabled(undefined), false);
    assert.equal(isPaypalEnabled('  '), false);
    assert.equal(isPaypalEnabled('abc'), true);
    assert.equal(paypalSdkUrl('a b'), 'https://www.paypal.com/sdk/js?client-id=a%20b&currency=USD&intent=capture');
  });

  it('keeps wallet dollars as US dollars, to the cent', () => {
    assert.equal(toCents(12.345), 12.35);
    assert.equal(toCents(100), 100);
    assert.equal(usdText(94.5), 'US$94.50');
  });

  it('builds a one-unit USD order tagged with the checkout reference', () => {
    const o = paypalOrder('x'.repeat(200), 12.3, 'KESTREL-A');
    assert.equal(o.intent, 'CAPTURE');
    assert.equal(o.purchase_units.length, 1);
    assert.equal(o.purchase_units[0].description.length, 127);
    assert.deepEqual(o.purchase_units[0].amount, { currency_code: 'USD', value: '12.30' });
    assert.equal(o.purchase_units[0].custom_id, 'KESTREL-A');
  });

  it('only counts completed captures', () => {
    assert.equal(capturedOrderId({ status: 'COMPLETED', id: 'ABC' }), 'ABC');
    assert.equal(capturedOrderId({ status: 'APPROVED', id: 'ABC' }), null);
    assert.equal(capturedOrderId(null), null);
  });

  it('checks references, order ids and amounts from links', () => {
    const ref = newPaymentRef(
      () => 0.5,
      () => 1700000000000,
    );
    assert.ok(isRef(ref), ref);
    assert.ok(ref.startsWith('KESTREL-'));
    assert.equal(isRef('<script>'), false);
    assert.equal(isOrderId('5O190127TN364715T'), true);
    assert.equal(isOrderId('abc'), false);
    assert.equal(parseAmount('25.50'), 25.5);
    assert.equal(parseAmount('0'), null);
    assert.equal(parseAmount('1e3'), null);
    assert.equal(parseAmount('20000'), null);
    assert.equal(parseAmount(undefined), null);
  });

  it('sends buyers back only to app links, never to a website', () => {
    assert.equal(safeReturnUrl('kestrel://paypal-return'), 'kestrel://paypal-return');
    assert.equal(safeReturnUrl('exp://192.168.1.5:8081/--/paypal-return'), 'exp://192.168.1.5:8081/--/paypal-return');
    assert.equal(safeReturnUrl('https://evil.example/steal'), 'kestrel://paypal-return');
    assert.equal(safeReturnUrl('exp://host/--/elsewhere'), 'kestrel://paypal-return');
    assert.equal(safeReturnUrl(undefined), 'kestrel://paypal-return');
    assert.equal(
      returnLink('https://evil.example', 'ORDER1', 'KESTREL-A'),
      'kestrel://paypal-return?order=ORDER1&ref=KESTREL-A',
    );
  });

  it('links the phone to the web preview page and its server check', () => {
    const url = new URL(checkoutPageUrl(12.5, 'KESTREL-A', 'kestrel://paypal-return'));
    assert.equal(url.origin, WEB_PREVIEW_URL);
    assert.equal(url.pathname, '/paypal-checkout');
    assert.equal(url.searchParams.get('amount'), '12.50');
    assert.equal(url.searchParams.get('ref'), 'KESTREL-A');
    assert.equal(url.searchParams.get('return'), 'kestrel://paypal-return');
    assert.equal(verifyUrl('web'), '/api/paypal-verify');
    assert.equal(verifyUrl('android'), `${WEB_PREVIEW_URL}/api/paypal-verify`);
  });
});

describe('checking a payment from the app', () => {
  const input = { orderId: 'ORDER123', usd: 25.5, ref: 'KESTREL-REF-1' };

  it('is checked when the server says PayPal verified it', async () => {
    let sent;
    const r = await checkPayment(input, {
      url: '/api/paypal-verify',
      fetchImpl: async (_u, init) => {
        sent = JSON.parse(init.body);
        return json({ ok: true, status: 'verified' });
      },
    });
    assert.deepEqual(r, { ok: true, checked: true });
    assert.deepEqual(sent, { orderId: 'ORDER123', amount: '25.50', ref: 'KESTREL-REF-1' });
  });

  it('goes through unchecked when the server has no secret or is missing', async () => {
    const noSecret = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => json({ ok: true, status: 'unverified', reason: 'PAYPAL_CLIENT_SECRET is not set' }),
    });
    assert.deepEqual(noSecret, { ok: true, checked: false, note: 'PAYPAL_CLIENT_SECRET is not set' });
    const html = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => new Response('<html>', { status: 200 }),
    });
    assert.equal(html.ok && html.checked, false);
    const down = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => {
        throw new TypeError('offline');
      },
    });
    assert.equal(down.ok && down.checked, false);
  });

  it('is refused when PayPal says the payment does not match', async () => {
    const r = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => json({ ok: false, reason: 'amount does not match the checkout total' }, 409),
    });
    assert.deepEqual(r, { ok: false, reason: 'amount does not match the checkout total' });
  });
});

describe('server check with PayPal', () => {
  const env = { NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret' };
  const paypal = (order, orderStatus = 200) => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return url.endsWith('/v1/oauth2/token') ? json({ access_token: 'token' }) : json(order, orderStatus);
    };
    return { calls, fetchImpl };
  };

  it('uses the sandbox unless PAYPAL_ENV is live, and needs both keys', () => {
    assert.equal(paypalApiBase({}), 'https://api-m.sandbox.paypal.com');
    assert.equal(paypalApiBase({ PAYPAL_ENV: 'LIVE' }), 'https://api-m.paypal.com');
    assert.equal(paypalCredentials({ NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'id' }), null);
    assert.deepEqual(paypalCredentials(env), { clientId: 'id', secret: 'secret' });
  });

  it('verifies a completed USD order for the exact amount and reference', async () => {
    const { calls, fetchImpl } = paypal(paidOrder());
    assert.deepEqual(await verifyPaypalOrder('ORDER123', 25.5, 'KESTREL-REF-1', { env, fetchImpl }), {
      ok: true,
      status: 'verified',
    });
    assert.equal(calls[0].url, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
    assert.equal(calls[1].url, 'https://api-m.sandbox.paypal.com/v2/checkout/orders/ORDER123');
  });

  it('rejects orders that pay for something else', () => {
    assert.match(orderMatches(paidOrder(), 'ORDER123', 30, 'KESTREL-REF-1'), /amount/);
    assert.match(orderMatches(paidOrder(), 'ORDER123', 25.5, 'OTHER'), /another checkout/);
    assert.match(orderMatches(paidOrder({ status: 'APPROVED' }), 'ORDER123', 25.5, 'KESTREL-REF-1'), /status/);
    assert.match(orderMatches(paidOrder(), 'OTHER', 25.5, 'KESTREL-REF-1'), /order id/);
    const jmd = paidOrder();
    jmd.purchase_units[0].amount.currency_code = 'JMD';
    assert.match(orderMatches(jmd, 'ORDER123', 25.5, 'KESTREL-REF-1'), /currency/);
  });

  it('rejects unknown orders and marks the rest unverified when PayPal cannot answer', async () => {
    assert.equal(
      (await verifyPaypalOrder('ORDER123', 25.5, 'R', { env, fetchImpl: paypal({}, 404).fetchImpl })).ok,
      false,
    );
    const broken = await verifyPaypalOrder('ORDER123', 25.5, 'R', { env, fetchImpl: paypal({}, 500).fetchImpl });
    assert.equal(broken.ok && broken.status, 'unverified');
    const noSecret = await verifyPaypalOrder('ORDER123', 25.5, 'R', { env: {}, fetchImpl: paypal({}).fetchImpl });
    assert.equal(noSecret.ok && noSecret.status, 'unverified');
  });

  it('answers the app through /api/paypal-verify', async () => {
    const bad = await POST(new Request('http://x/api/paypal-verify', { method: 'POST', body: '{"orderId":"x"}' }));
    assert.equal(bad.status, 400);
    const body = JSON.stringify({ orderId: 'ORDER123', amount: '25.50', ref: 'KESTREL-REF-1' });
    const saved = process.env.PAYPAL_CLIENT_SECRET;
    delete process.env.PAYPAL_CLIENT_SECRET;
    const res = await POST(new Request('http://x/api/paypal-verify', { method: 'POST', body }));
    if (saved !== undefined) process.env.PAYPAL_CLIENT_SECRET = saved;
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'unverified');
  });
});

describe('PayPal top-ups in the wallet', () => {
  it('keeps a phone top-up until the buyer comes back with its reference', async () => {
    await savePending({ ref: 'KESTREL-A', usd: 25.5 });
    const p = await loadPending();
    assert.equal(pendingFor(p, 'KESTREL-A')?.usd, 25.5);
    assert.equal(pendingFor(p, 'KESTREL-B'), null);
    assert.equal(pendingFor(p, 'KESTREL-A', p.at + 3 * 3600 * 1000), null);
  });

  it('adds each PayPal payment once and marks it as a test', async () => {
    AsyncStorage.__reset();
    reset();
    const wallet = () => render(WalletProvider, { children: null }).props.value;
    wallet();
    await new Promise((r) => setTimeout(r, 0));
    const before = wallet().balance;
    assert.equal(wallet().addMoney(25.5, { orderId: 'ORDER123', checked: false }), true);
    assert.equal(wallet().addMoney(25.5, { orderId: 'ORDER123', checked: false }), false);
    const w = wallet();
    assert.equal(w.balance, Math.round((before + 25.5) * 100) / 100);
    assert.equal(w.txs[0].title, 'Top up · PayPal (test sandbox)');
    assert.equal(w.txs[0].note, 'PayPal sandbox test, not server-checked');
    assert.equal(paypalUsed(w.txs, 'ORDER123'), true);
    assert.equal(paypalUsed(w.txs, 'ORDER999'), false);
    assert.equal(paypalNote(true), 'PayPal sandbox test, checked with PayPal');
    assert.equal(w.addMoney(10), true);
    assert.equal(wallet().txs[0].title, 'Top up · Debit card ••42');
  });
});
