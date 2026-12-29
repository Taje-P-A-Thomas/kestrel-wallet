// The demo debit card's controls, kept on the server: freeze, online and contactless switches, and a
// monthly limit. A test card payment shows the rules at work (declined when frozen, switched off,
// over the limit or over the balance).
import type { User } from './auth';
import { db, transaction, type Db } from './db';
import { HttpError } from './http';
import { accountOf, balanceCents, lockAccounts, post, systemAccount } from './ledger';
import * as v from './validate';

export type ApiCard = {
  frozen: boolean;
  online: boolean;
  contactless: boolean;
  limitCents: number;
  spentCents: number;
};

/** Card spending so far this calendar month (UTC), in cents. */
async function spentThisMonth(dbc: Db, accountId: number) {
  const { rows } = await dbc.query<{ total: string }>(
    `select coalesce(sum(-e.amount_cents), 0) as total from entries e join journal j on j.id = e.journal_id
     where e.account_id = $1 and j.kind = 'spend' and e.amount_cents < 0 and j.created_at >= date_trunc('month', now())`,
    [accountId],
  );
  return Number(rows[0].total);
}

export async function getCard(dbc: Db, userId: number): Promise<ApiCard> {
  const { rows } = await dbc.query<{
    frozen: boolean;
    online: boolean;
    contactless: boolean;
    monthly_limit_cents: string;
  }>('select frozen, online, contactless, monthly_limit_cents from cards where user_id = $1', [userId]);
  if (!rows[0]) throw new HttpError(404, 'No card on this account.', 'no_card');
  return {
    frozen: rows[0].frozen,
    online: rows[0].online,
    contactless: rows[0].contactless,
    limitCents: Number(rows[0].monthly_limit_cents),
    spentCents: await spentThisMonth(dbc, await accountOf(dbc, userId)),
  };
}

/** Changes any of the switches or the limit ($100 to $10,000). */
export async function updateCard(user: User, body: Record<string, unknown>) {
  const sets: string[] = [];
  const values: unknown[] = [user.id];
  for (const k of ['frozen', 'online', 'contactless'] as const) {
    if (body[k] === undefined) continue;
    if (typeof body[k] !== 'boolean') throw new HttpError(400, `${k} must be true or false.`, 'bad_card');
    values.push(body[k]);
    sets.push(`${k} = $${values.length}`);
  }
  if (body.limitCents !== undefined) {
    values.push(v.cents(body.limitCents, { min: 10_000, max: 1_000_000, label: 'The monthly limit' }));
    sets.push(`monthly_limit_cents = $${values.length}`);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to change.', 'bad_card');
  await db.query(`update cards set ${sets.join(', ')}, updated_at = now() where user_id = $1`, values);
  return getCard(db, user.id);
}

const TEST_SHOP = { online: 'Kestrel Test Shop (online)', contactless: 'Kestrel Test Café (contactless)' };

/** A test card payment. Declines come back as approved: false with the reason. */
export async function testCardPayment(user: User, body: Record<string, unknown>) {
  const channel = body.channel === 'contactless' ? 'contactless' : 'online';
  const amount = v.cents(body.amountCents ?? 1299, { max: 100_000 });
  return transaction(async (c) => {
    const main = await accountOf(c, user.id);
    await lockAccounts(c, [main]);
    const card = await getCard(c, user.id);
    const decline = (reason: string) => ({ approved: false as const, reason, card });
    if (card.frozen) return decline('Declined: the card is frozen.');
    if (!card[channel]) return decline(`Declined: ${channel} payments are switched off.`);
    if (card.spentCents + amount > card.limitCents) {
      return decline(`Declined: this would pass your ${v.usd(card.limitCents)} monthly limit.`);
    }
    const balance = await balanceCents(c, main);
    if (amount > balance) return decline('Declined: not enough money in the account.');
    const journalId = await post(
      c,
      {
        kind: 'spend',
        title: TEST_SHOP[channel],
        category: 'shopping',
        note: 'Test card payment (demo)',
        createdBy: user.id,
      },
      [
        { accountId: main, cents: -amount },
        { accountId: await systemAccount(c, 'merchants'), cents: amount },
      ],
    );
    return {
      approved: true as const,
      reason: `Approved: ${v.usd(amount)} at ${TEST_SHOP[channel]}.`,
      id: `j${journalId}`,
      card: { ...card, spentCents: card.spentCents + amount },
    };
  });
}
