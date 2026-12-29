// A test card payment, checked by the server against the card's switches, limit and balance.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../lib/account';
import { endpoints } from '../lib/api';
import { colors, money } from '../lib/theme';

export function CardTest({ spent, limit }: { spent?: number; limit: number }) {
  const { call } = useAccount();
  const [busy, setBusy] = useState<'' | 'online' | 'contactless'>('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const pay = async (channel: 'online' | 'contactless') => {
    setBusy(channel);
    setResult(null);
    try {
      const r = await call((t) => endpoints.testPayment(t, channel));
      setResult({ ok: r.approved, text: r.reason });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setBusy('');
    }
  };

  const pct = spent === undefined ? 0 : Math.min(1, spent / limit);
  return (
    <View style={styles.panel}>
      {spent !== undefined ? (
        <>
          <Text style={styles.hint}>
            Spent this month {money(spent)} of {money(limit, { cents: false })}
          </Text>
          <View style={styles.bar}>
            <View
              style={[
                styles.fill,
                { width: `${pct * 100}%`, backgroundColor: pct > 0.8 ? colors.amber : colors.green },
              ]}
            />
          </View>
        </>
      ) : null}
      <Text style={[styles.title, { marginTop: 14 }]}>Try a $12.99 test payment</Text>
      <Text style={styles.hint}>The server approves or declines it by your card settings. Demo money only.</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        {(['online', 'contactless'] as const).map((c) => (
          <Pressable
            key={c}
            onPress={() => pay(c)}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityLabel={`Test ${c} payment`}
            style={styles.btn}
          >
            {busy === c ? (
              <ActivityIndicator color={colors.textDim} accessibilityLabel="Paying" />
            ) : (
              <Text style={styles.btnText}>{c === 'online' ? 'Online' : 'Contactless'}</Text>
            )}
          </Pressable>
        ))}
      </View>
      {result ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.result, { color: result.ok ? colors.green : colors.amber }]}
        >
          {result.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  bar: { height: 7, borderRadius: 4, backgroundColor: colors.surface2, marginTop: 8, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4 },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: colors.text, fontWeight: '700' },
  result: { marginTop: 10, fontWeight: '600' },
});
