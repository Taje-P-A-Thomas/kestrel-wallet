import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import * as admin from '../api/admin.ts';
import * as auth from '../api/auth.ts';
import * as card from '../api/card.ts';
import * as insights from '../api/insights.ts';
import * as requests from '../api/requests.ts';
import * as topup from '../api/topup.ts';
import * as transactions from '../api/transactions.ts';
import * as transfers from '../api/transfers.ts';
import * as wallet from '../api/wallet.ts';
import { userForToken } from '../server/auth.ts';
import { assertBalanced } from '../server/ledger.ts';
import { topUp } from '../server/topups.ts';
import { call, freshIp, key, setupServer, signUp, skip } from './support/server.mjs';

const balance = async (token) => (await call(wallet, 'GET', { token })).body.balanceCents;

describe('ledger rules', () => {
  it('only posts journals whose entries add up to zero', () => {
    assert.doesNotThrow(() =>
      assertBalanced([
        { accountId: 1, cents: -5 },
        { accountId: 2, cents: 5 },
      ]),
    );
    assert.throws(() =>
      assertBalanced([
        { accountId: 1, cents: -5 },
        { accountId: 2, cents: 4 },
      ]),
    );
    assert.throws(() =>
      assertBalanced([
        { accountId: 1, cents: 0 },
        { accountId: 2, cents: 0 },
      ]),
    );
    assert.throws(() =>
      assertBalanced([
        { accountId: 1, cents: 1.5 },
        { accountId: 2, cents: -1.5 },
      ]),
    );
    assert.throws(() => assertBalanced([{ accountId: 1, cents: 5 }]));
  });
});

