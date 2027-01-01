// First run: try the shared demo account, sign in or create a Kestrel account, or keep a wallet on
// this phone only. Then a 4-digit PIN locks the app on this device (the PIN never leaves it).
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../lib/account';
import { ApiError } from '../lib/api';
import { DEMO_PIN, useWallet } from '../lib/store';
import { colors } from '../lib/theme';
import { AuthForm } from './AuthForm';
import { Logo, styles } from './GateParts';
import { PinDots, PinPad } from './PinPad';

type Step = 'welcome' | 'auth' | 'name' | 'pin' | 'confirm';

export function Setup() {
  const { setup, biometry, tryDemo } = useWallet();
  const account = useAccount();
  // Signed in but no PIN yet (the app closed mid set-up): go straight to the PIN.
  const [step, setStep] = useState<Step>(account.status === 'signed-in' ? 'pin' : 'welcome');
  const [name, setName] = useState(account.user?.name || '');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [bio, setBio] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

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

  const demo = async () => {
    setBusy(true);
    setMessage('');
    try {
      const user = await account.demo();
      // The web demo opens at once with the demo PIN; on a phone you choose your own PIN.
      if (Platform.OS === 'web') await tryDemo();
      else {
        setName(user.name);
        setStep('pin');
      }
    } catch (e) {
      if (e instanceof ApiError && e.offline && Platform.OS === 'web') await tryDemo();
      else
        setMessage(
          e instanceof ApiError && e.offline
            ? "Can't reach Kestrel. Use the wallet offline instead."
            : (e as Error).message,
        );
    } finally {
      setBusy(false);
    }
  };

  if (step === 'welcome' || step === 'auth' || step === 'name') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={[styles.wrap, { justifyContent: 'center', gap: 24 }]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ alignItems: 'center' }}>
              <Logo />
              <Text style={styles.brand}>Kestrel</Text>
              <Text style={styles.sub}>Money, sharpened. Send, spend and save in one place.</Text>
            </View>
            {account.notice ? <Text style={notice}>{account.notice}</Text> : null}
            {step === 'welcome' ? (
              <View style={{ gap: 10 }}>
                <Pressable
                  onPress={demo}
                  disabled={busy}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.cta, (pressed || busy) && { opacity: 0.85 }]}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.accentInk} accessibilityLabel="Opening the demo" />
                  ) : (
                    <Text style={styles.ctaText}>Try the demo account</Text>
                  )}
                </Pressable>
                <Text style={[styles.note, { marginTop: 0 }]}>
                  A shared sample wallet with history, requests and an admin view.
                  {Platform.OS === 'web' ? ` The demo PIN is ${DEMO_PIN}.` : ''}
                </Text>
                {message ? <Text style={errorText}>{message}</Text> : null}
                <Pressable
                  onPress={() => setStep('auth')}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.ctaGhost, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.ctaGhostText}>Sign in or create an account</Text>
                </Pressable>
                <Pressable onPress={() => setStep('name')} accessibilityRole="button" style={linkBtn}>
                  <Text style={{ color: colors.textDim, fontWeight: '700' }}>Use offline on this phone</Text>
                </Pressable>
              </View>
            ) : step === 'auth' ? (
              <View style={{ gap: 6 }}>
                <AuthForm
                  onDone={(u) => {
                    setName(u.name);
                    setStep('pin');
                  }}
                  onOffline={() => setStep('name')}
                />
                <Pressable onPress={() => setStep('welcome')} accessibilityRole="button" style={linkBtn}>
                  <Text style={{ color: colors.textDim, fontWeight: '700' }}>Back</Text>
                </Pressable>
              </View>
            ) : (
              <OfflineName
                name={name}
                setName={setName}
                bio={bio}
                setBio={setBio}
                onNext={() => setStep('pin')}
                onBack={() => setStep('welcome')}
              />
            )}
            <Text style={styles.note}>
              Concept app · Designed and Developed by Tajé Pierre André Thomas · no real accounts or money
            </Text>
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
          {error ? "PINs didn't match, try again" : 'It unlocks Kestrel on this device and approves payments'}
        </Text>
        <PinDots value={step === 'pin' ? pin : pin2} error={error} />
      </View>
      <PinPad value={step === 'pin' ? pin : pin2} onChange={step === 'pin' ? setPin : setPin2} />
      <Pressable
        accessibilityRole="button"
        style={linkBtn}
        onPress={async () => {
          setPin('');
          setPin2('');
          // Going back from a signed-in PIN step signs out, so the welcome screen means what it says.
          if (account.status === 'signed-in') await account.signOut();
          setStep('welcome');
        }}
      >
        <Text style={[styles.note, { color: colors.textDim }]}>Back</Text>
      </Pressable>
    </SafeAreaView>
  );
}

function OfflineName(p: {
  name: string;
  setName: (v: string) => void;
  bio: boolean;
  setBio: (v: boolean) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const { biometry } = useWallet();
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.card}>
        <Text style={styles.label}>What should we call you?</Text>
        <TextInput
          accessibilityLabel="Your name"
          value={p.name}
          onChangeText={p.setName}
          placeholder="First and last name"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          autoFocus
          onSubmitEditing={p.onNext}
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
              value={p.bio}
              onValueChange={p.setBio}
              trackColor={{ true: colors.green, false: colors.surface2 }}
              thumbColor="#fff"
            />
          </View>
        )}
        <Text style={[styles.note, { textAlign: 'left', marginTop: 12 }]}>
          Saved on this phone only. You can sign in to a Kestrel account later from the Card tab.
        </Text>
      </View>
      <Pressable
        onPress={p.onNext}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.ctaText}>Continue</Text>
      </Pressable>
      <Pressable onPress={p.onBack} accessibilityRole="button" style={linkBtn}>
        <Text style={{ color: colors.textDim, fontWeight: '700' }}>Back</Text>
      </Pressable>
    </View>
  );
}

const linkBtn = { minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
const notice = {
  color: colors.amber,
  textAlign: 'center' as const,
  backgroundColor: 'rgba(251,191,36,0.1)',
  borderRadius: 8,
  padding: 10,
};
const errorText = { color: colors.red, textAlign: 'center' as const };
