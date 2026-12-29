// Sample data on the server: the two system accounts, six sample people the demo can pay, and the
// shared demo account with about 75 days of history. The demo resets itself when it gets old or busy.
import { contacts, seedTransactions, STARTING_BALANCE } from '../src/lib/data';
import { transaction, type Db } from './db';
import { HttpError } from './http';
import { assertBalanced, systemAccount, type JournalInput, type Leg } from './ledger';

export const DEMO_HANDLE = '@alexmorgan';
const DEMO_NAME = 'Alex Morgan';
/** Each sample person starts with this much demo money. */
const SAMPLE_OPENING = 5_000_000;
const SAVINGS_OPENING = 125_000;
/** The demo resets after this long, or once it holds this many journals. */
const DEMO_MAX_AGE_MS = 12 * 3600 * 1000;
const DEMO_MAX_JOURNALS = 600;

async function openWalletRows(db: Db, userId: number) {
  await db.query(
    `insert into accounts (user_id, kind) values ($1, 'main'), ($1, 'savings') on conflict (user_id, kind) do nothing`,
    [userId],
  );
  await db.query('insert into cards (user_id) values ($1) on conflict (user_id) do nothing', [userId]);
}

async function mainAccount(db: Db, userId: number, kind: 'main' | 'savings' = 'main') {
  const { rows } = await db.query<{ id: string }>('select id from accounts where user_id = $1 and kind = $2', [
    userId,
    kind,
  ]);
  return Number(rows[0].id);
}

/** Posts many journals in three round trips (ids first, then journals, then entries). */
export async function postMany(db: Db, items: { j: JournalInput; legs: Leg[] }[]) {
  if (!items.length) return [];
  items.forEach((i) => assertBalanced(i.legs));
  const { rows } = await db.query<{ id: string }>(
    `select nextval(pg_get_serial_sequence('journal', 'id')) as id from generate_series(1, $1::int)`,
    [items.length],
  );
  const ids = rows.map((r) => Number(r.id));
  await db.query(
    `insert into journal (id, kind, title, category, note, status, created_by, created_at)
     select * from unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::bigint[], $8::timestamptz[])`,
    [
      ids,
      items.map((i) => i.j.kind),
      items.map((i) => i.j.title),
      items.map((i) => i.j.category),
      items.map((i) => i.j.note || null),
      items.map((i) => i.j.status || 'completed'),
      items.map((i) => i.j.createdBy ?? null),
      items.map((i) => (i.j.at ?? new Date()).toISOString()),
    ],
  );
  const flat = items.flatMap((i, n) => i.legs.map((l) => [ids[n], l.accountId, l.cents] as const));
  await db.query(
    `insert into entries (journal_id, account_id, amount_cents)
     select * from unnest($1::bigint[], $2::bigint[], $3::bigint[])`,
    [flat.map((f) => f[0]), flat.map((f) => f[1]), flat.map((f) => f[2])],
  );
  return ids;
}

/** System accounts, sample people and the demo user. Safe to run on every cold start. */
export async function seedBase(db: Db) {
  await db.query(
    `insert into accounts (user_id, kind)
     select null, k from unnest(array['funding', 'merchants']) as k
     where not exists (select 1 from accounts a where a.user_id is null and a.kind = k)`,
  );
  const funding = await systemAccount(db, 'funding');
  for (const c of contacts) {
    const { rows } = await db.query<{ id: string }>(
      `insert into users (handle, name, kind) values ($1, $2, 'sample') on conflict (handle) do nothing returning id`,
      [c.handle, c.name],
    );
    if (!rows[0]) continue;
    const id = Number(rows[0].id);
    await openWalletRows(db, id);
    await postMany(db, [
      {
        j: { kind: 'opening', title: 'Opening balance (demo money)', category: 'income', createdBy: id },
        legs: [
          { accountId: funding, cents: -SAMPLE_OPENING },
          { accountId: await mainAccount(db, id), cents: SAMPLE_OPENING },
        ],
      },
    ]);
  }
  const { rows } = await db.query<{ id: string }>(
    `insert into users (handle, name, kind) values ($1, $2, 'demo') on conflict (handle) do nothing returning id`,
    [DEMO_HANDLE, DEMO_NAME],
  );
  if (rows[0]) {
    await openWalletRows(db, Number(rows[0].id));
    await resetDemo(db);
  }
}

async function demoId(db: Db) {
  const { rows } = await db.query<{ id: string }>('select id from users where handle = $1', [DEMO_HANDLE]);
  return Number(rows[0].id);
}

