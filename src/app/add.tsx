import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PayPalButtons from '../components/PayPalButtons';
import { AmountPad } from '../components/PinPad';
import { useBank } from '../lib/bank';
import { checkoutPageUrl, newPaymentRef, RETURN_PATH, TEST_NOTE, toCents, usdText } from '../lib/paypal';
import { savePending, usePaypalAvailable } from '../lib/paypalCheckout';
import { colors } from '../lib/theme';

type Source = 'card' | 'paypal';

export default function AddMoney() {
  const router = useRouter();
  // Signed in, the server adds the money (PayPal only after it has checked the payment with PayPal).
  const { addMoney, mode } = useBank();
  const [amount, setAmount] = useState('100');
  const [source, setSource] = useState<Source>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [paymentRef, setPaymentRef] = useState(() => newPaymentRef());
  const paypalOn = usePaypalAvailable();
  const value = parseFloat(amount) || 0;
  const usd = toCents(value);
  const valid = !!value && value <= 10000;
  const paypal = paypalOn && source === 'paypal';
  // On the web PayPal's own buttons sit in the page, in place of the Add button.
  const paypalInPage = paypal && Platform.OS === 'web' && valid && !busy;

  // Web: PayPal's buttons have captured the payment; the server checks it, then the money is added.
  const paidWithPaypal = async (orderId: string, paidUsd: number, ref: string) => {
    setBusy(true);
    setError('');
    try {
      if (paidUsd !== usd) throw new Error('The amount changed while PayPal was open. Nothing was added.');
      await addMoney(paidUsd, { orderId, ref });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setPaymentRef(newPaymentRef());
      setBusy(false);
    }
  };
  // Phone: PayPal runs on the web preview's page in the browser, which sends the buyer back here.
  const openPaypal = async () => {
    setError('');
    const ref = newPaymentRef();
    await savePending({ ref, usd });
    await Linking.openURL(checkoutPageUrl(usd, ref, Linking.createURL(RETURN_PATH)));
  };

  const sources: { id: Source; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'card', label: 'Debit card ••42 · demo', icon: 'card' },
    ...(paypalOn ? [{ id: 'paypal' as const, label: 'PayPal · test sandbox', icon: 'logo-paypal' as const }] : []),
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Add money</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.amount}>${amount}</Text>
          <View style={styles.sources}>
            {sources.map((s) => {
              const on = s.id === source || sources.length === 1;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => setSource(s.id)}
                  disabled={sources.length === 1}
                  accessibilityRole={sources.length > 1 ? 'radio' : undefined}
                  accessibilityState={sources.length > 1 ? { selected: on } : undefined}
                  accessibilityLabel={s.id === 'paypal' ? 'Pay with PayPal (test sandbox)' : s.label}
                  style={[styles.source, sources.length > 1 && on && styles.sourceOn]}
                >
                  <Ionicons name={s.icon} size={18} color={colors.accent} />
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{s.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View>
          <AmountPad value={amount} onChange={setAmount} />
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          {paypalInPage ? (
            <View style={styles.paypalBox}>
              <PayPalButtons
                key={paymentRef}
                usd={usd}
                description={`Kestrel top up (test) · ${usdText(usd)}`}
                paymentRef={paymentRef}
                onPaid={paidWithPaypal}
                onCancel={() => setError('PayPal was closed before paying. Nothing was added.')}
                onError={() => setError("PayPal couldn't finish the payment. Nothing was added. Try again.")}
              />
            </View>
          ) : (
            <Pressable
              disabled={!valid || busy}
              onPress={() => {
                if (paypal) {
                  openPaypal().catch(() => setError("PayPal didn't open. Try again, or use the demo debit card."));
                  return;
                }
                setBusy(true);
                setError('');
                addMoney(value)
                  .then(() => router.back())
                  .catch((e: Error) => {
                    setError(e.message);
                    setBusy(false);
                  });
              }}
              accessibilityRole="button"
              style={[styles.cta, (!valid || busy) && { opacity: 0.35 }]}
            >
              <Text style={styles.ctaText}>
                {busy
                  ? paypal
                    ? 'Checking PayPal…'
                    : 'Adding…'
                  : paypal
                    ? `Add ${usdText(usd)} with PayPal (test)`
                    : `Add $${amount}`}
              </Text>
            </Pressable>
          )}
          <Text style={styles.note}>
            {paypal
              ? `${TEST_NOTE} ${
                  Platform.OS === 'web'
                    ? 'Log in with a PayPal sandbox buyer account.'
                    : 'PayPal opens in your browser, then brings you back here.'
                }`
              : mode === 'server'
                ? 'Demo only: no card is charged. The money is added on the server.'
                : 'Demo only: no card is charged.'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  title: { color: colors.text, fontWeight: '800', fontSize: 17, fontVariant: ['tabular-nums'] },
  body: {
    flexGrow: 1,
    justifyContent: 'space-between',
    padding: 20,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  amount: { color: colors.text, fontSize: 56, fontWeight: '900', marginTop: 30, fontVariant: ['tabular-nums'] },
  sources: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  sourceOn: { borderColor: colors.accent },
  cta: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 17, alignItems: 'center', marginTop: 12 },
  ctaText: { color: colors.accentInk, fontWeight: '900', fontSize: 17, fontVariant: ['tabular-nums'] },
  paypalBox: { backgroundColor: '#FFFFFF', borderRadius: 11, padding: 12, marginTop: 12 },
  error: { color: colors.red, textAlign: 'center', marginTop: 10, lineHeight: 19 },
  note: { color: colors.textMuted, textAlign: 'center', fontSize: 12, marginTop: 10 },
});
