import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import * as auth from '../api/auth.ts';
import * as wallet from '../api/wallet.ts';
import { hashPassword, tokenHash, verifyPassword } from '../server/auth.ts';
import { call, freshIp, setupServer, signUp, skip } from './support/server.mjs';

describe('passwords and tokens', () => {
  it('hashes with a per-user salt and checks in constant time', async () => {
    const a = await hashPassword('kestrel123');
    const b = await hashPassword('kestrel123');
    assert.match(a, /^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    assert.notEqual(a, b);
    assert.equal(await verifyPassword('kestrel123', a), true);
    assert.equal(await verifyPassword('kestrel124', a), false);
    assert.equal(await verifyPassword('kestrel123', null), false);
    assert.equal(await verifyPassword('kestrel123', 'plain'), false);
  });

  it('keeps only a SHA-256 hash of the session token', () => {
    assert.match(tokenHash('abc'), /^[0-9a-f]{64}$/);
  });
});

describe('server: accounts and sessions', { skip }, () => {
  let server;
  before(async () => {
    server = await setupServer('kw_auth');
  });
  after(async () => {
    await server?.closeDb();
  });

  it('answers 503 without a database, so the app stays on the phone', async () => {
    const saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const r = await call(auth, 'POST', { body: { action: 'demo' } });
      assert.equal(r.status, 503);
      assert.equal(r.body.code, 'offline');
    } finally {
      process.env.DATABASE_URL = saved;
    }
  });

  it('signs up with demo welcome money, then signs in and out', async () => {
    const ip = freshIp();
    const up = await call(auth, 'POST', {
      body: { action: 'signup', email: ' Maya.Test@Example.com ', password: 'kestrel123', name: 'Maya Test' },
      ip,
    });
    assert.equal(up.status, 201);
    assert.equal(up.body.user.email, 'maya.test@example.com');
    assert.match(up.body.user.handle, /^@mayatest/);
    assert.match(up.body.token, /^[A-Za-z0-9_-]{43}$/);
    const w = await call(wallet, 'GET', { token: up.body.token });
    assert.equal(w.status, 200);
    assert.equal(w.body.balanceCents, 25000);
    assert.equal(w.body.card.frozen, false);

    const stored = await server.db.query('select token_hash from sessions');
    assert.ok(
      stored.rows.every((r) => r.token_hash !== up.body.token),
      'raw tokens are never stored',
    );

    const dup = await call(auth, 'POST', {
      body: { action: 'signup', email: 'maya.test@example.com', password: 'kestrel123', name: 'Maya' },
      ip,
    });
    assert.equal(dup.status, 409);

    const bad = await call(auth, 'POST', {
      body: { action: 'signin', email: 'maya.test@example.com', password: 'nope1234' },
      ip,
    });
    assert.equal(bad.status, 401);
    const inn = await call(auth, 'POST', {
      body: { action: 'signin', email: 'MAYA.test@example.com', password: 'kestrel123' },
      ip,
    });
    assert.equal(inn.status, 200);
    assert.equal((await call(auth, 'GET', { token: inn.body.token })).body.user.name, 'Maya Test');

    await call(auth, 'POST', { body: { action: 'signout' }, token: inn.body.token });
    assert.equal((await call(auth, 'GET', { token: inn.body.token })).status, 401);
    assert.equal((await call(wallet, 'GET', { token: 'x'.repeat(43) })).status, 401);
  });

  it('explains what is wrong with a sign-up', async () => {
    const ip = freshIp();
    const tries = [
      [{ email: 'nope', password: 'kestrel123', name: 'Al Bo' }, 'bad_email'],
      [{ email: 'a@b.co', password: 'short1', name: 'Al Bo' }, 'weak_password'],
      [{ email: 'a@b.co', password: 'longenough', name: 'Al Bo' }, 'weak_password'],
      [{ email: 'a@b.co', password: 'kestrel123', name: 'A' }, 'bad_name'],
      [{ email: 'a@b.co', password: 'kestrel123', name: 'Al Bo', handle: '@x' }, 'bad_handle'],
      [{ email: 'a@b.co', password: 'kestrel123', name: 'Al Bo', handle: '@mayac' }, 'handle_taken'],
    ];
    for (const [body, code] of tries) {
      const r = await call(auth, 'POST', { body: { action: 'signup', ...body }, ip });
      assert.equal(r.body.code, code, JSON.stringify(body));
      assert.ok(r.body.error.length > 10);
    }
  });

  it('limits sign-in tries to 10 per IP in 10 minutes', async () => {
    const ip = freshIp();
    for (let i = 0; i < 10; i++) {
      const r = await call(auth, 'POST', {
        body: { action: 'signin', email: 'who@example.com', password: 'wrong123' },
        ip,
      });
      assert.equal(r.status, 401);
    }
    const blocked = await call(auth, 'POST', {
      body: { action: 'signin', email: 'who@example.com', password: 'wrong123' },
      ip,
    });
    assert.equal(blocked.status, 429);
    const other = await call(auth, 'POST', {
      body: { action: 'signin', email: 'who@example.com', password: 'wrong123' },
      ip: freshIp(),
    });
    assert.equal(other.status, 401);
  });

  it('opens the shared demo with sample history, a waiting request and a sandboxed admin view', async () => {
    const r = await call(auth, 'POST', { body: { action: 'demo' }, ip: freshIp() });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.demo, true);
    assert.equal(r.body.user.admin, 'sandbox');
    assert.equal(r.body.user.email, null);
    const w = await call(wallet, 'GET', { token: r.body.token });
    const sum = await server.db.query(
      `select sum(e.amount_cents)::int as c from entries e join accounts a on a.id = e.account_id
       join users u on u.id = a.user_id where u.handle = '@alexmorgan' and a.kind = 'main'`,
    );
    assert.equal(w.body.balanceCents, sum.rows[0].c, 'the balance is the sum of the ledger');
    assert.ok(w.body.balanceCents > 400000);
    assert.equal(w.body.savingsCents, 125000);
    assert.equal(w.body.recent.length, 50);
    assert.ok(w.body.next);
    assert.ok(w.body.contacts.some((c) => c.handle === '@mayac' && c.sample));
    const incoming = w.body.requests.filter((q) => q.direction === 'incoming' && q.status === 'pending');
    assert.equal(incoming.length, 1);
    assert.equal(incoming[0].person.handle, '@jreid');
  });

  it('gives the admin role to ADMIN_EMAILS only', async () => {
    process.env.ADMIN_EMAILS = 'boss@example.com';
    try {
      const r = await call(auth, 'POST', {
        body: { action: 'signup', email: 'boss@example.com', password: 'kestrel123', name: 'The Boss' },
        ip: freshIp(),
      });
      assert.equal(r.body.user.admin, 'full');
      const plain = await signUp(auth, 'Plain User');
      assert.equal((await call(auth, 'GET', { token: plain.token })).body.user.admin, null);
    } finally {
      delete process.env.ADMIN_EMAILS;
    }
  });
});
