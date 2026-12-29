// Email and password sign-in or sign-up for a Kestrel account (demo money only).
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAccount } from '../lib/account';
import { ApiError, type ApiUser } from '../lib/api';
import { formProblem, type AuthMode as Mode } from '../lib/forms';
import { colors } from '../lib/theme';

export function AuthForm({ onDone, onOffline }: { onDone: (u: ApiUser) => void; onOffline?: () => void }) {
  const { signIn, signUp } = useAccount();
  const [mode, setMode] = useState<Mode>('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '', handle: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const problem = formProblem(mode, form);
    setError(problem);
    setOffline(false);
    if (problem) return;
    setBusy(true);
    try {
      const u =
        mode === 'signin'
          ? await signIn(form.email.trim(), form.password)
          : await signUp({
              name: form.name.trim(),
              email: form.email.trim(),
              password: form.password,
              handle: form.handle.trim() || undefined,
            });
      onDone(u);
    } catch (e) {
      const off = e instanceof ApiError && e.offline;
      setOffline(off);
      setError(off ? "Can't reach Kestrel right now." : e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{mode === 'signin' ? 'Sign in to Kestrel' : 'Create your Kestrel account'}</Text>
      {mode === 'signup' ? (
        <Field label="Your name" value={form.name} onChangeText={set('name')} autoComplete="name" />
      ) : null}
      <Field
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        autoComplete="email"
        keyboardType="email-address"
      />
      <View>
        <Field
          label="Password"
          value={form.password}
          onChangeText={set('password')}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          secureTextEntry={!show}
          onSubmitEditing={submit}
        />
        <Pressable
          onPress={() => setShow(!show)}
          style={styles.eye}
          accessibilityRole="button"
          accessibilityLabel={show ? 'Hide password' : 'Show password'}
        >
          <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textDim} />
        </Pressable>
      </View>
      {mode === 'signup' ? (
        <>
          <Field label="Handle (optional), e.g. @maya.c" value={form.handle} onChangeText={set('handle')} />
          <Text style={styles.hint}>8+ characters with a letter and a number. You start with $250 of demo money.</Text>
        </>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Pressable
        onPress={submit}
        disabled={busy}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cta, (pressed || busy) && { opacity: 0.85 }]}
      >
        {busy ? (
          <ActivityIndicator color={colors.accentInk} accessibilityLabel="Working" />
        ) : (
          <Text style={styles.ctaText}>{mode === 'signin' ? 'Sign in' : 'Create account'}</Text>
        )}
      </Pressable>
      {offline && onOffline ? (
        <Pressable onPress={onOffline} accessibilityRole="button" style={styles.ghost}>
          <Text style={styles.ghostText}>Use the wallet offline on this phone</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => {
          setMode(mode === 'signin' ? 'signup' : 'signin');
          setError('');
        }}
        accessibilityRole="button"
        style={styles.switch}
      >
        <Text style={styles.switchText}>
          {mode === 'signin' ? 'New to Kestrel? Create an account' : 'Have an account? Sign in'}
        </Text>
      </Pressable>
    </View>
  );
}

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, ...rest } = props;
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={label === 'Your name' ? 'words' : 'none'}
        autoCorrect={false}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  label: { color: colors.textDim, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: colors.surface2,
    color: colors.text,
    fontSize: 16,
    borderRadius: 8,
    paddingHorizontal: 14,
    minHeight: 48,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  eye: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
  error: { color: colors.red, marginTop: 12, lineHeight: 19 },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 11,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  ctaText: { color: colors.accentInk, fontSize: 17, fontWeight: '900' },
  ghost: {
    borderRadius: 11,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
  },
  ghostText: { color: colors.text, fontWeight: '700' },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  switchText: { color: colors.textDim, fontWeight: '700' },
});
