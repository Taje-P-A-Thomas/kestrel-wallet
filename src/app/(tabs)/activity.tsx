import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TxRow } from '../../components/TxRow';
import { useBank } from '../../lib/bank';
import { dayLabel } from '../../lib/format';
import { useHistory } from '../../lib/hooks';
import { useWallet } from '../../lib/store';
import { categoryMeta, colors, money } from '../../lib/theme';
import type { Tx } from '../../lib/data';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'in', label: 'Money in' },
  { id: 'out', label: 'Money out' },
  ...Object.entries(categoryMeta)
    .filter(([k]) => k !== 'income')
    .map(([id, m]) => ({ id, label: m.label })),
];

export default function Activity() {
  const { hideBalance } = useWallet();
  const { txs, mode } = useBank();
  const server = mode === 'server';
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  // Signed in, search and filters run on the server, a page at a time.
  const remote = useHistory(q.trim(), f, server);

  const sections = useMemo(() => {
    const list = server
      ? remote.items
      : txs.filter((t) => {
          if (f === 'in' && t.amount <= 0) return false;
          if (f === 'out' && t.amount >= 0) return false;
          if (!['all', 'in', 'out'].includes(f) && t.category !== f) return false;
          if (q && !(t.title + ' ' + (t.note || '')).toLowerCase().includes(q.toLowerCase())) return false;
          return true;
        });
    const map = new Map<string, Tx[]>();
    for (const t of list) {
      const k = new Date(t.at).toDateString();
      map.set(k, [...(map.get(k) || []), t]);
    }
    return [...map.entries()].map(([k, data]) => ({
      title: dayLabel(data[0].at),
      total: data.reduce((s, t) => s + t.amount, 0),
      data,
      key: k,
    }));
  }, [server, remote.items, txs, q, f]);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={styles.head}>
        <Text style={styles.h1}>Activity</Text>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search payments"
            value={q}
            onChangeText={setQ}
            placeholder="Search payments"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 12 }}
        >
          {FILTERS.map((x) => (
            <Pressable
              key={x.id}
              onPress={() => setF(x.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: f === x.id }}
              style={[styles.chip, f === x.id && styles.chipOn]}
            >
              <Text style={[styles.chipText, f === x.id && { color: colors.accentInk }]}>{x.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingBottom: 30,
          maxWidth: 640,
          width: '100%',
          alignSelf: 'center',
        }}
        stickySectionHeadersEnabled
        renderSectionHeader={({ section }) => (
          <View style={styles.sec}>
            <Text style={styles.secTitle}>{section.title}</Text>
            <Text style={styles.secTotal}>{hideBalance ? '•••' : money(section.total, { sign: true })}</Text>
          </View>
        )}
        renderItem={({ item, index }) => <TxRow index={index} tx={item} hide={hideBalance} />}
        onEndReached={server ? remote.more : undefined}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          server && remote.loading ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} accessibilityLabel="Loading payments" />
          ) : server && remote.error ? undefined : (
            <Text style={styles.empty}>{q || f !== 'all' ? 'No payments match.' : 'No payments yet.'}</Text>
          )
        }
        ListFooterComponent={
          server && remote.error ? (
            <Pressable onPress={remote.reload} accessibilityRole="button" style={styles.retry}>
              <Text style={styles.retryText}>{remote.error} Tap to try again.</Text>
            </Pressable>
          ) : server && remote.loading && remote.items.length ? (
            <ActivityIndicator
              style={{ marginVertical: 16 }}
              color={colors.textDim}
              accessibilityLabel="Loading more"
            />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingTop: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900', marginBottom: 12, fontVariant: ['tabular-nums'] },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    height: '100%',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  chip: {
    paddingHorizontal: 14,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textDim, fontWeight: '700', fontSize: 13 },
  sec: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    paddingHorizontal: 8,
    paddingTop: 14,
    paddingBottom: 6,
  },
  secTitle: {
    color: colors.textMuted,
    fontWeight: '700',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  secTotal: { color: colors.textMuted, fontWeight: '700', fontSize: 12 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
  retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 12 },
  retryText: { color: colors.amber, textAlign: 'center' },
});
