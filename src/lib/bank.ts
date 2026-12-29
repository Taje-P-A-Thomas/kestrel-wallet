// One view of the wallet for every screen. Signed in, the numbers come from the server's ledger
// and every action is a server call. Signed out (or set up offline), it is the wallet saved on this
// phone, exactly as before.
import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import { useAccount } from './account';
import { endpoints, toCentsInt, type ApiCard, type ApiPerson, type ApiRequest, type ApiTx } from './api';
import { contacts as sampleContacts, type Tx } from './data';
import { checkPayment, verifyUrl } from './paypal';
import { useWallet, type Card } from './store';

/** Someone to pay: on the server, `id` is their @handle. */
export type Person = { id: string; name: string; handle: string; gradient: number };

/** A steady avatar colour from a handle, matching the sample people's own. */
export function gradientFor(handle: string) {
  const known = sampleContacts.find((c) => c.handle === handle);
  if (known) return known.gradient;
  let h = 0;
  for (const ch of handle) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 6;
}

export const personFrom = (p: ApiPerson): Person => ({
  id: p.handle,
  name: p.name,
  handle: p.handle,
  gradient: gradientFor(p.handle),
});

/** A server line of history in the app's own shape (dollars, newest first). */
export const txFrom = (t: ApiTx): Tx => ({
  id: t.id,
  title: t.title,
  category: t.category,
  amount: t.amountCents / 100,
  at: t.at,
  note: t.note || undefined,
  status: t.status,
  counterparty: t.counterparty?.handle,
  counterpartyName: t.counterparty?.name,
  flagged: t.flagged || undefined,
});

export const cardFrom = (c: ApiCard): Card => ({
  frozen: c.frozen,
  online: c.online,
  contactless: c.contactless,
  limit: c.limitCents / 100,
  spent: c.spentCents / 100,
});

export type PaypalPaid = { orderId: string; ref: string };

type Account = ReturnType<typeof useAccount>;

/** Saves card switches on the server, showing the change at once and putting it back if it fails. */
async function saveCard(
  patch: Partial<Card>,
  {
    call,
    setSnapshot,
    refresh,
    snap,
  }: Pick<Account, 'call' | 'setSnapshot' | 'refresh'> & { snap: Account['snapshot'] },
) {
  const body: Parameters<typeof endpoints.updateCard>[1] = {};
  if (patch.frozen !== undefined) body.frozen = patch.frozen;
  if (patch.online !== undefined) body.online = patch.online;
  if (patch.contactless !== undefined) body.contactless = patch.contactless;
  if (patch.limit !== undefined) body.limitCents = toCentsInt(patch.limit);
  if (snap) setSnapshot({ ...snap, card: { ...snap.card, ...body } });
  try {
    await call((t) => endpoints.updateCard(t, body));
  } catch (e) {
    await refresh();
    throw e;
  }
}

export function useBank() {
  const wallet = useWallet();
  const account = useAccount();
  const { call, setSnapshot, refresh, snapshot: snap } = account;
  const server = account.status === 'signed-in';
  const { send: sendLocal, addMoney: addLocal, moveToSavings: saveLocal, updateCard: cardLocal } = wallet;

  const txs = useMemo(() => (server ? (snap?.recent || []).map(txFrom) : wallet.txs), [server, snap, wallet.txs]);
  const people = useMemo<Person[]>(
    () =>
      server
        ? (snap?.contacts || []).map(personFrom)
        : sampleContacts.map((c) => ({ id: c.id, name: c.name, handle: c.handle, gradient: c.gradient })),
    [server, snap],
  );

  const send = useCallback(
    async (to: Person, amount: number, note: string, idempotencyKey: string) => {
      if (!server) return sendLocal({ id: to.id, name: to.name }, amount, note);
      const r = await call((t) =>
        endpoints.send(t, { to: to.handle, amountCents: toCentsInt(amount), note: note || undefined, idempotencyKey }),
      );
      return { id: r.id, title: `To ${r.to.name}` };
    },
    [server, sendLocal, call],
  );

  /** Adds money; throws an Error whose message the screen shows when nothing was added. */
  const addMoney = useCallback(
    async (usd: number, paypal?: PaypalPaid) => {
      if (server) {
        await call((t) =>
          endpoints.topUp(t, {
            method: paypal ? 'paypal' : 'card',
            amountCents: toCentsInt(usd),
            ...(paypal ? { orderId: paypal.orderId, ref: paypal.ref } : {}),
          }),
        );
        return;
      }
      if (!paypal) {
        addLocal(usd);
        return;
      }
      const check = await checkPayment(
        { orderId: paypal.orderId, usd, ref: paypal.ref },
        { url: verifyUrl(Platform.OS) },
      );
      if (!check.ok) throw new Error(`PayPal didn't confirm this payment (${check.reason}). Nothing was added.`);
      if (!addLocal(usd, { orderId: paypal.orderId, checked: check.checked })) {
        throw new Error('That PayPal payment was already used.');
      }
    },
    [server, addLocal, call],
  );

  const moveToSavings = useCallback(
    async (amount: number) => {
      if (!server) return saveLocal(amount);
      await call((t) => endpoints.savings(t, toCentsInt(amount)));
    },
    [server, saveLocal, call],
  );

  const updateCard = useCallback(
    async (patch: Partial<Card>) => {
      if (!server) return cardLocal(patch);
      await saveCard(patch, { call, setSnapshot, refresh, snap });
    },
    [server, cardLocal, call, setSnapshot, refresh, snap],
  );

  return {
    /** 'server' when signed in to a Kestrel account, 'device' for the wallet saved on this phone. */
    mode: server ? ('server' as const) : ('device' as const),
    online: server && account.online,
    user: account.user,
    name: (server ? account.user?.name : wallet.name) || '',
    balance: server ? (snap?.balanceCents ?? 0) / 100 : wallet.balance,
    savings: server ? (snap?.savingsCents ?? 0) / 100 : wallet.savings,
    loaded: !server || !!snap,
    txs,
    card: server && snap ? cardFrom(snap.card) : wallet.card,
    people,
    requests: (server ? snap?.requests : []) || ([] as ApiRequest[]),
    send,
    addMoney,
    moveToSavings,
    updateCard,
    refresh,
  };
}
