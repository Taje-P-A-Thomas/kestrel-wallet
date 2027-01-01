import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountPanel } from '../../components/AccountPanel';
import { CardTest } from '../../components/CardTest';
import { useBank } from '../../lib/bank';
import { useWallet } from '../../lib/store';
import { colors, money } from '../../lib/theme';

export default function CardScreen() {
  const { confirmWithBiometrics, biometry, biometricsOn, setBiometricsOn, reset } = useWallet();
  const bank = useBank();
  const { name, card, mode } = bank;
  // Card switches are stored on the server when signed in; a failed save is put back and explained.
  const updateCard = (patch: Parameters<typeof bank.updateCard>[0]) =>
    bank
      .updateCard(patch)
      .catch((e: Error) => (Platform.OS === 'web' ? window.alert(e.message) : Alert.alert('Kestrel', e.message)));
  const [revealed, setRevealed] = useState(false);
  const flip = useRef(new Animated.Value(0)).current;

  const toggleDetails = async () => {
    if (!revealed && biometricsOn && biometry.available) {
      const ok = await confirmWithBiometrics('Show card details');
      if (!ok) return;
    }
    Animated.spring(flip, { toValue: revealed ? 0 : 1, useNativeDriver: true, friction: 8 }).start();
    setRevealed(!revealed);
  };

  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  const confirmReset = () => {
    if (Platform.OS === 'web') {
      if (confirm('Reset the demo wallet?')) reset();
      return;
    }
    Alert.alert('Reset demo wallet?', 'Clears your PIN and demo data on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => reset() },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.h1}>Your card</Text>

        <Pressable
          onPress={toggleDetails}
          style={{ height: 210, marginTop: 16 }}
          accessibilityLabel={revealed ? 'Hide card details' : 'Show card details'}
        >
          <Animated.View style={[styles.cardFace, { transform: [{ perspective: 1000 }, { rotateY: front }] }]}>
            <LinearGradient
              colors={card.frozen ? ['#3A4456', '#1E2532'] : ['#C6F432', '#34D399', '#0E7490']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.card}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[styles.cardBrand, card.frozen && { color: colors.text }]}>kestrel</Text>
                <Ionicons
                  name="wifi"
                  size={22}
                  color={card.frozen ? colors.text : colors.accentInk}
                  style={{ transform: [{ rotate: '90deg' }] }}
                />
              </View>
              <View style={styles.chip} />
              <Text style={[styles.cardNum, card.frozen && { color: colors.text }]}>•••• •••• •••• 4821</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <Text style={[styles.cardName, card.frozen && { color: colors.text }]}>
                  {(name || 'Card holder').toUpperCase()}
                </Text>
                <Text style={[styles.cardType, card.frozen && { color: colors.text }]}>
                  {card.frozen ? 'FROZEN' : 'DEBIT'}
                </Text>
              </View>
            </LinearGradient>
          </Animated.View>
          <Animated.View style={[styles.cardFace, { transform: [{ perspective: 1000 }, { rotateY: back }] }]}>
            <LinearGradient
              colors={['#172131', '#0F1622']}
              style={[styles.card, { borderWidth: 1, borderColor: colors.border }]}
            >
              <Text style={styles.backLabel}>Card number</Text>
              <Text style={styles.backValue}>5412 7700 1934 4821</Text>
              <View style={{ flexDirection: 'row', gap: 40, marginTop: 14 }}>
                <View>
                  <Text style={styles.backLabel}>Expires</Text>
                  <Text style={styles.backValue}>09/29</Text>
                </View>
                <View>
                  <Text style={styles.backLabel}>CVC</Text>
                  <Text style={styles.backValue}>318</Text>
                </View>
              </View>
              <Text style={[styles.backLabel, { marginTop: 18 }]}>Demo numbers · not a real card</Text>
            </LinearGradient>
          </Animated.View>
        </Pressable>
        <Text style={styles.hint}>
          {revealed
            ? 'Tap the card to hide details'
            : `Tap the card to show details${biometricsOn && biometry.available ? ` (${biometry.label})` : ''}`}
        </Text>

        <View style={styles.panel}>
          <Row icon="snow-outline" label="Freeze card" hint="Block all payments instantly">
            <Switch
              accessibilityLabel="Freeze card"
              value={card.frozen}
              onValueChange={(v) => updateCard({ frozen: v })}
              trackColor={{ true: colors.blue, false: colors.surface2 }}
              thumbColor="#fff"
            />
          </Row>
          <View style={styles.sep} />
          <Row icon="globe-outline" label="Online payments" hint="Shopping on websites and apps">
            <Switch
              accessibilityLabel="Online payments"
              value={card.online}
              onValueChange={(v) => updateCard({ online: v })}
              trackColor={{ true: colors.green, false: colors.surface2 }}
              thumbColor="#fff"
              disabled={card.frozen}
            />
          </Row>
          <View style={styles.sep} />
          <Row icon="radio-outline" label="Contactless" hint="Tap to pay in stores">
            <Switch
              accessibilityLabel="Contactless"
              value={card.contactless}
              onValueChange={(v) => updateCard({ contactless: v })}
              trackColor={{ true: colors.green, false: colors.surface2 }}
              thumbColor="#fff"
              disabled={card.frozen}
            />
          </Row>
        </View>

        <Text style={styles.section}>Monthly spending limit</Text>
        <View style={styles.panel}>
          <Text style={styles.limit}>{money(card.limit, { cents: false })}</Text>
          <View style={styles.limitRow}>
            {[500, 1000, 1500, 3000, 5000].map((l) => (
              <Pressable
                key={l}
                onPress={() => updateCard({ limit: l })}
                accessibilityRole="button"
                accessibilityLabel={`Monthly limit ${money(l, { cents: false })}`}
                accessibilityState={{ selected: card.limit === l }}
                style={[styles.limitChip, card.limit === l && styles.limitOn]}
              >
                <Text style={[styles.limitText, card.limit === l && { color: colors.accentInk }]}>
                  {l >= 1000 ? `${l / 1000}k` : l}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {mode === 'server' ? <CardTest spent={card.spent} limit={card.limit} /> : null}

        <Text style={styles.section}>Account</Text>
        <AccountPanel />

        <Text style={styles.section}>Security</Text>
        <View style={styles.panel}>
          <Row
            icon={biometry.label.includes('Face') ? 'scan-outline' : 'finger-print-outline'}
            label={`Unlock with ${biometry.label}`}
            hint={biometry.available ? 'Also approves payments' : 'Not available on this device'}
          >
            <Switch
              accessibilityLabel="Unlock with biometrics"
              value={biometricsOn && biometry.available}
              onValueChange={setBiometricsOn}
              disabled={!biometry.available}
              trackColor={{ true: colors.green, false: colors.surface2 }}
              thumbColor="#fff"
            />
          </Row>
          <View style={styles.sep} />
          <Row icon="time-outline" label="Auto-lock" hint="Locks after 1 minute in the background">
            <Ionicons name="checkmark-circle" size={22} color={colors.green} />
          </Row>
        </View>

        {mode === 'device' ? (
          <Pressable onPress={confirmReset} style={styles.reset} accessibilityRole="button">
            <Text style={{ color: colors.red, fontWeight: '700' }}>Reset demo wallet</Text>
          </Pressable>
        ) : null}
        <Text style={styles.foot}>
          Kestrel is a concept app. Designed and Developed by Tajé Pierre André Thomas. No real money, cards or bank
          connections.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  hint,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={icon} size={22} color={colors.accent} />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{hint}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] },
  cardFace: { position: 'absolute', width: '100%', height: 210, backfaceVisibility: 'hidden' },
  card: { flex: 1, borderRadius: 14, padding: 22, justifyContent: 'space-between' },
  cardBrand: {
    color: colors.accentInk,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  chip: { width: 44, height: 32, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.45)' },
  cardNum: { color: colors.accentInk, fontSize: 20, fontWeight: '700', letterSpacing: 2 },
  cardName: { color: colors.accentInk, fontWeight: '700', fontSize: 13, letterSpacing: 1 },
  cardType: { color: colors.accentInk, fontWeight: '900', fontSize: 13 },
  backLabel: { color: colors.textMuted, fontSize: 12 },
  backValue: { color: colors.text, fontSize: 20, fontWeight: '700', letterSpacing: 1.5, marginTop: 2 },
  hint: { color: colors.textMuted, textAlign: 'center', marginTop: 10, fontSize: 12 },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 14 },
  section: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 22, fontVariant: ['tabular-nums'] },
  limit: { color: colors.text, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] },
  limitRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  limitChip: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 7,
    backgroundColor: colors.surface2,
    alignItems: 'center',
  },
  limitOn: { backgroundColor: colors.accent },
  limitText: { color: colors.textDim, fontWeight: '800' },
  reset: {
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
    padding: 14,
    marginTop: 20,
    borderRadius: 8,
    backgroundColor: 'rgba(248,113,113,0.1)',
  },
  foot: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 14 },
});
