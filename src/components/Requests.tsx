// Money requests on the home screen: ones waiting for you (pay or decline) and your own (cancel).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../lib/account';
import { endpoints, type ApiRequest } from '../lib/api';
import { gradientFor } from '../lib/bank';
import { listLabel } from '../lib/format';
import { colors, money } from '../lib/theme';
import { Avatar } from './Avatar';
import { StatusChip, toneFor } from './StatusChip';

const LABEL: Record<ApiRequest['status'], string> = {
  pending: 'Waiting',
  paid: 'Paid',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

export function RequestsPanel({ requests, hide }: { requests: ApiRequest[]; hide?: boolean }) {
  const router = useRouter();
  const { call } = useAccount();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const shown = requests.slice(0, 5);
  if (!shown.length) return null;

  const close = async (r: ApiRequest, action: 'decline' | 'cancel') => {
    setBusy(r.id);
    setError('');
    try {
      await call((t) => endpoints.closeRequest(t, r.id, action));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Requests</Text>
      {shown.map((r) => {
        const waitingOnMe = r.direction === 'incoming' && r.status === 'pending';
        return (
          <View key={r.id} style={styles.row}>
            <Avatar name={r.person.name} gradient={gradientFor(r.person.handle)} size={40} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.name} numberOfLines={1}>
                {r.direction === 'incoming' ? `${r.person.name} asks` : `You asked ${r.person.name}`}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {hide ? '•••' : money(r.amountCents / 100)}
                {r.note ? ` · ${r.note}` : ''} · {listLabel(r.at)}
              </Text>
            </View>
            {busy === r.id ? (
              <ActivityIndicator color={colors.textDim} accessibilityLabel="Updating request" />
            ) : waitingOnMe ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={() => close(r, 'decline')}
                  accessibilityRole="button"
                  accessibilityLabel={`Decline ${r.person.name}'s request`}
                  style={styles.quiet}
                >
                  <Text style={styles.quietText}>Decline</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push({ pathname: '/send', params: { request: r.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`Pay ${r.person.name}`}
                  style={styles.pay}
                >
                  <Text style={styles.payText}>Pay</Text>
                </Pressable>
              </View>
            ) : r.direction === 'outgoing' && r.status === 'pending' ? (
              <Pressable
                onPress={() => close(r, 'cancel')}
                accessibilityRole="button"
                accessibilityLabel={`Cancel your request to ${r.person.name}`}
                style={styles.quiet}
              >
                <Text style={styles.quietText}>Cancel</Text>
              </Pressable>
            ) : (
              <StatusChip label={LABEL[r.status]} tone={toneFor(r.status)} />
            )}
          </View>
        );
      })}
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
  title: { color: colors.text, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  name: { color: colors.text, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  pay: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payText: { color: colors.accentInk, fontWeight: '900' },
  quiet: {
    borderRadius: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  quietText: { color: colors.textDim, fontWeight: '700' },
  error: { color: colors.red, marginTop: 6 },
});
