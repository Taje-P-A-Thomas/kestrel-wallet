import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Area } from '../../components/Charts';
import { RequestsPanel } from '../../components/Requests';
import { SyncNote } from '../../components/SyncNote';
import { TxRow } from '../../components/TxRow';
import { useBank } from '../../lib/bank';
import { useInsights } from '../../lib/hooks';
import { useWallet } from '../../lib/store';
import { colors, money } from '../../lib/theme';
import { useCountUp } from '../../components/Motion';

/** Tells the user why a quick action didn't go through. */
function say(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert('Kestrel', message);
}

export default function Home() {
  const router = useRouter();
  const { hideBalance, setHideBalance, lock } = useWallet();
  const bank = useBank();
  const { name, balance, savings, txs, requests, mode } = bank;
  const insights = useInsights(0);
  const [w, setW] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const daily = insights.daily.map((c) => c / 100);
  const spentWeek = insights.weekCents / 100;
  const inMonth = insights.inMonthCents / 100;
  const outMonth = insights.outMonthCents / 100;

  const saveFifty = () => bank.moveToSavings(50).catch((e: Error) => say(e.message));
  const onRefresh = async () => {
    setRefreshing(true);
    await bank.refresh();
    setRefreshing(false);
  };

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const show = (n: number) => (hideBalance ? '$ ••••' : money(n));
  const shownBalance = useCountUp(balance);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.wrap}
        refreshControl={
          mode === 'server' ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
          ) : undefined
        }
      >
        <View style={styles.top}>
          <View>
            <Text style={styles.greet}>{greet}</Text>
            <Text style={styles.name}>{name.split(' ')[0] || 'there'}</Text>
          </View>
          <Pressable onPress={lock} style={styles.iconBtn} accessibilityLabel="Lock app">
            <Ionicons name="lock-closed-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
        <SyncNote />

        <LinearGradient
          colors={['#1B2A12', '#0F1622']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={styles.cardLabel}>Main account · USD · demo money</Text>
            <Pressable
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => setHideBalance(!hideBalance)}
              hitSlop={10}
              accessibilityLabel={hideBalance ? 'Show balance' : 'Hide balance'}
            >
              <Ionicons name={hideBalance ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textDim} />
            </Pressable>
          </View>
          <Text style={styles.balance}>{show(Math.round(shownBalance * 100) / 100)}</Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
            <Text style={styles.flow}>
              <Text style={{ color: colors.accent }}>↓ {hideBalance ? '•••' : money(inMonth, { cents: false })}</Text>{' '}
              in this month
            </Text>
            <Text style={styles.flow}>
              <Text style={{ color: colors.text }}>↑ {hideBalance ? '•••' : money(outMonth, { cents: false })}</Text>{' '}
              out
            </Text>
          </View>
          <View style={styles.actions}>
            <Action icon="arrow-up" label="Send" onPress={() => router.push('/send')} primary />
            <Action icon="arrow-down" label="Request" onPress={() => router.push('/request')} />
            <Action icon="add" label="Add money" onPress={() => router.push('/add')} />
            <Action icon="lock-closed" label="Save $50" onPress={saveFifty} />
          </View>
        </LinearGradient>

        <View style={styles.vault}>
          <View style={styles.vaultIcon}>
            <Ionicons name="trending-up" size={20} color={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.vaultTitle}>Savings vault · 4.1% APY</Text>
            <Text style={styles.vaultSub}>
              Goal: Japan trip · {Math.min(100, Math.round((savings / 3000) * 100))}% there
            </Text>
            <View style={styles.goalBar}>
              <View style={[styles.goalFill, { width: `${Math.min(100, (savings / 3000) * 100)}%` }]} />
            </View>
          </View>
          <Text style={styles.vaultAmt}>{show(savings)}</Text>
        </View>

        <RequestsPanel requests={requests} hide={hideBalance} />

        <View style={styles.panel} onLayout={(e) => setW(e.nativeEvent.layout.width - 32)}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={styles.panelTitle}>Spent this week</Text>
            <Text style={styles.panelValue}>{hideBalance ? '•••' : money(spentWeek)}</Text>
          </View>
          <Text style={styles.panelSub}>Last 14 days</Text>
          <View style={{ marginTop: 10 }}>
            <Area values={daily} width={w} height={80} />
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 22,
            marginBottom: 6,
          }}
        >
          <Text style={styles.section}>Recent activity</Text>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => router.push('/activity')}
            accessibilityRole="button"
            accessibilityLabel="See all activity"
          >
            <Text style={{ color: colors.accent, fontWeight: '700' }}>See all</Text>
          </Pressable>
        </View>
        {!bank.loaded ? (
          <Text style={styles.empty}>Loading your activity…</Text>
        ) : txs.length ? (
          txs.slice(0, 6).map((t, i) => <TxRow index={i} key={t.id} tx={t} hide={hideBalance} />)
        ) : (
          <Text style={styles.empty}>No payments yet. Add money or ask a friend to pay you.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Action({
  icon,
  label,
  onPress,
  primary,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [{ alignItems: 'center', flex: 1, minHeight: 44 }, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.actionIcon, primary && { backgroundColor: colors.accent }]}>
        <Ionicons name={icon} size={22} color={primary ? colors.accentInk : colors.text} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 32, maxWidth: 640, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  greet: { color: colors.textDim, fontSize: 14 },
  name: { color: colors.text, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  balanceCard: { borderRadius: 17, padding: 20, borderWidth: 1, borderColor: '#2C3D1C' },
  cardLabel: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  balance: {
    color: colors.text,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  flow: { color: colors.textDim, fontSize: 12 },
  actions: { flexDirection: 'row', marginTop: 20 },
  actionIcon: {
    width: 52,
    height: 52,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { color: colors.textDim, fontSize: 12, marginTop: 6, fontWeight: '600' },
  vault: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  vaultIcon: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: 'rgba(198,244,50,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vaultTitle: { color: colors.text, fontWeight: '700' },
  vaultSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  vaultAmt: { color: colors.text, fontWeight: '800', marginLeft: 8 },
  goalBar: { height: 5, borderRadius: 3, backgroundColor: colors.surface2, marginTop: 8, overflow: 'hidden' },
  goalFill: { height: 5, backgroundColor: colors.accent, borderRadius: 3 },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  panelTitle: { color: colors.text, fontWeight: '700' },
  panelValue: { color: colors.text, fontWeight: '900', fontSize: 18, fontVariant: ['tabular-nums'] },
  panelSub: { color: colors.textMuted, fontSize: 12 },
  section: { color: colors.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  empty: { color: colors.textMuted, textAlign: 'center', marginVertical: 20 },
});
