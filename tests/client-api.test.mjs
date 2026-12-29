import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api, apiBase, ApiError, newIdempotencyKey, toCentsInt } from '../src/lib/api.ts';
import { formProblem } from '../src/lib/forms.ts';
import { budgetState, cleanOffset, localInsights, windows } from '../src/lib/insights.ts';
import { seedTransactions } from '../src/lib/data.ts';
import { cardFrom, gradientFor, txFrom } from '../src/lib/bank.ts';

const json =
  (body, status = 200) =>
  async () =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('api client', () => {
  it('calls the same site on the web and the live address on a phone', () => {
    assert.equal(apiBase('web'), '');
    assert.equal(apiBase('android'), 'https://kestrel-wallet.vercel.app');
  });

  it('treats no answer, a web page or a 503 as offline', async () => {
    const down = async () => {
      throw new TypeError('network');
    };
    const page = async () => new Response('<html></html>', { status: 200 });
    for (const fetchImpl of [down, page, json({ error: 'offline', code: 'offline' }, 503)]) {
      await assert.rejects(api('wallet', { fetchImpl }), (e) => e instanceof ApiError && e.offline);
    }
  });

  it('passes on the server message and code, with the bearer token', async () => {
    let seen;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return json({ error: "That's more than your balance.", code: 'insufficient' }, 409)();
    };
    await assert.rejects(
      api('transfers', { method: 'POST', body: { a: 1 }, token: 'tok', fetchImpl }),
      (e) => e instanceof ApiError && !e.offline && e.code === 'insufficient' && /balance/.test(e.message),
    );
    assert.equal(seen.init.headers.authorization, 'Bearer tok');
    assert.equal(seen.init.body, '{"a":1}');
    assert.ok(seen.url.endsWith('/api/transfers'));
  });

  it('makes a different idempotency key for every payment, in the server format', () => {
    const a = newIdempotencyKey();
    const b = newIdempotencyKey();
    assert.notEqual(a, b);
    assert.match(a, /^[A-Za-z0-9_-]{8,64}$/);
    assert.equal(toCentsInt(12.34), 1234);
    assert.equal(toCentsInt(0.1 + 0.2), 30);
  });

  it('maps server lines, cards and avatars into the app', () => {
    const t = txFrom({
      id: 'j1',
      kind: 'transfer',
      title: 'To Maya Chen',
      category: 'transfer',
      amountCents: -1250,
      at: 5,
      note: null,
      status: 'completed',
      flagged: false,
      counterparty: { handle: '@mayac', name: 'Maya Chen' },
    });
    assert.equal(t.amount, -12.5);
    assert.equal(t.counterparty, '@mayac');
    assert.equal(t.note, undefined);
    assert.deepEqual(
      cardFrom({ frozen: true, online: false, contactless: true, limitCents: 150000, spentCents: 1299 }),
      {
        frozen: true,
        online: false,
        contactless: true,
        limit: 1500,
        spent: 12.99,
      },
    );
    assert.equal(gradientFor('@mayac'), 1);
    assert.equal(gradientFor('@someone.new'), gradientFor('@someone.new'));
  });
});

describe('sign-in form checks', () => {
  const ok = { name: 'Maya Chen', email: 'maya@example.com', password: 'kestrel123', handle: '' };
  it('explains each problem before sending', () => {
    assert.equal(formProblem('signup', ok), '');
    assert.match(formProblem('signup', { ...ok, name: '' }), /name/);
    assert.match(formProblem('signup', { ...ok, email: 'maya' }), /email/);
    assert.match(formProblem('signup', { ...ok, password: 'short' }), /8 characters/);
    assert.match(formProblem('signup', { ...ok, password: 'longpassword' }), /number/);
    assert.match(formProblem('signup', { ...ok, handle: '@a' }), /handle/);
    assert.equal(formProblem('signin', { ...ok, name: '', password: 'x' }), '');
  });
});

describe('insights', () => {
  it('starts months and days at local midnight', () => {
    const now = Date.UTC(2026, 11, 29, 3, 0); // 10 PM on the 28th in Jamaica (UTC-5)
    const w = windows(now, 300);
    assert.equal(w.selected.key, '2026-12');
    assert.equal(w.current.start, Date.UTC(2026, 11, 1, 5));
    assert.equal(w.days[13].start, Date.UTC(2026, 11, 28, 5));
    assert.equal(w.months[0].key, '2026-07');
    assert.equal(windows(now, 300, 1).selected.key, '2026-11');
    assert.equal(windows(Date.UTC(2026, 0, 15), 0, 2).selected.key, '2025-11');
  });

  it('works out the phone wallet the same way the server does', () => {
    const now = Date.UTC(2026, 11, 20, 12);
    const txs = seedTransactions(now);
    const r = localInsights(txs, { now, tzOffset: 0 });
    assert.equal(r.months.length, 6);
    assert.equal(r.daily.length, 14);
    assert.equal(
      r.totalCents,
      r.byCategory.reduce((s, c) => s + c.cents, 0),
    );
    assert.ok(r.byCategory.every((c) => c.category !== 'transfer' && c.cents > 0));
    assert.equal(
      r.weekCents,
      r.daily.slice(-7).reduce((a, b) => a + b, 0),
    );
    assert.ok(r.inMonthCents > 0 && r.outMonthCents > 0);
  });

  it('turns budgets amber near the limit and red past it', () => {
    assert.equal(budgetState(100, 1000), 'ok');
    assert.equal(budgetState(850, 1000), 'near');
    assert.equal(budgetState(1001, 1000), 'over');
    assert.equal(cleanOffset('300'), 300);
    assert.equal(cleanOffset('9999'), 0);
    assert.equal(cleanOffset('abc'), 0);
  });
});
