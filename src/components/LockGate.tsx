import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../lib/account';
import { DEMO_PIN, useWallet } from '../lib/store';
import { colors } from '../lib/theme';
import { Logo, styles } from './GateParts';
import { PinDots, PinPad } from './PinPad';
import { Setup } from './Setup';

/**
 * Renders the app only when unlocked; otherwise first-run setup or the lock screen.
 * `open` skips the lock for a page that shows no wallet data (the PayPal page a phone opens on the web).
 */
export function LockGate({ children, open }: { children: ReactNode; open?: boolean }) {
  const { ready, hasPin, locked } = useWallet();
  const { status } = useAccount();
  if (!ready || status === 'loading')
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
      <Text style={styles.note}>
        Concept app · Designed and Developed by Tajé Pierre André Thomas · demo money only
      </Text>
    </SafeAreaView>
  );
}
