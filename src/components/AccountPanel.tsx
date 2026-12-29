// The Card tab's account section: who is signed in, the admin view, sign out, or (for the wallet
// saved on this phone) a way to sign in to a Kestrel account.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../lib/account';
import { endpoints } from '../lib/api';
import { useWallet } from '../lib/store';
import { colors } from '../lib/theme';

/** Asks before something that can't be undone; resolves true when confirmed. */
export function confirmAction(title: string, message: string, ok: string) {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export function AccountPanel() {
  const router = useRouter();
  const account = useAccount();
  const wallet = useWallet();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const user = account.user;

  const signOut = async () => {
    if (
      !(await confirmAction(
        'Sign out?',
        'Kestrel forgets this account, your PIN and everything saved on this device.',
        'Sign out',
      ))
    )
      return;
    setBusy('signout');
    await account.signOut();
    await wallet.reset();
  };

  const resetDemo = async () => {
    if (
      !(await confirmAction('Reset the demo?', 'Everyone shares the demo account. Its history starts fresh.', 'Reset'))
    )
      return;
    setBusy('reset');
    setError('');
    try {
      account.setSnapshot(await account.call(endpoints.resetDemo, { refresh: false }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  if (account.status !== 'signed-in' || !user) {
    return (
      <View style={styles.panel}>
        <Text style={styles.title}>Saved on this phone only</Text>
        <Text style={styles.hint}>
          Sign in to keep your wallet on Kestrel&apos;s server, pay other people by @handle or email, and request money.
          Your offline wallet stays on this phone.
        </Text>
        <Pressable onPress={() => router.push('/account')} accessibilityRole="button" style={styles.primary}>
          <Text style={styles.primaryText}>Sign in or create an account</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name="person-circle-outline" size={26} color={colors.accent} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.title}>{user.name}</Text>
          <Text style={styles.hint}>
            {user.handle}
            {user.email ? ` · ${user.email}` : ''}
            {user.demo ? ' · shared demo account' : ''}
          </Text>
        </View>
      </View>
      {user.admin ? (
        <Pressable onPress={() => router.push('/admin')} accessibilityRole="button" style={styles.row}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.text} />
          <Text style={styles.rowText}>{user.admin === 'full' ? 'Admin view' : 'Admin view (demo sandbox)'}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {user.demo ? (
        <Pressable onPress={resetDemo} disabled={!!busy} accessibilityRole="button" style={styles.row}>
          <Ionicons name="refresh-outline" size={20} color={colors.text} />
          <Text style={styles.rowText}>Reset the demo account</Text>
          {busy === 'reset' ? <ActivityIndicator color={colors.textDim} accessibilityLabel="Resetting" /> : null}
        </Pressable>
      ) : null}
      <Pressable onPress={signOut} disabled={!!busy} accessibilityRole="button" style={styles.row}>
        <Ionicons name="log-out-outline" size={20} color={colors.text} />
        <Text style={styles.rowText}>Sign out</Text>
        {busy === 'signout' ? <ActivityIndicator color={colors.textDim} accessibilityLabel="Signing out" /> : null}
      </Pressable>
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
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 2, lineHeight: 17 },
  primary: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  primaryText: { color: colors.accentInk, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginTop: 6 },
  rowText: { color: colors.text, fontWeight: '600', flex: 1 },
  error: { color: colors.red, marginTop: 6 },
});
