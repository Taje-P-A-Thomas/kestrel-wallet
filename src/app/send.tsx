import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { AmountPad, PinDots, PinPad } from '../components/PinPad';
import { PeopleSearch } from '../components/PeopleSearch';
import { useAccount } from '../lib/account';
import { endpoints, newIdempotencyKey } from '../lib/api';
import { useBank, type Person } from '../lib/bank';
import { DEMO_PIN, useWallet } from '../lib/store';
import { colors, money } from '../lib/theme';

type Step = 'who' | 'amount' | 'review' | 'pin' | 'done';

export default function Send() {
  const router = useRouter();
  const { biometricsOn, biometry, confirmWithBiometrics, unlockWithPin, demo } = useWallet();
  const bank = useBank();
  const account = useAccount();
  const { balance, card, people, mode } = bank;
  // Paying a request: /send?request=r12 opens straight on the review step.
  const { request: requestId } = useLocalSearchParams<{ request?: string }>();
  const request = requestId ? bank.requests.find((r) => r.id === requestId && r.status === 'pending') : undefined;
  const [step, setStep] = useState<Step>(request ? 'review' : 'who');
  const [to, setTo] = useState<Person | null>(
    request
      ? people.find((p) => p.handle === request.person.handle) || {
          id: request.person.handle,
          name: request.person.name,
          handle: request.person.handle,
          gradient: 0,
        }
      : null,
  );
  const [amount, setAmount] = useState(request ? String(request.amountCents / 100) : '0');
  const [note, setNote] = useState(request?.note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // One key per payment: a double tap or a retry after a timeout can't send it twice.
  const payKey = useRef(newIdempotencyKey());
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const scale = useRef(new Animated.Value(0)).current;
  const value = parseFloat(amount) || 0;
  const tooMuch = value > balance;

  const approve = async () => {
    if (biometricsOn && biometry.available) {
      const ok = await confirmWithBiometrics(`Send ${money(value)} to ${to!.name}`);
      if (ok) return finish();
    }
    setStep('pin');
  };

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (request) await account.call((t) => endpoints.payRequest(t, request.id));
      else await bank.send(to!, value, note, payKey.current);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStep('done');
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The payment did not go through.');
      setStep('review');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (step !== 'pin' || pin.length !== 4) return;
    unlockWithPin(pin).then((ok) => {
      if (ok) finish();
      else {
        setPinError(true);
        setTimeout(() => {
          setPinError(false);
          setPin('');
        }, 600);
      }
    });
  }, [pin]);

  const back = () => {
    if (request && (step === 'review' || step === 'who')) router.back();
    else if (step === 'amount') setStep('who');
    else if (step === 'review') setStep('amount');
    else if (step === 'pin') setStep('review');
    else router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {step !== 'done' && (
        <View style={styles.head}>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={back}
            hitSlop={12}
            accessibilityLabel="Back"
          >
            <Ionicons name={step === 'who' ? 'close' : 'chevron-back'} size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headTitle}>
            {step === 'who' ? 'Send to' : step === 'amount' ? 'Amount' : step === 'review' ? 'Review' : 'Approve'}
          </Text>
          <View style={{ width: 26 }} />
        </View>
      )}

      {step === 'who' && (
        <View style={styles.body}>
          {mode === 'server' ? (
            <PeopleSearch
              onFound={(p) => {
                setTo(p);
                setStep('amount');
              }}
            />
          ) : null}
          <Text style={styles.label}>{mode === 'server' ? 'People' : 'Recent'}</Text>
          {!people.length ? <Text style={styles.small}>No contacts yet. Find someone by @handle or email.</Text> : null}
          {people.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setTo(c);
                setStep('amount');
              }}
              accessibilityRole="button"
              accessibilityLabel={`Send to ${c.name}`}
              style={({ pressed }) => [styles.contact, pressed && { backgroundColor: colors.surface2 }]}
            >
              <Avatar name={c.name} gradient={c.gradient} size={46} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.cName}>{c.name}</Text>
                <Text style={styles.cHandle}>{c.handle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      )}

      {step === 'amount' && to && (
        <View style={[styles.body, { justifyContent: 'space-between', flex: 1 }]}>
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <Avatar name={to.name} gradient={to.gradient} size={56} />
            <Text style={styles.toName}>{to.name}</Text>
            <Text style={[styles.amount, tooMuch && { color: colors.red }]} numberOfLines={1} adjustsFontSizeToFit>
              ${amount}
            </Text>
            <Text style={[styles.avail, tooMuch && { color: colors.red }]}>
              {tooMuch ? 'More than your balance' : `Available ${money(balance)}`}
            </Text>
            <View style={styles.quick}>
              {[10, 25, 50, 100].map((q) => (
                <Pressable
                  key={q}
                  onPress={() => setAmount(String(q))}
                  accessibilityRole="button"
                  accessibilityLabel={`$${q}`}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickText}>${q}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View>
            <AmountPad value={amount} onChange={setAmount} />
            <Pressable
              disabled={!value || tooMuch}
              onPress={() => {
                payKey.current = newIdempotencyKey();
                setError('');
                setStep('review');
              }}
              accessibilityRole="button"
              style={[styles.cta, (!value || tooMuch) && { opacity: 0.35 }]}
            >
              <Text style={styles.ctaText}>Continue</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === 'review' && to && (
        <View style={[styles.body, { flex: 1, justifyContent: 'space-between' }]}>
          <View>
            <View style={styles.reviewCard}>
              <Text style={styles.small}>
                {request ? `Paying ${to.name.split(' ')[0]}'s request` : "You're sending"}
              </Text>
              <Text style={styles.reviewAmt}>{money(value)}</Text>
              <View style={styles.sep} />
              <Line label="To" value={`${to.name} (${to.handle})`} />
              <Line label="From" value="Main account · USD" />
              <Line label="Arrives" value="Instantly" />
              <Line label="Fee" value="Free" />
              <TextInput
                accessibilityLabel="Add a note (optional)"
                value={note}
                editable={!request}
                onChangeText={setNote}
                placeholder="Add a note (optional)"
                placeholderTextColor={colors.textMuted}
                style={styles.note}
                maxLength={60}
              />
            </View>
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {tooMuch ? <Text style={styles.error}>That&apos;s more than your balance of {money(balance)}.</Text> : null}
            {card.frozen && (
              <Text style={[styles.small, { marginTop: 10, textAlign: 'center' }]}>
                Your card is frozen, but transfers from your balance still work.
              </Text>
            )}
          </View>
          <Pressable
            onPress={approve}
            disabled={busy || tooMuch}
            accessibilityRole="button"
            style={[styles.cta, (busy || tooMuch) && { opacity: 0.5 }]}
          >
            {busy ? <ActivityIndicator color={colors.accentInk} accessibilityLabel="Sending" /> : null}
            <Ionicons
              name={
                biometricsOn && biometry.available
                  ? biometry.label.includes('Face')
                    ? 'scan'
                    : 'finger-print'
                  : 'keypad'
              }
              size={20}
              color={colors.accentInk}
            />
            <Text style={styles.ctaText}>Send {money(value)}</Text>
          </Pressable>
        </View>
      )}

      {step === 'pin' && (
        <View style={[styles.body, { flex: 1, justifyContent: 'space-around' }]}>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.toName}>Enter your PIN to approve</Text>
            {demo ? <Text style={{ color: colors.textMuted, marginTop: 6 }}>Demo PIN: {DEMO_PIN}</Text> : null}
            <PinDots value={pin} error={pinError} />
          </View>
          <PinPad value={pin} onChange={setPin} />
        </View>
      )}

      {step === 'done' && to && (
        <View style={styles.done}>
          <Animated.View style={[styles.check, { transform: [{ scale }] }]}>
            <Ionicons name="checkmark" size={64} color={colors.accentInk} />
          </Animated.View>
          <Text style={styles.doneTitle}>Sent!</Text>
          <Text style={styles.doneSub}>
            {money(value)} is on its way to {to.name.split(' ')[0]}
            {note ? `\n“${note}”` : ''}
          </Text>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            style={[styles.cta, { alignSelf: 'stretch', marginTop: 40 }]}
          >
            <Text style={styles.ctaText}>Done</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
      <Text style={styles.small}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 }}>
        {value}
      </Text>
    </View>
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
  headTitle: { color: colors.text, fontWeight: '800', fontSize: 17, fontVariant: ['tabular-nums'] },
  body: { paddingHorizontal: 20, paddingBottom: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginVertical: 10,
  },
  contact: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10, minHeight: 56 },
  cName: { color: colors.text, fontWeight: '700', fontSize: 16 },
  cHandle: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  toName: { color: colors.textDim, fontWeight: '600', marginTop: 8 },
  amount: {
    color: colors.text,
    fontSize: 56,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  avail: { color: colors.textMuted, fontSize: 13 },
  quick: { flexDirection: 'row', gap: 8, marginTop: 16 },
  quickChip: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickText: { color: colors.text, fontWeight: '700' },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 11,
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  ctaText: { color: colors.accentInk, fontWeight: '900', fontSize: 17, fontVariant: ['tabular-nums'] },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
  },
  small: { color: colors.textMuted, fontSize: 13 },
  error: { color: colors.red, marginTop: 12, textAlign: 'center', lineHeight: 19 },
  reviewAmt: { color: colors.text, fontSize: 40, fontWeight: '900', marginTop: 4, fontVariant: ['tabular-nums'] },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 10 },
  note: {
    backgroundColor: colors.surface2,
    color: colors.text,
    borderRadius: 7,
    padding: 12,
    marginTop: 16,
    fontSize: 15,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  done: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  check: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: { color: colors.text, fontSize: 32, fontWeight: '900', marginTop: 24, fontVariant: ['tabular-nums'] },
  doneSub: { color: colors.textDim, fontSize: 16, marginTop: 8, textAlign: 'center', lineHeight: 23 },
});