/** Wipes the demo account's money movements and requests, then writes fresh sample history. */
export async function resetDemo(db: Db, now = Date.now()) {
  const id = await demoId(db);
  const main = await mainAccount(db, id);
  const savings = await mainAccount(db, id, 'savings');
  const funding = await systemAccount(db, 'funding');
  const merchants = await systemAccount(db, 'merchants');
  await db.query('delete from money_requests where requester_id = $1 or payer_id = $1', [id]);
  await db.query(
    `delete from journal where id in (select journal_id from entries where account_id = any($1::bigint[]))`,
    [[main, savings]],
  );
  await db.query(
    `update cards set frozen = false, online = true, contactless = true, monthly_limit_cents = 150000, updated_at = now()
     where user_id = $1`,
    [id],
  );
  const { rows } = await db.query<{ id: string; handle: string }>(
    `select a.id, u.handle from accounts a join users u on u.id = a.user_id where u.kind = 'sample' and a.kind = 'main'`,
  );
  const sampleAccount = new Map(rows.map((r) => [r.handle, Number(r.id)]));
  const contactHandle = new Map(contacts.map((c) => [c.id, c.handle]));

  const history = seedTransactions(now);
  const items: { j: JournalInput; legs: Leg[] }[] = [];
  let net = 0;
  for (const t of history) {
    const c = Math.round(t.amount * 100);
    net += c;
    const at = new Date(t.at);
    const status = t.status === 'pending' ? 'pending' : 'completed';
    const other = t.counterparty ? sampleAccount.get(contactHandle.get(t.counterparty) || '') : undefined;
    if (other) {
      items.push({
        j: {
          kind: 'transfer',
          title: 'Transfer',
          category: 'transfer',
          note: t.note,
          createdBy: c < 0 ? id : null,
          at,
        },
        legs: [
          { accountId: main, cents: c },
          { accountId: other, cents: -c },
        ],
      });
    } else {
      const kind = t.category === 'income' ? 'salary' : 'spend';
      items.push({
        j: { kind, title: t.title, category: t.category, status, createdBy: id, at },
        legs: [
          { accountId: main, cents: c },
          { accountId: c < 0 ? merchants : funding, cents: -c },
        ],
      });
    }
  }
  const oldest = history.length ? Math.min(...history.map((t) => t.at)) : now;
  const opening = Math.max(50_000, Math.round(STARTING_BALANCE * 100) - net);
  const openAt = new Date(oldest - 86400000);
  items.push(
    {
      j: { kind: 'opening', title: 'Opening balance (demo money)', category: 'income', createdBy: id, at: openAt },
      legs: [
        { accountId: funding, cents: -opening },
        { accountId: main, cents: opening },
      ],
    },
    {
      j: { kind: 'opening', title: 'Savings vault opened', category: 'transfer', createdBy: id, at: openAt },
      legs: [
        { accountId: funding, cents: -SAVINGS_OPENING },
        { accountId: savings, cents: SAVINGS_OPENING },
      ],
    },
  );
  await postMany(db, items);
  // One request waiting for the demo to pay or decline.
  await db.query(
    `insert into money_requests (requester_id, payer_id, amount_cents, note, created_at)
     select u.id, $1, 1850, 'Lunch on Friday 🌮', to_timestamp($2::double precision / 1000)
     from users u where u.handle = '@jreid'`,
    [id, now - 3 * 3600 * 1000],
  );
  await db.query(
    `insert into app_meta (key, value) values ('demo_seeded_at', $1)
     on conflict (key) do update set value = excluded.value`,
    [String(now)],
  );
}

/** Resets the demo first when it is older than 12 hours or holds too many journals. */
export async function ensureDemo() {
  await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(7311)');
    const { rows } = await c.query<{ value: string }>(`select value from app_meta where key = 'demo_seeded_at'`);
    const age = Date.now() - Number(rows[0]?.value || 0);
    const { rows: count } = await c.query<{ n: string }>(
      `select count(distinct e.journal_id) as n from entries e join accounts a on a.id = e.account_id
       join users u on u.id = a.user_id where u.handle = $1`,
      [DEMO_HANDLE],
    );
    if (age > DEMO_MAX_AGE_MS || Number(count[0].n) > DEMO_MAX_JOURNALS) await resetDemo(c);
  });
}

/** The demo's own "Reset demo wallet" button: at most once a minute, since everyone shares it. */
export async function resetDemoNow() {
  await transaction(async (c) => {
    await c.query('select pg_advisory_xact_lock(7311)');
    const { rows } = await c.query<{ value: string }>(`select value from app_meta where key = 'demo_seeded_at'`);
    if (Date.now() - Number(rows[0]?.value || 0) < 60_000) {
      throw new HttpError(429, 'The demo was reset a moment ago. Try again in a minute.', 'rate_limited');
    }
    await resetDemo(c);
  });
}
