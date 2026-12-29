// Spending insights, in one shape whether the server works them out (signed in) or the phone does
// (offline wallet). Months and days follow the user's own time zone, passed as an offset in minutes.
import type { Tx } from './data';

/** Monthly budgets per category, in cents. */
export const BUDGETS: Record<string, number> = {
  food: 30_000,
  groceries: 40_000,
  transport: 20_000,
  shopping: 35_000,
  entertainment: 12_000,
  bills: 25_000,
};

export type BudgetState = 'ok' | 'near' | 'over';

export type Insights = {
  month: string;
  totalCents: number;
  byCategory: { category: string; cents: number }[];
  budgets: { category: string; limitCents: number; spentCents: number; state: BudgetState }[];
  months: { month: string; cents: number }[];
  daily: number[];
  weekCents: number;
  inMonthCents: number;
  outMonthCents: number;
};

const DAY = 86_400_000;

/** Amber from 80% of a budget, red once it's passed. */
export const budgetState = (spent: number, limit: number): BudgetState =>
  spent > limit ? 'over' : spent > limit * 0.8 ? 'near' : 'ok';

const monthKey = (y: number, m: number) => {
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Time windows for insights. `tzOffset` is Date#getTimezoneOffset() (minutes behind UTC), so a
 * month or day starts at local midnight. `monthsBack` 0 is this month.
 */
export function windows(now: number, tzOffset: number, monthsBack = 0) {
  const shift = tzOffset * 60_000;
  const local = new Date(now - shift);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const at = (yy: number, mm: number, dd = 1) => Date.UTC(yy, mm, dd) + shift;
  const today = at(y, m, local.getUTCDate());
  return {
    selected: { key: monthKey(y, m - monthsBack), start: at(y, m - monthsBack), end: at(y, m - monthsBack + 1) },
    current: { start: at(y, m), end: at(y, m + 1) },
    months: Array.from({ length: 6 }, (_, i) => ({
      key: monthKey(y, m - (5 - i)),
      start: at(y, m - (5 - i)),
      end: at(y, m - (4 - i)),
    })),
    days: Array.from({ length: 14 }, (_, i) => ({ start: today - (13 - i) * DAY, end: today - (12 - i) * DAY })),
  };
}

/** Reads the time-zone offset a client sent, keeping it to a real range. */
export const cleanOffset = (raw: unknown) => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && Math.abs(n) <= 840 ? n : 0;
};

/** Builds the answer from the summed parts (the server's SQL, or the phone's own loop). */
export function assemble(
  w: ReturnType<typeof windows>,
  parts: { byCategory: Record<string, number>; months: number[]; daily: number[]; inMonth: number; outMonth: number },
): Insights {
  const byCategory = Object.entries(parts.byCategory)
    .filter(([, c]) => c > 0)
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents);
  return {
    month: w.selected.key,
    totalCents: byCategory.reduce((s, c) => s + c.cents, 0),
    byCategory,
    budgets: Object.entries(BUDGETS).map(([category, limitCents]) => {
      const spentCents = parts.byCategory[category] || 0;
      return { category, limitCents, spentCents, state: budgetState(spentCents, limitCents) };
    }),
    months: w.months.map((mo, i) => ({ month: mo.key, cents: parts.months[i] || 0 })),
    daily: parts.daily,
    weekCents: parts.daily.slice(-7).reduce((a, b) => a + b, 0),
    inMonthCents: parts.inMonth,
    outMonthCents: parts.outMonth,
  };
}

/** The offline wallet's insights, worked out on the phone from its own transactions. */
export function localInsights(
  txs: Tx[],
  { now = Date.now(), tzOffset = new Date().getTimezoneOffset(), monthsBack = 0 } = {},
) {
  const w = windows(now, tzOffset, monthsBack);
  const c = (t: Tx) => Math.round(t.amount * 100);
  const spend = (t: Tx) => t.amount < 0 && t.category !== 'transfer';
  const inRange = (t: Tx, r: { start: number; end: number }) => t.at >= r.start && t.at < r.end;
  const byCategory: Record<string, number> = {};
  for (const t of txs)
    if (spend(t) && inRange(t, w.selected)) byCategory[t.category] = (byCategory[t.category] || 0) - c(t);
  const sum = (list: Tx[]) => list.reduce((s, t) => s + c(t), 0);
  const thisMonth = txs.filter((t) => inRange(t, w.current));
  return assemble(w, {
    byCategory,
    months: w.months.map((r) => -sum(txs.filter((t) => spend(t) && inRange(t, r)))),
    daily: w.days.map((r) => -sum(txs.filter((t) => t.amount < 0 && inRange(t, r)))),
    inMonth: sum(thisMonth.filter((t) => t.amount > 0)),
    outMonth: -sum(thisMonth.filter((t) => t.amount < 0)),
  });
}
