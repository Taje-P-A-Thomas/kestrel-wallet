// One line under the header that says where the numbers come from: the server, the copy saved on
// this phone while offline, or a wallet that lives on this phone only.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../lib/account';
import { colors } from '../lib/theme';

export function SyncNote() {
  const router = useRouter();
  const { status, online, syncing, user } = useAccount();
  if (status !== 'signed-in') {
    return (
      <Pressable
        onPress={() => router.push('/account')}
        accessibilityRole="button"
        accessibilityLabel="Saved on this phone only. Sign in to use a Kestrel account."
        style={styles.row}
      >
        <Ionicons name="phone-portrait-outline" size={15} color={colors.textDim} />
        <Text style={styles.text}>Saved on this phone only · </Text>
        <Text style={[styles.text, { color: colors.accent, fontWeight: '700' }]}>Sign in</Text>
      </Pressable>
    );
  }
  if (!online) {
    return (
      <View style={[styles.row, styles.offline]} accessibilityLiveRegion="polite">
        <Ionicons name="cloud-offline-outline" size={15} color={colors.amber} />
        <Text style={[styles.text, { color: colors.amber }]}>Offline: showing what was saved on this phone</Text>
      </View>
    );
  }
  return (
    <View style={styles.row}>
      {syncing ? (
        <ActivityIndicator size="small" color={colors.textDim} accessibilityLabel="Syncing" />
      ) : (
        <Ionicons name="cloud-done-outline" size={15} color={colors.green} />
      )}
      <Text style={styles.text}>
        {user?.handle}
        {user?.demo ? ' · shared demo account' : ' · synced'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, marginBottom: 10 },
  offline: { backgroundColor: 'rgba(251,191,36,0.1)', borderRadius: 8, paddingHorizontal: 10 },
  text: { color: colors.textDim, fontSize: 12 },
});
