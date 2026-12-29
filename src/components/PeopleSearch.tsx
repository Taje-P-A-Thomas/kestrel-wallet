// Find a Kestrel user by @handle or email before paying or asking them. The server answers with
// their handle and name only.
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAccount } from '../lib/account';
import { endpoints } from '../lib/api';
import { personFrom, type Person } from '../lib/bank';
import { colors } from '../lib/theme';

export function PeopleSearch({ onFound }: { onFound: (p: Person) => void }) {
  const { call } = useAccount();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const find = async () => {
    const v = q.trim();
    if (!v) return setError('Enter an @handle or email.');
    setBusy(true);
    setError('');
    try {
      const r = await call((t) => endpoints.lookup(t, v), { refresh: false });
      onFound(personFrom(r.person));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 6 }}>
      <View style={styles.row}>
        <Ionicons name="at" size={18} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="Find someone by handle or email"
          value={q}
          onChangeText={setQ}
          placeholder="@handle or email"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          onSubmitEditing={find}
          style={styles.input}
        />
        <Pressable
          onPress={find}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Find"
          style={styles.btn}
        >
          {busy ? (
            <ActivityIndicator color={colors.accentInk} accessibilityLabel="Finding" />
          ) : (
            <Text style={styles.btnText}>Find</Text>
          )}
        </Pressable>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingLeft: 14,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 50,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    minHeight: 48,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  btn: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    minHeight: 44,
    minWidth: 64,
    margin: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: colors.accentInk, fontWeight: '900' },
  error: { color: colors.red, marginTop: 8 },
});
