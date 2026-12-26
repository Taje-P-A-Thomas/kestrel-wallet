import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { AmountPad, PinDots, PinPad } from '../components/PinPad';
import { contacts, type Contact } from '../lib/data';
import { DEMO_PIN, useWallet } from '../lib/store';
import { colors, money } from '../lib/theme';

type Step = 'who' | 'amount' | 'review' | 'pin' | 'done';

export default function Send() {
  const router = useRouter();
  const { balance, send, biometricsOn, biometry, confirmWithBiometrics, unlockWithPin, card, demo } = useWallet();
  const [step, setStep] = useState<Step>('who');
  const [to, setTo] = useState<Contact | null>(null);
  const [amount, setAmount] = useState('0');
  const [note, setNote] = useState('');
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

  const finish = () => {
    send(to!, value, note);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStep('done');
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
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
    if (step === 'amount') setStep('who');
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
          <Text style={styles.label}>Recent</Text>
          {contacts.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setTo(c);
                setStep('amount');
              }}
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
                <Pressable key={q} onPress={() => setAmount(String(q))} style={styles.quickChip}>
                  <Text style={styles.quickText}>${q}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View>
            <AmountPad value={amount} onChange={setAmount} />
            <Pressable
              disabled={!value || tooMuch}
              onPress={() => setStep('review')}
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
              <Text style={styles.small}>You're sending</Text>
              <Text style={styles.reviewAmt}>{money(value)}</Text>
              <View style={styles.sep} />
              <Line label="To" value={`${to.name} (${to.handle})`} />
              <Line label="From" value="Main account · USD" />
              <Line label="Arrives" value="Instantly" />
              <Line label="Fee" value="Free" />
              <TextInput
                accessibilityLabel="Add a note (optional)"
                value={note}
                onChangeText={setNote}
                placeholder="Add a note (optional)"
                placeholderTextColor={colors.textMuted}
                style={styles.note}
                maxLength={60}
              />
            </View>
            {card.frozen && (
              <Text style={[styles.small, { marginTop: 10, textAlign: 'center' }]}>
                Your card is frozen, but transfers from your balance still work.
              </Text>
            )}
          </View>
          <Pressable onPress={approve} style={styles.cta}>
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
          <Pressable onPress={() => router.back()} style={[styles.cta, { alignSelf: 'stretch', marginTop: 40 }]}>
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
  contact: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10 },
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
    paddingVertical: 8,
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
