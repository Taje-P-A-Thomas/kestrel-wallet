// The app side of "Pay with PayPal (test sandbox)": whether it's offered, and the checkout a phone
// keeps while the buyer adds money on the web preview's PayPal page.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { isPaypalEnabled, paypalClientId, WEB_PREVIEW_URL } from './paypal';

/** Offered when this build has the client ID, or (on a phone) when the web preview says PayPal is on. */
export function usePaypalAvailable() {
  const built = isPaypalEnabled(paypalClientId());
  const [remote, setRemote] = useState(false);
  useEffect(() => {
    if (built || Platform.OS === 'web') return;
    let alive = true;
    fetch(`${WEB_PREVIEW_URL}/api/paypal-config`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { enabled?: unknown } | null) => alive && setRemote(j?.enabled === true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [built]);
  return built || remote;
}

const KEY = 'kestrel:paypal-pending';
/** A phone top-up waits this long for the buyer to come back from PayPal. */
const WAIT_MS = 2 * 3600 * 1000;

/** A top-up waiting for PayPal: the amount in US dollars. */
export type PendingPaypal = { ref: string; usd: number; at: number };

export async function savePending(p: Omit<PendingPaypal, 'at'>) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...p, at: Date.now() }));
}

export async function loadPending(): Promise<PendingPaypal | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingPaypal) : null;
  } catch {
    return null;
  }
}

export async function clearPending() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

/** The saved top-up this return from PayPal belongs to, if it is still fresh. */
export function pendingFor(p: PendingPaypal | null, ref: string | undefined, now = Date.now()) {
  return p && ref && p.ref === ref && now - p.at < WAIT_MS ? p : null;
}