describe('server: money', { skip }, () => {
  let server;
  let ana;
  let ben;
  let demo;
  before(async () => {
    server = await setupServer('kw_money');
    ana = await signUp(auth, 'Ana Ortiz');
    ben = await signUp(auth, 'Ben Hale');
    demo = (await call(auth, 'POST', { body: { action: 'demo' }, ip: freshIp() })).body.token;
  });
  after(async () => {
    await server?.closeDb();
  });

  const ledgerZero = async () => {
    const { rows } = await server.db.query('select coalesce(sum(amount_cents), 0)::int as total from entries');
    assert.equal(rows[0].total, 0, 'the whole ledger adds up to zero');
  };

  it('sends money by handle or email, with a balance check', async () => {
    const r = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: ben.handle, amountCents: 1234, note: 'Lunch', idempotencyKey: key() },
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.balanceCents, 25000 - 1234);
    assert.equal(await balance(ben.token), 25000 + 1234);
    const byEmail = await call(transfers, 'POST', {
      token: ben.token,
      body: { to: ana.email.toUpperCase(), amountCents: 34, idempotencyKey: key() },
    });
    assert.equal(byEmail.status, 201);
    const tooMuch = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: ben.handle, amountCents: 999999, idempotencyKey: key() },
    });
    assert.equal(tooMuch.status, 400);
    const overBalance = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: ben.handle, amountCents: 400000, idempotencyKey: key() },
    });
    assert.equal(overBalance.body.code, 'insufficient');
    const self = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: ana.handle, amountCents: 5, idempotencyKey: key() },
    });
    assert.equal(self.body.code, 'self');
    const nobody = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: '@nobody.here', amountCents: 5, idempotencyKey: key() },
    });
    assert.equal(nobody.status, 404);
    const look = await call(transfers, 'GET', { token: ana.token, query: `?to=${encodeURIComponent(ben.handle)}` });
    assert.deepEqual(look.body.person, { handle: ben.handle, name: 'Ben Hale', sample: false });
    await ledgerZero();
  });

  it('never sends twice for one idempotency key, even on a double tap', async () => {
    const before = await balance(ana.token);
    const k = key();
    const body = { to: ben.handle, amountCents: 500, idempotencyKey: k };
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => call(transfers, 'POST', { token: ana.token, body })));
    assert.deepEqual([a, b, c].map((x) => x.status).sort(), [200, 200, 201]);
    assert.equal(new Set([a, b, c].map((x) => x.body.id)).size, 1);
    assert.equal(await balance(ana.token), before - 500);
    const reused = await call(transfers, 'POST', { token: ana.token, body: { ...body, amountCents: 501 } });
    assert.equal(reused.body.code, 'key_reused');
    const noKey = await call(transfers, 'POST', { token: ana.token, body: { to: ben.handle, amountCents: 5 } });
    assert.equal(noKey.body.code, 'bad_key');
  });

  it('never overdraws when many sends race', async () => {
    const carl = await signUp(auth, 'Carl Race');
    const sends = Array.from({ length: 8 }, () =>
      call(transfers, 'POST', {
        token: carl.token,
        body: { to: ben.handle, amountCents: 5000, idempotencyKey: key() },
      }),
    );
    const results = await Promise.all(sends);
    assert.equal(results.filter((r) => r.status === 201).length, 5);
    assert.equal(await balance(carl.token), 0);
    await ledgerZero();
  });

  it('keeps the demo in its sandbox', async () => {
    const toPerson = await call(transfers, 'POST', {
      token: demo,
      body: { to: ana.handle, amountCents: 100, idempotencyKey: key() },
    });
    assert.equal(toPerson.body.code, 'sandbox');
    const toDemo = await call(transfers, 'POST', {
      token: ana.token,
      body: { to: '@alexmorgan', amountCents: 100, idempotencyKey: key() },
    });
    assert.equal(toDemo.body.code, 'sandbox');
    const toSample = await call(transfers, 'POST', {
      token: demo,
      body: { to: '@mayac', amountCents: 2500, idempotencyKey: key() },
    });
    assert.equal(toSample.status, 201);
  });

  it('searches, filters and pages history on the server, and keeps it private', async () => {
    const search = await call(transactions, 'GET', { token: demo, query: '?q=brew%20lab&limit=100' });
    assert.ok(search.body.items.length > 0);
    assert.ok(search.body.items.every((t) => t.title === 'Brew Lab Coffee'));
    const people = await call(transactions, 'GET', { token: demo, query: '?q=maya' });
    assert.ok(people.body.items.some((t) => t.title === 'To Maya Chen'));
    const food = await call(transactions, 'GET', { token: demo, query: '?filter=food&limit=100' });
    assert.ok(food.body.items.every((t) => t.category === 'food' && t.amountCents < 0));
    const ins = await call(transactions, 'GET', { token: demo, query: '?filter=in&limit=100' });
    assert.ok(ins.body.items.every((t) => t.amountCents > 0));
    const wild = await call(transactions, 'GET', { token: demo, query: '?q=%25' });
    assert.equal(wild.body.items.length, 0, 'a % is searched as text, not as a wildcard');

    const seen = new Set();
    let cursor = '';
    let pages = 0;
    do {
      const page = await call(transactions, 'GET', {
        token: demo,
        query: `?limit=40${cursor ? `&cursor=${cursor}` : ''}`,
      });
      page.body.items.forEach((t) => {
        assert.ok(!seen.has(t.id), 'no line appears twice across pages');
        seen.add(t.id);
      });
      cursor = page.body.next || '';
      pages++;
    } while (cursor && pages < 20);
    assert.ok(pages > 2);

    const mine = (await call(transactions, 'GET', { token: ana.token })).body.items[0];
    assert.equal(
      (await call(transactions, 'GET', { token: ana.token, query: `?id=${mine.id}` })).body.item.id,
      mine.id,
    );
    assert.equal((await call(transactions, 'GET', { token: demo, query: `?id=${mine.id}` })).status, 404);
    assert.equal((await call(transactions, 'GET', { token: demo, query: '?filter=nope' })).status, 400);
  });

  it('requests money, pays once, declines and cancels', async () => {
    const ask = await call(requests, 'POST', {
      token: ana.token,
      body: { action: 'create', from: ben.handle, amountCents: 700, note: 'Cab' },
    });
    assert.equal(ask.status, 201);
    const benView = (await call(requests, 'GET', { token: ben.token })).body.items.find((r) => r.id === ask.body.id);
    assert.equal(benView.direction, 'incoming');
    assert.equal(benView.status, 'pending');
    assert.equal(
      (await call(requests, 'POST', { token: ana.token, body: { action: 'pay', id: ask.body.id } })).status,
      404,
    );
    const before = await balance(ana.token);
    const pay = await call(requests, 'POST', { token: ben.token, body: { action: 'pay', id: ask.body.id } });
    assert.equal(pay.status, 200);
    assert.equal(await balance(ana.token), before + 700);
    assert.equal(
      (await call(requests, 'POST', { token: ben.token, body: { action: 'pay', id: ask.body.id } })).body.code,
      'not_pending',
    );

    const two = await call(requests, 'POST', {
      token: ana.token,
      body: { action: 'create', from: ben.email, amountCents: 900 },
    });
    assert.equal(
      (await call(requests, 'POST', { token: ben.token, body: { action: 'decline', id: two.body.id } })).status,
      200,
    );
    const three = await call(requests, 'POST', {
      token: ana.token,
      body: { action: 'create', from: ben.handle, amountCents: 900 },
    });
    assert.equal(
      (await call(requests, 'POST', { token: ben.token, body: { action: 'cancel', id: three.body.id } })).status,
      409,
    );
    assert.equal(
      (await call(requests, 'POST', { token: ana.token, body: { action: 'cancel', id: three.body.id } })).status,
      200,
    );
  });

  it('has sample people pay demo requests at once', async () => {
    const before = await balance(demo);
    const ask = await call(requests, 'POST', {
      token: demo,
      body: { action: 'create', from: '@priya.n', amountCents: 4200 },
    });
    assert.equal(ask.body.items.find((r) => r.id === ask.body.id).status, 'paid');
    assert.equal(await balance(demo), before + 4200);
    const waiting = (await call(wallet, 'GET', { token: demo })).body.requests.find(
      (r) => r.person.handle === '@jreid',
    );
    const pay = await call(requests, 'POST', { token: demo, body: { action: 'pay', id: waiting.id } });
    assert.equal(pay.status, 200);
  });

  it('moves money to savings and back', async () => {
    const r = await call(wallet, 'POST', { token: ben.token, body: { action: 'save', amountCents: 5000 } });
    assert.equal(r.body.savingsCents, 5000);
    const back = await call(wallet, 'POST', { token: ben.token, body: { action: 'withdraw', amountCents: 2000 } });
    assert.equal(back.body.savingsCents, 3000);
    const over = await call(wallet, 'POST', { token: ben.token, body: { action: 'withdraw', amountCents: 999999 } });
    assert.equal(over.body.code, 'insufficient');
    await ledgerZero();
  });

  it('stores card controls on the server and declines test payments by the rules', async () => {
    const off = await call(card, 'PATCH', { token: ben.token, body: { frozen: true } });
    assert.equal(off.body.card.frozen, true);
    assert.equal((await call(card, 'GET', { token: ben.token })).body.card.frozen, true);
    const frozen = await call(card, 'POST', { token: ben.token, body: { action: 'test-payment', channel: 'online' } });
    assert.equal(frozen.body.approved, false);
    assert.match(frozen.body.reason, /frozen/);
    await call(card, 'PATCH', { token: ben.token, body: { frozen: false, contactless: false, limitCents: 10000 } });
    const noTap = await call(card, 'POST', {
      token: ben.token,
      body: { action: 'test-payment', channel: 'contactless' },
    });
    assert.match(noTap.body.reason, /contactless/);
    const ok = await call(card, 'POST', {
      token: ben.token,
      body: { action: 'test-payment', channel: 'online', amountCents: 6000 },
    });
    assert.equal(ok.body.approved, true);
    const limit = await call(card, 'POST', {
      token: ben.token,
      body: { action: 'test-payment', channel: 'online', amountCents: 6000 },
    });
    assert.match(limit.body.reason, /monthly limit/);
    assert.equal((await call(card, 'PATCH', { token: ben.token, body: { limitCents: 5 } })).status, 400);
    assert.equal((await call(card, 'PATCH', { token: ben.token, body: { frozen: 'yes' } })).status, 400);
  });

  it('works out insights on the server', async () => {
    const r = await call(insights, 'GET', { token: demo, query: `?tz=${new Date().getTimezoneOffset()}` });
    assert.equal(r.status, 200);
    assert.equal(r.body.months.length, 6);
    assert.equal(r.body.daily.length, 14);
    assert.equal(
      r.body.totalCents,
      r.body.byCategory.reduce((s, c) => s + c.cents, 0),
    );
    assert.ok(r.body.byCategory.every((c) => c.category !== 'transfer'));
    assert.ok(r.body.budgets.every((b) => ['ok', 'near', 'over'].includes(b.state)));
    assert.ok(r.body.months.reduce((s, m) => s + m.cents, 0) > 0);
  });

  it('adds demo card money, and PayPal money only once the server has verified it', async () => {
    const r = await call(topup, 'POST', { token: ana.token, body: { method: 'card', amountCents: 10000 } });
    assert.equal(r.status, 201);
    const user = await userForToken(ana.token);
    const verified = async () => ({ ok: true, status: 'verified' });
    const unverified = async () => ({ ok: true, status: 'unverified', reason: 'no secret' });
    const rejected = async () => ({ ok: false, reason: 'amount does not match the checkout total' });
    const body = { method: 'paypal', amountCents: 2500, orderId: 'ORDER12345', ref: 'KESTREL-ABC-123' };
    await assert.rejects(topUp(user, body, unverified), { code: 'paypal_unverified' });
    await assert.rejects(topUp(user, body, rejected), { code: 'paypal_rejected' });
    const before = await balance(ana.token);
    await topUp(user, body, verified);
    assert.equal(await balance(ana.token), before + 2500);
    await assert.rejects(topUp(user, body, verified), { code: 'paypal_used' });
    await ledgerZero();
  });

  it('gives admins all transfers, the demo only its sandbox, and others nothing', async () => {
    assert.equal((await call(admin, 'GET', { token: ana.token })).status, 403);
    const sandbox = await call(admin, 'GET', { token: demo });
    assert.equal(sandbox.body.scope, 'sandbox');
    assert.ok(sandbox.body.stats.ledgerBalanced);
    assert.ok(sandbox.body.users.every((u) => ['demo', 'sample'].includes(u.kind) && u.email === null));
    assert.ok(sandbox.body.transfers.every((t) => t.from.handle !== ana.handle && t.to.handle !== ana.handle));
    const realTransfer = (await call(transactions, 'GET', { token: ana.token, query: '?filter=transfer' })).body
      .items[0];
    assert.equal(
      (await call(admin, 'POST', { token: demo, body: { action: 'flag', id: realTransfer.id } })).status,
      404,
    );

    const t = sandbox.body.transfers.find((x) => x.kind === 'transfer' && x.status === 'completed');
    const flagged = await call(admin, 'POST', { token: demo, body: { action: 'flag', id: t.id, reason: 'Looks odd' } });
    assert.deepEqual(flagged.body, { id: t.id, flagged: true, flagReason: 'Looks odd' });
    const rev = await call(admin, 'POST', { token: demo, body: { action: 'reverse', id: t.id } });
    assert.equal(rev.body.status, 'reversed');
    assert.equal(
      (await call(admin, 'POST', { token: demo, body: { action: 'reverse', id: t.id } })).body.code,
      'not_reversible',
    );
    await ledgerZero();
  });

  it('resets the shared demo on request, at most once a minute', async () => {
    await server.db.query(`update app_meta set value = '0' where key = 'demo_seeded_at'`);
    const r = await call(wallet, 'POST', { token: demo, body: { action: 'reset-demo' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.requests.filter((q) => q.status === 'pending').length, 1);
    assert.equal((await call(wallet, 'POST', { token: demo, body: { action: 'reset-demo' } })).status, 429);
    assert.equal((await call(wallet, 'POST', { token: ana.token, body: { action: 'reset-demo' } })).status, 403);
    await ledgerZero();
  });
});
