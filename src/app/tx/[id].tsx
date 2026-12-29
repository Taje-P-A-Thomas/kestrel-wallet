import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { StatusChip, toneFor } from '../../components/StatusChip';
import { personOf } from '../../components/TxRow';
import { useAccount } from '../../lib/account';
import { endpoints } from '../../lib/api';
import { txFrom, useBank } from '../../lib/bank';
import type { Tx } from '../../lib/data';
import { timeLabel } from '../../lib/format';
import { categoryMeta, colors, money } from '../../lib/theme';

export default function TxDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { txs, mode } = useBank();
  const { call } = useAccount();
  const cached = txs.find((t) => t.id === id);
  const [fetched, setFetched] = useState<Tx | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'missing'>('idle');
  // Older lines (from search or later pages) are fetched from the server.
  useEffect(() => {
    if (cached || mode !== 'server' || !id) return;
    setState('loading');
    call((t) => endpoints.receipt(t, id), { refresh: false })
      .then((r) => {
        setFetched(txFrom(r.item));
        setState('idle');
      })
      .catch(() => setState('missing'));
  }, [cached, mode, id, call]);
  const tx = cached || fetched;
  if (!tx)
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        {state === 'loading' ? (
          <ActivityIndicator color={colors.accent} accessibilityLabel="Loading receipt" />
        ) : (
          <Text style={{ color: colors.textDim }}>Payment not found</Text>
        )}
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  const meta = categoryMeta[tx.category] || categoryMeta.shopping;
  const person = personOf(tx);
  const date = new Date(tx.at).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable
          style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Pressable
          style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          accessibilityRole="button"
          onPress={() => Share.share({ message: `${tx.title}: ${money(tx.amount)} on ${date} (Kestrel demo receipt)` })}
          hitSlop={12}
          accessibilityLabel="Share receipt"
        >
          <Ionicons name="share-outline" size={24} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.body}>
        {person ? (
          <Avatar name={person.name} gradient={person.gradient} size={72} />
        ) : (
          <View style={[styles.icon, { backgroundColor: meta.color + '22' }]}>
            <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={34} color={meta.color} />
          </View>
        )}
        <Text style={styles.title}>{tx.title}</Text>
        <Text style={[styles.amount, tx.amount > 0 && { color: colors.accent }]}>
          {money(tx.amount, { sign: tx.amount > 0 })}
        </Text>
        <View style={{ marginTop: 8 }}>
          <StatusChip
            label={
              tx.flagged
                ? 'Under review'
                : tx.status === 'pending'
                  ? 'Pending'
                  : tx.status === 'reversed'
                    ? 'Reversed'
                    : 'Completed'
            }
            tone={toneFor(tx.status || 'completed', tx.flagged)}
          />
        </View>
        <View style={styles.card}>
          <Row k="Date" v={date} />
          <Row k="Time" v={timeLabel(tx.at)} />
          <Row k="Category" v={meta.label} />
          {tx.note ? <Row k="Note" v={tx.note} /> : null}
          <Row k="Reference" v={tx.id.toUpperCase()} />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 }}>
      <Text style={{ color: colors.textMuted }}>{k}</Text>
      <Text style={{ color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 16 }}>
        {v}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 },
  body: { alignItems: 'center', padding: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  icon: { width: 72, height: 72, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 14,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  amount: { color: colors.text, fontSize: 40, fontWeight: '900', marginTop: 6, fontVariant: ['tabular-nums'] },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginTop: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
