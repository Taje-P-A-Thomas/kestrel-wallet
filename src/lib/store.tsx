import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { STARTING_BALANCE, seedTransactions, type Tx } from './data';

const KEY = 'kestrel:v1';
const PIN_KEY = 'kestrel_pin';
const AUTO_LOCK_MS = 60_000;
/** The web demo's PIN, shown on screen wherever a PIN is asked for. Installed apps never use it. */
export const DEMO_PIN = '1234';

/** PIN lives in the Keychain / Android Keystore via SecureStore. The web demo falls back to local storage. */
export const secure = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

/** A PayPal (test sandbox) payment. checked: PayPal confirmed it to the server. */
export type PaypalPayment = { orderId: string; checked: boolean };

/** Each PayPal order id adds money once only. */
export const paypalUsed = (txs: Tx[], orderId: string) => txs.some((t) => t.paypalOrderId === orderId);

/** The receipt note on a PayPal top-up. */
export const paypalNote = (checked: boolean) =>
  checked ? 'PayPal sandbox test, checked with PayPal' : 'PayPal sandbox test, not server-checked';

/** spent: card spending this month, known when signed in. */
export type Card = { frozen: boolean; online: boolean; contactless: boolean; limit: number; spent?: number };
export type Biometry = { available: boolean; label: string };

