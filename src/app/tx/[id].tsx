import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { contacts } from '../../lib/data';
import { timeLabel } from '../../lib/format';
import { useWallet } from '../../lib/store';
import { categoryMeta, colors, money } from '../../lib/theme';

export default function TxDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { txs } = useWallet();
  const tx = txs.find((t) => t.id === id);
  if (!tx)
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.textDim }}>Payment not found</Text>
      </SafeAreaView>
    );
  const meta = categoryMeta[tx.category] || categoryMeta.shopping;
  const person = tx.counterparty ? contacts.find((c) => c.id === tx.counterparty) : undefined;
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
        <View style={[styles.badge, tx.status === 'pending' && { backgroundColor: 'rgba(251,191,36,0.15)' }]}>
          <Text
            style={{ color: tx.status === 'pending' ? colors.amber : colors.green, fontWeight: '700', fontSize: 12 }}
          >
            {tx.status === 'pending' ? 'Pending' : 'Completed'}
          </Text>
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
  badge: {
    backgroundColor: 'rgba(52,211,153,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 8,
  },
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
