import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEMO_PIN, useWallet } from '../lib/store';
import { colors } from '../lib/theme';
import { PinDots, PinPad } from './PinPad';
import { Image as RNImage } from 'react-native';

/**
 * Renders the app only when unlocked; otherwise first-run setup or the lock screen.
 * `open` skips the lock for a page that shows no wallet data (the PayPal page a phone opens on the web).
 */
export function LockGate({ children, open }: { children: ReactNode; open?: boolean }) {
  const { ready, hasPin, locked } = useWallet();
  if (!ready)
    return (
      <View style={styles.center}>
        <ActivityIndicator accessibilityLabel="Loading" color={colors.accent} />
      </View>
    );
  if (open) return <>{children}</>;
  if (!hasPin) return <Setup />;
  if (locked) return <Lock />;
  return <>{children}</>;
}

function Logo() {
  return <RNImage source={require('../../assets/logo.png')} style={styles.logo} accessibilityLabel="Kestrel logo" />;
}

function Lock() {
  const { name, biometricsOn, biometry, unlockWithBiometrics, unlockWithPin, demo } = useWallet();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const canBio = biometricsOn && biometry.available;

  useEffect(() => {
    if (canBio) unlockWithBiometrics();
  }, []);
  useEffect(() => {
    if (pin.length !== 4) return;
    unlockWithPin(pin).then((ok) => {
      if (!ok) {
        setError(true);
        setTimeout(() => {
          setError(false);
          setPin('');
        }, 600);
      }
    });
  }, [pin]);

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={{ alignItems: 'center' }}>
        <Logo />
        <Text style={styles.h1}>Welcome back{name ? `, ${name.split(' ')[0]}` : ''}</Text>
        <Text style={styles.sub}>
          {canBio
            ? `Use ${biometry.label} or enter your PIN`
            : demo
              ? `Enter the demo PIN: ${DEMO_PIN}`
              : 'Enter your 4-digit PIN'}
        </Text>
        <PinDots value={pin} error={error} />
      </View>
      <PinPad
        value={pin}
        onChange={setPin}
        extraKey={
          canBio
            ? {
                icon: biometry.label.includes('Face') ? 'scan' : 'finger-print',
                onPress: unlockWithBiometrics,
                label: biometry.label,
              }
            : undefined
        }
      />
      <Text style={styles.note}>Concept app by Taje Thomas · demo money only</Text>
    </SafeAreaView>
  );
}

function Setup() {
  const { setup, biometry, tryDemo } = useWallet();
  const [step, setStep] = useState<'name' | 'pin' | 'confirm'>('name');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [bio, setBio] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (step === 'pin' && pin.length === 4) setTimeout(() => setStep('confirm'), 150);
  }, [pin]);
  useEffect(() => {
    if (step !== 'confirm' || pin2.length !== 4) return;
    if (pin2 === pin) setup(name || 'Alex', pin, bio && biometry.available);
    else {
      setError(true);
      setTimeout(() => {
        setError(false);
        setPin2('');
      }, 600);
    }
  }, [pin2]);

  if (step === 'name') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={[styles.wrap, { justifyContent: 'center', gap: 28 }]}>
            <View style={{ alignItems: 'center' }}>
              <Logo />
              <Text style={styles.brand}>Kestrel</Text>
              <Text style={styles.sub}>Money, sharpened. Send, spend and save in one place.</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>What should we call you?</Text>
              <TextInput
                accessibilityLabel="Your name"
                value={name}
                onChangeText={setName}
                placeholder="First and last name"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                autoFocus
                onSubmitEditing={() => setStep('pin')}
              />
              {biometry.available && (
                <View style={styles.bioRow}>
                  <Ionicons
                    name={biometry.label.includes('Face') ? 'scan' : 'finger-print'}
                    size={22}
                    color={colors.accent}
                  />
                  <Text style={{ color: colors.text, flex: 1, marginLeft: 10, fontWeight: '600' }}>
                    Unlock with {biometry.label}
                  </Text>
                  <Switch
                    accessibilityLabel="Unlock with Face ID or fingerprint"
                    value={bio}
                    onValueChange={setBio}
                    trackColor={{ true: colors.green, false: colors.surface2 }}
                    thumbColor="#fff"
                  />
                </View>
              )}
            </View>
            {Platform.OS === 'web' ? (
              <View style={{ gap: 8 }}>
                <Pressable
                  onPress={tryDemo}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.ctaText}>Try the demo</Text>
                </Pressable>
                <Text style={[styles.note, { marginTop: 0 }]}>
                  Opens a sample wallet straight away. No PIN to set up; the demo PIN is {DEMO_PIN}.
                </Text>
              </View>
            ) : null}
            <Pressable
              onPress={() => setStep('pin')}
              accessibilityRole="button"
              style={({ pressed }) => [
                Platform.OS === 'web' ? styles.ctaGhost : styles.cta,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={Platform.OS === 'web' ? styles.ctaGhostText : styles.ctaText}>
                {Platform.OS === 'web' ? 'Set up my own wallet' : 'Continue'}
              </Text>
            </Pressable>
            <Text style={styles.note}>Concept app by Taje Thomas · no real accounts or money</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.wrap}>
      <View style={{ alignItems: 'center' }}>
        <Logo />
        <Text style={styles.h1}>{step === 'pin' ? 'Create a PIN' : 'Confirm your PIN'}</Text>
        <Text style={styles.sub}>
          {error ? "PINs didn't match, try again" : 'You will use it to unlock and approve payments'}
        </Text>
        <PinDots value={step === 'pin' ? pin : pin2} error={error} />
      </View>
      <PinPad value={step === 'pin' ? pin : pin2} onChange={step === 'pin' ? setPin : setPin2} />
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: 'center' }}
        onPress={() => {
          setStep('name');
          setPin('');
          setPin2('');
        }}
      >
        <Text style={[styles.note, { color: colors.textDim }]}>Back</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  wrap: {
    flexGrow: 1,
    backgroundColor: colors.bg,
    padding: 24,
    justifyContent: 'space-around',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  logo: { width: 64, height: 64, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  brand: {
    color: colors.text,
    fontSize: 38,
    fontWeight: '900',
    marginTop: 14,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  h1: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 18, fontVariant: ['tabular-nums'] },
  sub: { color: colors.textDim, fontSize: 14, marginTop: 6, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: colors.border },
  label: { color: colors.textDim, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  input: {
    backgroundColor: colors.surface2,
    color: colors.text,
    fontSize: 17,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  bioRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  cta: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 17, alignItems: 'center' },
  ctaText: { color: colors.accentInk, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  note: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  ctaGhost: {
    borderRadius: 11,
    paddingVertical: 15,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
  },
  ctaGhostText: { color: colors.text, fontSize: 16, fontWeight: '800' },
});
