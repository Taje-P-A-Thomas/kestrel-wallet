import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STARTING_BALANCE, contacts, seedTransactions } from '../src/lib/data.ts';
import { gradients } from '../src/lib/gradients.ts';

const NOW = Date.UTC(2026, 11, 16, 12);

describe('sample transactions', () => {
  const txs = seedTransactions(NOW);

  it('are the same on every device', () => {
    assert.deepEqual(seedTransactions(NOW), txs);
  });

  it('are newest first with unique ids, in the past', () => {
    assert.equal(new Set(txs.map((t) => t.id)).size, txs.length);
    for (let i = 1; i < txs.length; i++) assert.ok(txs[i - 1].at >= txs[i].at);
    assert.ok(txs.every((t) => t.at < NOW));
  });

  it('use cents, with spending negative and salary positive', () => {
    for (const t of txs) {
      assert.equal(Math.round(t.amount * 100) / 100, t.amount, `${t.id} has at most two decimals`);
      if (t.category === 'income') assert.ok(t.amount > 0);
      else if (t.category !== 'transfer') assert.ok(t.amount < 0, `${t.id} spending is money out`);
    }
    assert.ok(txs.some((t) => t.title.startsWith('Salary')));
  });

  it('links transfers to known contacts and has one pending charge', () => {
    const ids = new Set(contacts.map((c) => c.id));
    for (const t of txs.filter((x) => x.counterparty)) assert.ok(ids.has(t.counterparty));
    assert.deepEqual(
      txs.filter((t) => t.status === 'pending').map((t) => t.id),
      ['pending1'],
    );
  });

  it('covers about two and a half months', () => {
    const oldest = txs.at(-1).at;
    const days = (NOW - oldest) / 86400000;
    assert.ok(days > 70 && days < 76, `${days} days`);
  });
});

describe('contacts and colours', () => {
  it('have unique handles and valid gradients', () => {
    assert.equal(new Set(contacts.map((c) => c.handle)).size, contacts.length);
    for (const c of contacts) assert.ok(c.gradient >= 0 && c.gradient < gradients.length);
    for (const g of gradients) for (const hex of g) assert.match(hex, /^#[0-9A-F]{6}$/i);
    assert.equal(STARTING_BALANCE, 4280.55);
  });
});
