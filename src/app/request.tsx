// Request money from another Kestrel user. They see it on their home screen and pay or decline.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { PeopleSearch } from '../components/PeopleSearch';
import { AmountPad } from '../components/PinPad';
import { StatusChip } from '../components/StatusChip';
import { useAccount } from '../lib/account';
import { endpoints, toCentsInt, type ApiRequest } from '../lib/api';
import { useBank, type Person } from '../lib/bank';
import { colors, money } from '../lib/theme';

export default function RequestMoney() {
  const router = useRouter();
  const { mode, people } = useBank();
  const { call } = useAccount();
  const [from, setFrom] = useState<Person | null>(null);
  const [amount, setAmount] = useState('0');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<ApiRequest | null>(null);
  const value = parseFloat(amount) || 0;
  const valid = value > 0 && value <= 5000;

  const submit = async () => {
    if (!from || !valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await call((t) =>
        endpoints.requestMoney(t, {
          from: from.handle,
          amountCents: toCentsInt(value),
          note: note.trim() || undefined,
        }),
      );
      setDone(r.items.find((x) => x.id === r.id) || null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.head}>
      <Pressable
        onPress={() => (from && !done ? setFrom(null) : router.back())}
        style={styles.iconBtn}
        accessibilityRole="button"
        accessibilityLabel={from && !done ? 'Back' : 'Close'}
      >
        <Ionicons name={from && !done ? 'chevron-back' : 'close'} size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.title}>Request money</Text>
      <View style={{ width: 44 }} />
    </View>
  );

  if (mode !== 'server') {
    return (
      <SafeAreaView style={styles.page}>
        {header}
        <View style={[styles.body, { alignItems: 'center', marginTop: 40 }]}>
          <Ionicons name="people-outline" size={44} color={colors.textDim} />
          <Text style={styles.big}>Requests need a Kestrel account</Text>
          <Text style={styles.sub}>
            This wallet is saved on this phone only. Sign in or try the demo account to ask people for money.
          </Text>
          <Pressable onPress={() => router.replace('/account')} accessibilityRole="button" style={styles.cta}>
            <Text style={styles.ctaText}>Sign in or create an account</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (done) {
    const paid = done.status === 'paid';
    return (
      <SafeAreaView style={styles.page}>
        {header}
        <View style={[styles.body, { alignItems: 'center', marginTop: 40 }]}>
          <Ionicons
            name={paid ? 'checkmark-circle' : 'time-outline'}
            size={64}
            color={paid ? colors.green : colors.amber}
          />
          <Text style={styles.big}>{paid ? `${done.person.name.split(' ')[0]} paid you` : 'Request sent'}</Text>
          <Text style={styles.sub}>
            {money(done.amountCents / 100)} {paid ? 'is in your balance.' : `asked of ${done.person.name}.`}
          </Text>
          <View style={{ marginTop: 12 }}>
            <StatusChip label={paid ? 'Paid' : 'Waiting'} tone={paid ? 'success' : 'pending'} />
          </View>
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.cta}>
            <Text style={styles.ctaText}>Done</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      {header}
      {!from ? (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <PeopleSearch onFound={setFrom} />
          <Text style={styles.label}>Ask someone</Text>
          {people.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => setFrom(p)}
              accessibilityRole="button"
              accessibilityLabel={`Request from ${p.name}`}
              style={({ pressed }) => [styles.person, pressed && { backgroundColor: colors.surface2 }]}
            >
              <Avatar name={p.name} gradient={p.gradient} size={44} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.name}>{p.name}</Text>
                <Text style={styles.handle}>{p.handle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={[styles.body, { flexGrow: 1, justifyContent: 'space-between' }]}>
          <View style={{ alignItems: 'center' }}>
            <Avatar name={from.name} gradient={from.gradient} size={56} />
            <Text style={styles.handle}>Ask {from.name}</Text>
            <Text style={styles.amount}>${amount}</Text>
            <TextInput
              accessibilityLabel="What it's for (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="What it's for (optional)"
              placeholderTextColor={colors.textMuted}
              maxLength={60}
              style={styles.note}
            />
          </View>
          <View>
            <AmountPad value={amount} onChange={setAmount} />
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            <Pressable
              onPress={submit}
              disabled={!valid || busy}
              accessibilityRole="button"
              style={[styles.cta, { alignSelf: 'stretch' }, (!valid || busy) && { opacity: 0.4 }]}
            >
              {busy ? (
                <ActivityIndicator color={colors.accentInk} accessibilityLabel="Sending request" />
              ) : (
                <Text style={styles.ctaText}>{valid ? `Request ${money(value)}` : 'Enter an amount up to $5,000'}</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '800', fontSize: 17 },
  body: { padding: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 18,
    marginBottom: 6,
  },
  person: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10, minHeight: 56 },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
  handle: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  amount: { color: colors.text, fontSize: 52, fontWeight: '900', marginTop: 6, fontVariant: ['tabular-nums'] },
  note: {
    backgroundColor: colors.surface2,
    color: colors.text,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 46,
    marginTop: 10,
    alignSelf: 'stretch',
    fontSize: 15,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  big: { color: colors.text, fontSize: 22, fontWeight: '900', marginTop: 16, textAlign: 'center' },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 8, textAlign: 'center', lineHeight: 21 },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 11,
    minHeight: 52,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    alignSelf: 'stretch',
  },
  ctaText: { color: colors.accentInk, fontWeight: '900', fontSize: 16 },
  error: { color: colors.red, textAlign: 'center', marginTop: 10 },
});