type Store = {
  ready: boolean;
  hasPin: boolean;
  locked: boolean;
  name: string;
  balance: number;
  savings: number;
  txs: Tx[];
  card: Card;
  biometricsOn: boolean;
  biometry: Biometry;
  hideBalance: boolean;
  setHideBalance: (v: boolean) => void;
  demo: boolean;
  setup: (name: string, pin: string, biometrics: boolean) => Promise<void>;
  tryDemo: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  confirmWithBiometrics: (reason: string) => Promise<boolean>;
  lock: () => void;
  send: (to: { id: string; name: string }, amount: number, note: string) => Tx;
  /** Adds money from the demo card, or from a PayPal test payment; false if that payment was already used. */
  addMoney: (amount: number, paypal?: PaypalPayment) => boolean;
  moveToSavings: (amount: number) => void;
  updateCard: (c: Partial<Card>) => void;
  setBiometricsOn: (v: boolean) => void;
  reset: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [locked, setLocked] = useState(true);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState(STARTING_BALANCE);
  const [savings, setSavings] = useState(1250);
  const [txs, setTxs] = useState<Tx[]>(() => seedTransactions());
  const [card, setCard] = useState<Card>({ frozen: false, online: true, contactless: true, limit: 1500 });
  const [biometricsOn, setBiometricsOn] = useState(false);
  const [biometry, setBiometry] = useState<Biometry>({ available: false, label: 'Biometrics' });
  const [hideBalance, setHideBalance] = useState(false);
  const [demo, setDemo] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const txsRef = useRef(txs);
  useEffect(() => {
    txsRef.current = txs;
  }, [txs]);

  useEffect(() => {
    (async () => {
      try {
        const [raw, pin] = await Promise.all([AsyncStorage.getItem(KEY), secure.get(PIN_KEY)]);
        if (raw) {
          const s = JSON.parse(raw);
          setName(s.name || '');
          if (typeof s.balance === 'number') setBalance(s.balance);
          if (typeof s.savings === 'number') setSavings(s.savings);
          if (s.txs) setTxs(s.txs);
          if (s.card) setCard(s.card);
          setBiometricsOn(!!s.biometricsOn);
          setHideBalance(!!s.hideBalance);
          setDemo(!!s.demo);
        }
        setHasPin(!!pin);
      } catch {
        /* fresh install */
      }
      try {
        if (Platform.OS !== 'web') {
          const [hw, enrolled, types] = await Promise.all([
            LocalAuthentication.hasHardwareAsync(),
            LocalAuthentication.isEnrolledAsync(),
            LocalAuthentication.supportedAuthenticationTypesAsync(),
          ]);
          const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
          setBiometry({
            available: hw && enrolled,
            label: face
              ? Platform.OS === 'ios'
                ? 'Face ID'
                : 'Face unlock'
              : Platform.OS === 'ios'
                ? 'Touch ID'
                : 'Fingerprint',
          });
        }
      } catch {
        /* no biometrics */
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(
      KEY,
      JSON.stringify({ name, balance, savings, txs, card, biometricsOn, hideBalance, demo }),
    ).catch(() => {});
  }, [ready, name, balance, savings, txs, card, biometricsOn, hideBalance, demo]);

  // auto-lock after a minute in the background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') backgroundedAt.current = Date.now();
      if (s === 'active' && backgroundedAt.current && Date.now() - backgroundedAt.current > AUTO_LOCK_MS)
        setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const setup = useCallback(async (n: string, pin: string, bio: boolean) => {
    await secure.set(PIN_KEY, pin);
    setName(n.trim());
    setBiometricsOn(bio);
    setHasPin(true);
    setLocked(false);
  }, []);

  // One tap into a ready-made wallet with sample money, skipping PIN setup (web visitors).
  const tryDemo = useCallback(async () => {
    await secure.set(PIN_KEY, DEMO_PIN);
    setName('Alex Morgan');
    setBiometricsOn(false);
    setDemo(true);
    setHasPin(true);
    setLocked(false);
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const saved = await secure.get(PIN_KEY);
    if (saved && saved === pin) {
      setLocked(false);
      return true;
    }
    return false;
  }, []);

  const confirmWithBiometrics = useCallback(
    async (reason: string) => {
      if (Platform.OS === 'web' || !biometry.available) return false;
      try {
        const r = await LocalAuthentication.authenticateAsync({
          promptMessage: reason,
          cancelLabel: 'Use PIN',
          disableDeviceFallback: true,
        });
        return r.success;
      } catch {
        return false;
      }
    },
    [biometry.available],
  );

  const unlockWithBiometrics = useCallback(async () => {
    const ok = await confirmWithBiometrics('Unlock Kestrel');
    if (ok) setLocked(false);
    return ok;
  }, [confirmWithBiometrics]);

  const send = useCallback((to: { id: string; name: string }, amount: number, note: string) => {
    const tx: Tx = {
      id: 't' + Date.now().toString(36),
      title: `To ${to.name}`,
      category: 'transfer',
      amount: -amount,
      at: Date.now(),
      note,
      counterparty: to.id,
      status: 'completed',
    };
    setTxs((l) => [tx, ...l]);
    setBalance((b) => Math.round((b - amount) * 100) / 100);
    return tx;
  }, []);

  const addMoney = useCallback((amount: number, paypal?: PaypalPayment) => {
    if (paypal && paypalUsed(txsRef.current, paypal.orderId)) return false;
    const tx: Tx = {
      id: 't' + Date.now().toString(36),
      title: paypal ? 'Top up · PayPal (test sandbox)' : 'Top up · Debit card ••42',
      category: 'income',
      amount,
      at: Date.now(),
      status: 'completed',
      ...(paypal ? { note: paypalNote(paypal.checked), paypalOrderId: paypal.orderId } : {}),
    };
    txsRef.current = [tx, ...txsRef.current];
    setTxs((l) => [tx, ...l]);
    setBalance((b) => Math.round((b + amount) * 100) / 100);
    return true;
  }, []);

  const moveToSavings = useCallback((amount: number) => {
    setTxs((l) => [
      {
        id: 't' + Date.now().toString(36),
        title: 'To Savings vault',
        category: 'transfer',
        amount: -amount,
        at: Date.now(),
        status: 'completed',
      },
      ...l,
    ]);
    setBalance((b) => Math.round((b - amount) * 100) / 100);
    setSavings((s) => Math.round((s + amount) * 100) / 100);
  }, []);

  const updateCard = useCallback((c: Partial<Card>) => setCard((cur) => ({ ...cur, ...c })), []);
  const lock = useCallback(() => setLocked(true), []);

  const reset = useCallback(async () => {
    await Promise.all([AsyncStorage.removeItem(KEY), secure.del(PIN_KEY)]);
    setHasPin(false);
    setName('');
    setBalance(STARTING_BALANCE);
    setSavings(1250);
    setTxs(seedTransactions());
    setBiometricsOn(false);
    setDemo(false);
    setLocked(true);
  }, []);

  const value = useMemo<Store>(
    () => ({
      ready,
      hasPin,
      locked,
      demo,
      tryDemo,
      name,
      balance,
      savings,
      txs,
      card,
      biometricsOn,
      biometry,
      hideBalance,
      setHideBalance,
      setup,
      unlockWithPin,
      unlockWithBiometrics,
      confirmWithBiometrics,
      lock,
      send,
      addMoney,
      moveToSavings,
      updateCard,
      setBiometricsOn,
      reset,
    }),
    [
      ready,
      hasPin,
      locked,
      demo,
      tryDemo,
      name,
      balance,
      savings,
      txs,
      card,
      biometricsOn,
      biometry,
      hideBalance,
      setup,
      unlockWithPin,
      unlockWithBiometrics,
      confirmWithBiometrics,
      lock,
      send,
      addMoney,
      moveToSavings,
      updateCard,
      reset,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet outside provider');
  return v;
}
