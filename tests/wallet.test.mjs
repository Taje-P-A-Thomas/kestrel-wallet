import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STARTING_BALANCE } from '../src/lib/data.ts';
import { DEMO_PIN, WalletProvider } from '../src/lib/store.tsx';
import * as biometrics from './support/mocks/expo-local-authentication.mjs';
import * as SecureStore from './support/mocks/expo-secure-store.mjs';
import { render, reset } from './support/mocks/react.mjs';

const flush = () => new Promise((r) => setTimeout(r, 0));

/** Mounts the provider and returns a function that re-renders and gives the current store. */
async function mount() {
  reset();
  const wallet = () => render(WalletProvider, { children: null }).props.value;
  wallet();
  await flush();
  return wallet;
}

describe('wallet store', () => {
  beforeEach(async () => {
    AsyncStorage.__reset();
    await SecureStore.deleteItemAsync('kestrel_pin');
    biometrics.state.success = true;
  });

  it('starts locked with the sample balance and detects Face ID', async () => {
    const wallet = await mount();
    const w = wallet();
    assert.equal(w.ready, true);
    assert.equal(w.locked, true);
    assert.equal(w.hasPin, false);
    assert.equal(w.balance, STARTING_BALANCE);
    assert.deepEqual(w.biometry, { available: true, label: 'Face ID' });
  });

  it('keeps the PIN in SecureStore and unlocks only with it', async () => {
    const wallet = await mount();
    await wallet().setup('  Alex  ', '2580', true);
    let w = wallet();
    assert.equal(w.name, 'Alex');
    assert.equal(w.locked, false);
    assert.equal(SecureStore.__peek('kestrel_pin'), '2580');
    w.lock();
    assert.equal(wallet().locked, true);
    assert.equal(await wallet().unlockWithPin('0000'), false);
    assert.equal(wallet().locked, true);
    assert.equal(await wallet().unlockWithPin('2580'), true);
    assert.equal(wallet().locked, false);
  });

  it('opens the demo wallet with the demo PIN', async () => {
    const wallet = await mount();
    await wallet().tryDemo();
    const w = wallet();
    assert.equal(w.demo, true);
    assert.equal(w.name, 'Alex Morgan');
    assert.equal(SecureStore.__peek('kestrel_pin'), DEMO_PIN);
  });

  it('records sends, top-ups and savings moves to the cent', async () => {
    const wallet = await mount();
    const before = wallet();
    const tx = before.send({ id: 'k1', name: 'Maya Chen' }, 12.34, 'Lunch');
    assert.equal(tx.title, 'To Maya Chen');
    assert.equal(tx.amount, -12.34);
    let w = wallet();
    assert.equal(w.balance, Math.round((STARTING_BALANCE - 12.34) * 100) / 100);
    assert.equal(w.txs[0], tx);
    w.addMoney(100.1);
    w = wallet();
    assert.equal(w.balance, Math.round((STARTING_BALANCE - 12.34 + 100.1) * 100) / 100);
    w.moveToSavings(50);
    w = wallet();
    assert.equal(w.savings, 1300);
    assert.equal(w.txs[0].title, 'To Savings vault');
  });

  it('confirms with biometrics and falls back when they fail', async () => {
    const wallet = await mount();
    assert.equal(await wallet().unlockWithBiometrics(), true);
    assert.equal(wallet().locked, false);
    biometrics.state.success = false;
    assert.equal(await wallet().confirmWithBiometrics('Send J$5,000'), false);
  });

  it('freezes the card and saves state', async () => {
    const wallet = await mount();
    wallet().updateCard({ frozen: true, limit: 900 });
    assert.deepEqual(wallet().card, { frozen: true, online: true, contactless: true, limit: 900 });
    await flush();
    const saved = JSON.parse(await AsyncStorage.getItem('kestrel:v1'));
    assert.equal(saved.card.frozen, true);
  });

  it('resets to a fresh, locked wallet', async () => {
    const wallet = await mount();
    await wallet().setup('Alex', '1111', false);
    wallet().addMoney(10);
    await wallet().reset();
    const w = wallet();
    assert.equal(w.hasPin, false);
    assert.equal(w.locked, true);
    assert.equal(w.balance, STARTING_BALANCE);
    assert.equal(SecureStore.__peek('kestrel_pin'), null);
  });
});
