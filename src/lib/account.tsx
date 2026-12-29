// The signed-in Kestrel account: the session token (Keychain / Keystore on phones), the latest
// wallet snapshot from the server (kept on the phone for offline viewing), and one `call` helper
// that every server action goes through, so an ended session or a lost connection is handled once.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, endpoints, type ApiUser, type Summary } from './api';
import { secure, useWallet } from './store';

const TOKEN_KEY = 'kestrel_session';
const CACHE_KEY = 'kestrel:account';
const POLL_MS = 45_000;

export type AccountStatus = 'loading' | 'signed-out' | 'signed-in';

type Account = {
  status: AccountStatus;
  user: ApiUser | null;
  /** Whether the last call reached the server. */
  online: boolean;
  syncing: boolean;
  snapshot: Summary | null;
  /** A one-line message for the welcome screen, e.g. after a session ends. */
  notice: string;
  signIn: (email: string, password: string) => Promise<ApiUser>;
  signUp: (body: { name: string; email: string; password: string; handle?: string }) => Promise<ApiUser>;
  demo: () => Promise<ApiUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Runs a server call with the session token; refreshes the snapshot afterwards unless told not to. */
  call: <T>(fn: (token: string) => Promise<T>, opts?: { refresh?: boolean }) => Promise<T>;
  setSnapshot: (s: Summary) => void;
};

const Ctx = createContext<Account | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  const [status, setStatus] = useState<AccountStatus>('loading');
  const [user, setUser] = useState<ApiUser | null>(null);
  const [snapshot, setSnap] = useState<Summary | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState('');
  const token = useRef<string | null>(null);
  const resetWallet = useRef(wallet.reset);
  useEffect(() => {
    resetWallet.current = wallet.reset;
  });

  const setSnapshot = useCallback((s: Summary) => {
    setSnap(s);
    setUser(s.user);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(s)).catch(() => {});
  }, []);

  const forget = useCallback(async (message = '') => {
    token.current = null;
    await Promise.all([secure.del(TOKEN_KEY), AsyncStorage.removeItem(CACHE_KEY)]).catch(() => {});
    setSnap(null);
    setUser(null);
    setStatus('signed-out');
    setNotice(message);
  }, []);

  const call = useCallback(
    async <T,>(fn: (t: string) => Promise<T>, opts: { refresh?: boolean } = {}): Promise<T> => {
      const t = token.current;
      if (!t) throw new ApiError('Sign in first.', 401, 'signed_out');
      try {
        const out = await fn(t);
        setOnline(true);
        if (opts.refresh !== false) endpoints.summary(t).then(setSnapshot, () => {});
        return out;
      } catch (e) {
        if (e instanceof ApiError && e.offline) setOnline(false);
        if (e instanceof ApiError && e.status === 401) {
          await forget('Your session ended. Sign in again.');
          await resetWallet.current();
        }
        throw e;
      }
    },
    [forget, setSnapshot],
  );

  const refresh = useCallback(async () => {
    if (!token.current) return;
    setSyncing(true);
    try {
      setSnapshot(await call(endpoints.summary, { refresh: false }));
    } catch {
      /* offline: keep showing the saved snapshot */
    } finally {
      setSyncing(false);
    }
  }, [call, setSnapshot]);

  // Load a saved session, show the saved snapshot at once, then fetch a fresh one.
  useEffect(() => {
    (async () => {
      try {
        const [saved, cached] = await Promise.all([secure.get(TOKEN_KEY), AsyncStorage.getItem(CACHE_KEY)]);
        if (saved) {
          token.current = saved;
          if (cached) {
            const s = JSON.parse(cached) as Summary;
            setSnap(s);
            setUser(s.user);
          }
          setStatus('signed-in');
          refresh();
          return;
        }
      } catch {
        /* nothing saved */
      }
      setStatus('signed-out');
    })();
  }, [refresh]);

  // Stay fresh: on coming back to the app, and every 45 seconds while it's open.
  useEffect(() => {
    if (status !== 'signed-in') return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    const timer = setInterval(() => AppState.currentState === 'active' && refresh(), POLL_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [status, refresh]);

  const start = useCallback(
    async ({ user: u, token: t }: { user: ApiUser; token: string }) => {
      token.current = t;
      await secure.set(TOKEN_KEY, t);
      setUser(u);
      setNotice('');
      setOnline(true);
      setStatus('signed-in');
      await refresh();
      return u;
    },
    [refresh],
  );

  const signIn = useCallback(
    async (email: string, password: string) => start(await endpoints.signIn(email, password)),
    [start],
  );
  const signUp = useCallback(
    async (body: { name: string; email: string; password: string; handle?: string }) =>
      start(await endpoints.signUp(body)),
    [start],
  );
  const demo = useCallback(async () => start(await endpoints.demo()), [start]);

  const signOut = useCallback(async () => {
    const t = token.current;
    if (t) await endpoints.signOut(t).catch(() => {});
    await forget();
  }, [forget]);

  const value = useMemo<Account>(
    () => ({
      status,
      user,
      online,
      syncing,
      snapshot,
      notice,
      signIn,
      signUp,
      demo,
      signOut,
      refresh,
      call,
      setSnapshot,
    }),
    [status, user, online, syncing, snapshot, notice, signIn, signUp, demo, signOut, refresh, call, setSnapshot],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccount outside provider');
  return v;
}
