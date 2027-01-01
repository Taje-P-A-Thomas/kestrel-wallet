// Sign in to (or create) a Kestrel account from the phone-only wallet. Once signed in, the app shows
// the account's own balance and history from the server.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthForm } from '../components/AuthForm';
import { useAccount } from '../lib/account';
import { colors } from '../lib/theme';

export default function AccountScreen() {
  const router = useRouter();
  const { status, user } = useAccount();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Kestrel account</Text>
        <View style={{ width: 44 }} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {status === 'signed-in' && user ? (
            <Text style={styles.sub}>
              You&apos;re signed in as {user.name} ({user.handle}).
            </Text>
          ) : (
            <AuthForm onDone={() => router.back()} />
          )}
          <Text style={styles.note}>
            Concept app · Designed and Developed by Tajé Pierre André Thomas · demo money only, no real bank
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '800', fontSize: 17 },
  body: { padding: 20, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  sub: { color: colors.text, fontSize: 16, textAlign: 'center', marginTop: 30 },
  note: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
});
