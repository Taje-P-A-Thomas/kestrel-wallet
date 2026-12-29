// Small status labels with one meaning per colour: green done, amber waiting or needs a look,
// grey closed, red only for a failure.
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';

export type Tone = 'success' | 'pending' | 'neutral' | 'error';

const TONES: Record<Tone, { fg: string; bg: string }> = {
  success: { fg: colors.green, bg: 'rgba(52,211,153,0.15)' },
  pending: { fg: colors.amber, bg: 'rgba(251,191,36,0.15)' },
  neutral: { fg: colors.textDim, bg: 'rgba(154,168,190,0.14)' },
  error: { fg: colors.red, bg: 'rgba(248,113,113,0.14)' },
};

/** The tone for a payment, request or transfer status. */
export function toneFor(status: string | undefined, flagged?: boolean): Tone {
  if (flagged) return 'pending';
  if (status === 'pending') return 'pending';
  if (status === 'completed' || status === 'paid') return 'success';
  return 'neutral';
}

export function StatusChip({ label, tone }: { label: string; tone: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  text: { fontWeight: '700', fontSize: 12 },
});
