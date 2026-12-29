// The phone apps come back here from the PayPal page (kestrel://paypal-return?order=..&ref=..).
// The payment is checked with the web preview's server, then the money is added as usual.
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useBank } from '../lib/bank';
import { isOrderId, usdText } from '../lib/paypal';
import { clearPending, loadPending, pendingFor } from '../lib/paypalCheckout';
import { colors } from '../lib/theme';

export default function PaypalReturn() {
  const { order, ref } = useLocalSearchParams<{ order?: string; ref?: string }>();
  const { addMoney } = useBank();
  const [error, setError] = useState('');
  const [added, setAdded] = useState<number | null>(null);
  const started = useRef(false);
  const add = useRef(addMoney);
  useEffect(() => {
    add.current = addMoney;
  });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const pending = pendingFor(await loadPending(), ref);
      if (!pending || !isOrderId(order)) {
        throw new Error("This PayPal payment doesn't match a top-up on this phone. Nothing was added.");
      }
      // Signed in, the server checks the payment with PayPal; offline, the phone asks the web server.
      await add.current(pending.usd, { orderId: order, ref: pending.ref });
      await clearPending();
      setAdded(pending.usd);
    })().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong.'));
  }, [order, ref]);

  return (
    <View style={styles.page}>
      {error || added !== null ? (
        <>
          <Ionicons
            name={error ? 'alert-circle-outline' : 'checkmark-circle'}
            size={44}
            color={error ? colors.red : colors.green}
          />
          <Text style={styles.text} accessibilityLiveRegion="polite">
            {error || `${usdText(added || 0)} added from PayPal. It was a sandbox test, so no real money moved.`}
          </Text>
          <Pressable onPress={() => router.replace('/')} accessibilityRole="button" style={styles.cta}>
            <Text style={styles.ctaText}>Done</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator accessibilityLabel="Checking your PayPal payment" color={colors.accent} />
          <Text style={styles.text}>Checking your PayPal test payment…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg },
  text: { color: colors.text, fontSize: 15, textAlign: 'center', lineHeight: 21, maxWidth: 360 },
  cta: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 14, paddingHorizontal: 40 },
  ctaText: { color: colors.accentInk, fontWeight: '900', fontSize: 16 },
});
