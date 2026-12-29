// Data hooks for screens that read more than the home snapshot: insights and searchable history.
// Signed in, both come from the server; on the phone-only wallet they are worked out locally.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from './account';
import { ApiError, endpoints } from './api';
import { txFrom } from './bank';
import type { Tx } from './data';
import { localInsights, type Insights } from './insights';
import { useWallet } from './store';

type Load = { loading: boolean; error: string };

const message = (e: unknown) =>
  e instanceof ApiError && e.offline
    ? 'Offline: showing what was saved on this phone.'
    : e instanceof Error
      ? e.message
      : 'Something went wrong.';

/** Insights for a month (0 = this month). */
export function useInsights(monthsBack: number): Insights & Load & { reload: () => void } {
  const { status, call, snapshot } = useAccount();
  const { txs } = useWallet();
  const server = status === 'signed-in';
  const [data, setData] = useState<Record<number, Insights>>({});
  const [state, setState] = useState<Load>({ loading: false, error: '' });
  const [tick, setTick] = useState(0);
  const local = useMemo(() => localInsights(txs, { monthsBack }), [txs, monthsBack]);
  // Refetch only when the money changed (a new line or a new balance), not on every poll.
  const changed = `${snapshot?.balanceCents}:${snapshot?.recent[0]?.id}`;

  useEffect(() => {
    if (!server) return;
    let alive = true;
    setState({ loading: true, error: '' });
    call((t) => endpoints.insights(t, monthsBack), { refresh: false })
      .then((r) => {
        if (!alive) return;
        setData((d) => ({ ...d, [monthsBack]: r }));
        setState({ loading: false, error: '' });
      })
      .catch((e) => {
        if (alive) setState({ loading: false, error: message(e) });
      });
    return () => {
      alive = false;
    };
    // A new snapshot (after a payment) means the numbers may have changed.
  }, [server, monthsBack, call, changed, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const shown = server ? data[monthsBack] : local;
  return { ...(shown || EMPTY), loading: server && !shown && state.loading, error: state.error, reload };
}

const EMPTY: Insights = {
  month: '',
  totalCents: 0,
  byCategory: [],
  budgets: [],
  months: [],
  daily: Array(14).fill(0),
  weekCents: 0,
  inMonthCents: 0,
  outMonthCents: 0,
};

/** Server-side search and filters over history, a page at a time. */
export function useHistory(q: string, filter: string, enabled = true) {
  const { call, snapshot } = useAccount();
  const [items, setItems] = useState<Tx[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<Load>({ loading: true, error: '' });
  const asked = useRef(0);

  const load = useCallback(
    async (cursor: string | null) => {
      const id = ++asked.current;
      setState({ loading: true, error: '' });
      try {
        const page = await call((t) => endpoints.history(t, { q, filter, cursor, limit: 40 }), { refresh: false });
        if (id !== asked.current) return;
        setItems((list) => (cursor ? [...list, ...page.items.map(txFrom)] : page.items.map(txFrom)));
        setNext(page.next);
        setState({ loading: false, error: '' });
      } catch (e) {
        if (id === asked.current) setState({ loading: false, error: message(e) });
      }
    },
    [call, q, filter],
  );

  // Search after a short pause in typing; reload when the snapshot changes (a new payment).
  const latest = snapshot?.recent[0]?.id;
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => load(null), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [enabled, load, q, latest]);

  const more = useCallback(() => {
    if (next && !state.loading) load(next);
  }, [next, state.loading, load]);

  return { items, more, hasMore: !!next, ...state, reload: () => load(null) };
}
