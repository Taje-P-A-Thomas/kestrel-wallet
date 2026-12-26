import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { contacts, type Tx } from '../lib/data';
import { timeLabel } from '../lib/format';
import { categoryMeta, colors, money } from '../lib/theme';
import { Avatar } from './Avatar';
import { FadeIn } from './Motion';

export function TxRow({ tx, hide, index = 0 }: { tx: Tx; hide?: boolean; index?: number }) {
  const router = useRouter();
  const meta = categoryMeta[tx.category] || categoryMeta.shopping;
  const person = tx.counterparty ? contacts.find((c) => c.id === tx.counterparty) : undefined;
  return (
    <FadeIn index={index}>
      <Pressable
        onPress={() => router.push(`/tx/${tx.id}`)}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}
      >
        {person ? (
          <Avatar name={person.name} gradient={person.gradient} size={44} />
        ) : (
          <View style={[styles.icon, { backgroundColor: meta.color + '22' }]}>
            <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={20} color={meta.color} />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.title} numberOfLines={1}>
            {tx.title}
          </Text>
          <Text style={styles.sub}>
            {tx.status === 'pending' ? 'Pending · ' : ''}
            {meta.label} · {timeLabel(tx.at)}
          </Text>
        </View>
        <Text
          style={[
            styles.amount,
            tx.amount > 0 && { color: colors.accent },
            tx.status === 'pending' && { color: colors.textDim },
          ]}
        >
          {hide ? '•••' : money(tx.amount, { sign: tx.amount > 0 })}
        </Text>
      </Pressable>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10 },
  icon: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amount: { color: colors.text, fontSize: 15, fontWeight: '700', marginLeft: 8 },
});
