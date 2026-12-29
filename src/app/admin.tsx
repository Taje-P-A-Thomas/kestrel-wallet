// The operations view: ledger check, recent transfers (flag for review or reverse) and users.
// Admins see everyone; the demo account sees a sandbox of the demo and the sample people only.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { confirmAction } from '../components/AccountPanel';
import { StatusChip, toneFor } from '../components/StatusChip';
import { useAccount } from '../lib/account';
import { endpoints, type AdminOverview, type AdminTransfer } from '../lib/api';
import { listLabel } from '../lib/format';
import { colors, money } from '../lib/theme';

export default function Admin() {
  const router = useRouter();
  const { call, user } = useAccount();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await call(endpoints.admin, { refresh: false }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [call]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (t: AdminTransfer, action: 'flag' | 'unflag' | 'reverse') => {
    if (
      action === 'reverse' &&
      !(await confirmAction(
        'Reverse this transfer?',
        `${money(t.amountCents / 100)} goes back from ${t.to.name} to ${t.from.name}. This can't be undone.`,
        'Reverse',
      ))
    )
      return;
    setBusy(t.id);
    setError('');
    try {
      await call((tk) => endpoints.adminAction(tk, action, t.id));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Admin</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={load} tintColor={colors.accent} />}
      >
        {data?.scope === 'sandbox' || (!data && user?.admin === 'sandbox') ? (
          <Text style={styles.notice}>
            Demo sandbox: you see the demo account and the sample people only, never real users.
          </Text>
        ) : null}
        {error ? (
          <Pressable onPress={load} accessibilityRole="button" style={styles.errorBox}>
            <Text style={styles.error}>{error} Tap to try again.</Text>
          </Pressable>
        ) : null}
        {!data && loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} accessibilityLabel="Loading admin view" />
        ) : null}
        {data ? (
          <>
            <View style={styles.stats}>
              <Stat label="Users" value={String(data.stats.users)} />
              <Stat label="Transfers 24h" value={String(data.stats.transfers24h)} />
              <Stat label="Volume 24h" value={money(data.stats.volume24hCents / 100, { cents: false })} />
              <Stat label="Flagged" value={String(data.stats.flagged)} />
            </View>
            <View style={styles.ledger}>
              <Ionicons
                name={data.stats.ledgerBalanced ? 'checkmark-circle' : 'alert-circle'}
                size={18}
                color={data.stats.ledgerBalanced ? colors.green : colors.red}
              />
              <Text style={styles.ledgerText}>
                {data.stats.ledgerBalanced
                  ? 'Ledger balanced: every entry adds up to zero'
                  : 'Ledger out of balance: check the journal'}
              </Text>
            </View>

            <Text style={styles.section}>Recent transfers</Text>
            {!data.transfers.length ? <Text style={styles.empty}>No transfers yet.</Text> : null}
            {data.transfers.map((t) => (
              <View key={t.id} style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.strong} numberOfLines={1}>
                      {t.from.name} → {t.to.name}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {t.kind === 'reversal' ? 'Reversal · ' : ''}
                      {listLabel(t.at)}
                      {t.note ? ` · ${t.note}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.amount}>{money(t.amountCents / 100)}</Text>
                </View>
                <View style={styles.actions}>
                  <StatusChip
                    label={
                      t.flagged
                        ? `Flagged${t.flagReason ? `: ${t.flagReason}` : ''}`
                        : t.status === 'reversed'
                          ? 'Reversed'
                          : 'Completed'
                    }
                    tone={toneFor(t.status, t.flagged)}
                  />
                  <View style={{ flex: 1 }} />
                  {busy === t.id ? (
                    <ActivityIndicator color={colors.textDim} accessibilityLabel="Updating" />
                  ) : t.kind === 'transfer' ? (
                    <>
                      <Pressable
                        onPress={() => act(t, t.flagged ? 'unflag' : 'flag')}
                        accessibilityRole="button"
                        style={styles.quiet}
                      >
                        <Text style={styles.quietText}>{t.flagged ? 'Clear flag' : 'Flag'}</Text>
                      </Pressable>
                      {t.status === 'completed' ? (
                        <Pressable onPress={() => act(t, 'reverse')} accessibilityRole="button" style={styles.danger}>
                          <Text style={styles.dangerText}>Reverse</Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : null}
                </View>
              </View>
            ))}

            <Text style={styles.section}>Users</Text>
            {data.users.map((u) => (
              <View key={u.handle} style={styles.userRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.strong}>{u.name}</Text>
                  <Text style={styles.muted}>
                    {u.handle}
                    {u.email ? ` · ${u.email}` : ''} · {u.kind === 'person' ? u.role : u.kind}
                  </Text>
                </View>
                <Text style={styles.amount}>{money(u.balanceCents / 100, { cents: false })}</Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '800', fontSize: 17 },
  body: { padding: 20, paddingBottom: 40, maxWidth: 720, width: '100%', alignSelf: 'center' },
  notice: {
    color: colors.amber,
    backgroundColor: 'rgba(251,191,36,0.1)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    fontSize: 13,
  },
  errorBox: { minHeight: 44, justifyContent: 'center', marginBottom: 10 },
  error: { color: colors.red },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  ledger: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  ledgerText: { color: colors.textDim, fontSize: 13, flex: 1 },
  section: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 22, marginBottom: 8 },
  empty: { color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  strong: { color: colors.text, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amount: { color: colors.text, fontWeight: '800', marginLeft: 10, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  quiet: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: { color: colors.textDim, fontWeight: '700' },
  danger: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(248,113,113,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { color: colors.red, fontWeight: '800' },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
