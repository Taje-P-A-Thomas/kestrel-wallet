import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountPad } from '../components/PinPad';
import { useWallet } from '../lib/store';
import { colors } from '../lib/theme';

export default function AddMoney() {
  const router = useRouter();
  const { addMoney } = useWallet();
  const [amount, setAmount] = useState('100');
  const value = parseFloat(amount) || 0;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Add money</Text>
        <View style={{ width: 26 }} />
      </View>
      <View style={styles.body}>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.amount}>${amount}</Text>
          <View style={styles.source}>
            <Ionicons name="card" size={18} color={colors.accent} />
            <Text style={{ color: colors.text, fontWeight: '600' }}>Debit card ••42 · demo</Text>
          </View>
        </View>
        <View>
          <AmountPad value={amount} onChange={setAmount} />
          <Pressable
            disabled={!value || value > 10000}
            onPress={() => {
              addMoney(value);
              router.back();
            }}
            style={[styles.cta, (!value || value > 10000) && { opacity: 0.35 }]}
          >
            <Text style={styles.ctaText}>Add ${amount}</Text>
          </Pressable>
          <Text style={styles.note}>Demo only: no card is charged.</Text>
        </View>
      </View>
    </SafeAreaView>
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
  title: { color: colors.text, fontWeight: '800', fontSize: 17, fontVariant: ['tabular-nums'] },
  body: { flex: 1, justifyContent: 'space-between', padding: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  amount: { color: colors.text, fontSize: 56, fontWeight: '900', marginTop: 30, fontVariant: ['tabular-nums'] },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 14,
  },
  cta: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 17, alignItems: 'center', marginTop: 12 },
  ctaText: { color: colors.accentInk, fontWeight: '900', fontSize: 17, fontVariant: ['tabular-nums'] },
  note: { color: colors.textMuted, textAlign: 'center', fontSize: 12, marginTop: 10 },
});
