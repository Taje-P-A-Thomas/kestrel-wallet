// Spending insights worked out in Postgres from the ledger: category totals for a month, budgets,
// six months of spending, the last 14 days, and money in and out this month.
import { assemble, windows } from '../src/lib/insights';
import type { Db } from './db';
import { accountOf } from './ledger';

const iso = (ms: number) => new Date(ms).toISOString();

export async function insightsFor(db: Db, userId: number, { tzOffset = 0, monthsBack = 0, now = Date.now() } = {}) {
  const w = windows(now, tzOffset, Math.min(Math.max(Math.floor(monthsBack), 0), 5));
  const account = await accountOf(db, userId);
  const mine = `select j.created_at, j.category, e.amount_cents from entries e join journal j on j.id = e.journal_id
                where e.account_id = $1 and j.created_at >= $2 and j.created_at < $3`;
  const since = Math.min(w.months[0].start, w.days[0].start);
  const until = Math.max(w.current.end, w.days[13].end);

  const [cats, months, days, flow] = await Promise.all([
    db.query<{ category: string; cents: string }>(
      `select category, sum(-amount_cents) as cents from (${mine}) m
       where amount_cents < 0 and category <> 'transfer' group by category`,
      [account, iso(w.selected.start), iso(w.selected.end)],
    ),
    db.query<{ i: string; cents: string }>(
      `select b.i, coalesce(sum(-m.amount_cents) filter (where m.amount_cents < 0 and m.category <> 'transfer'), 0) as cents
       from unnest($4::timestamptz[], $5::timestamptz[]) with ordinality as b(s, t, i)
       left join (${mine}) m on m.created_at >= b.s and m.created_at < b.t
       group by b.i order by b.i`,
      [account, iso(since), iso(until), w.months.map((r) => iso(r.start)), w.months.map((r) => iso(r.end))],
    ),
    db.query<{ i: string; cents: string }>(
      `select b.i, coalesce(sum(-m.amount_cents) filter (where m.amount_cents < 0), 0) as cents
       from unnest($4::timestamptz[], $5::timestamptz[]) with ordinality as b(s, t, i)
       left join (${mine}) m on m.created_at >= b.s and m.created_at < b.t
       group by b.i order by b.i`,
      [account, iso(since), iso(until), w.days.map((r) => iso(r.start)), w.days.map((r) => iso(r.end))],
    ),
    db.query<{ inflow: string; outflow: string }>(
      `select coalesce(sum(amount_cents) filter (where amount_cents > 0), 0) as inflow,
              coalesce(sum(-amount_cents) filter (where amount_cents < 0), 0) as outflow
       from (${mine}) m`,
      [account, iso(w.current.start), iso(w.current.end)],
    ),
  ]);
  return assemble(w, {
    byCategory: Object.fromEntries(cats.rows.map((r) => [r.category, Number(r.cents)])),
    months: months.rows.map((r) => Number(r.cents)),
    daily: days.rows.map((r) => Number(r.cents)),
    inMonth: Number(flow.rows[0].inflow),
    outMonth: Number(flow.rows[0].outflow),
  });
}
