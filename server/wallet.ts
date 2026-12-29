// The home screen in one request: who you are, balances (sums of the ledger), the card, requests,
// people to pay and the latest history.
import { publicUser, type User } from './auth';
import { db } from './db';
import { getCard } from './cards';
import { listHistory } from './history';
import { accountOf, balanceCents } from './ledger';
import { listRequests } from './requests';

/** People to pay: those you've paid or been paid by lately, then the sample people. */
export async function contactsFor(user: User) {
  const main = await accountOf(db, user.id);
  const { rows } = await db.query<{ handle: string; name: string; sample: boolean }>(
    `select handle, name, sample, at from (
       select distinct on (u.id) u.handle, u.name, false as sample, j.created_at as at
       from entries e join journal j on j.id = e.journal_id and j.kind = 'transfer'
       join entries e2 on e2.journal_id = j.id and e2.account_id <> e.account_id
       join accounts a on a.id = e2.account_id and a.kind = 'main'
       join users u on u.id = a.user_id and u.kind = 'person'
       where e.account_id = $1
       order by u.id, j.created_at desc
     ) recent
     union all
     select handle, name, true, created_at from users where kind = 'sample'
     order by sample, at desc
     limit 16`,
    [main],
  );
  return rows.map((r) => ({ handle: r.handle, name: r.name, sample: r.sample }));
}

export async function summary(user: User) {
  const [main, savings] = await Promise.all([accountOf(db, user.id), accountOf(db, user.id, 'savings')]);
  const [balance, saved, card, requests, contacts, recent] = await Promise.all([
    balanceCents(db, main),
    balanceCents(db, savings),
    getCard(db, user.id),
    listRequests(db, user),
    contactsFor(user),
    listHistory(db, user.id, { limit: 50 }),
  ]);
  return {
    user: publicUser(user),
    balanceCents: balance,
    savingsCents: saved,
    card,
    requests,
    contacts,
    recent: recent.items,
    next: recent.next,
  };
}
