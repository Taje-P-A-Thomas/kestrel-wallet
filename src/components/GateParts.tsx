// The logo and styles shared by the lock screen and the welcome / set-up screens.
import { Image, Platform, StyleSheet } from 'react-native';
import { colors } from '../lib/theme';

export function Logo() {
  return <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityLabel="Kestrel logo" />;
}

export const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  wrap: {
    flexGrow: 1,
    backgroundColor: colors.bg,
    padding: 24,
    justifyContent: 'space-around',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  logo: { width: 64, height: 64, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  brand: {
    color: colors.text,
    fontSize: 38,
    fontWeight: '900',
    marginTop: 14,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  h1: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 18, fontVariant: ['tabular-nums'] },
  sub: { color: colors.textDim, fontSize: 14, marginTop: 6, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: colors.border },
  label: { color: colors.textDim, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  input: {
    backgroundColor: colors.surface2,
    color: colors.text,
    fontSize: 17,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  bioRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  cta: { backgroundColor: colors.accent, borderRadius: 11, paddingVertical: 17, alignItems: 'center' },
  ctaText: { color: colors.accentInk, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  note: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  ctaGhost: {
    borderRadius: 11,
    paddingVertical: 15,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
  },
  ctaGhostText: { color: colors.text, fontSize: 16, fontWeight: '800' },
});
