import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';

type Props = {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
  extraKey?: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string };
};

export function PinDots({ value, length = 4, error }: { value: string; length?: number; error?: boolean }) {
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!error) return;
    Animated.sequence(
      [10, -10, 8, -8, 4, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 50, useNativeDriver: true })),
    ).start();
  }, [error]);
  return (
    <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]}>
      {Array.from({ length }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i < value.length && styles.dotOn,
            error && { borderColor: colors.red, backgroundColor: i < value.length ? colors.red : 'transparent' },
          ]}
        />
      ))}
    </Animated.View>
  );
}

export function PinPad({ value, onChange, length = 4, extraKey }: Props) {
  const press = (k: string) => {
    Haptics.selectionAsync().catch(() => {});
    if (k === 'del') onChange(value.slice(0, -1));
    else if (value.length < length) onChange(value + k);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', 'del'];
  return (
    <View style={styles.pad}>
      {keys.map((k) => (
        <View key={k} style={styles.cell}>
          {k === 'x' ? (
            extraKey ? (
              <Pressable onPress={extraKey.onPress} style={styles.key} accessibilityLabel={extraKey.label}>
                <Ionicons name={extraKey.icon} size={30} color={colors.accent} />
              </Pressable>
            ) : null
          ) : (
            <Pressable
              onPress={() => press(k)}
              style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.surface2 }]}
              accessibilityLabel={k === 'del' ? 'Delete' : k}
            >
              {k === 'del' ? (
                <Ionicons name="backspace-outline" size={26} color={colors.text} />
              ) : (
                <Text style={styles.keyText}>{k}</Text>
              )}
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

/** Amount keypad (with a decimal point) for the send flow. */
export function AmountPad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const press = (k: string) => {
    Haptics.selectionAsync().catch(() => {});
    if (k === 'del') return onChange(value.length <= 1 ? '0' : value.slice(0, -1));
    if (k === '.') return value.includes('.') ? undefined : onChange(value + '.');
    const [, dec] = value.split('.');
    if (dec && dec.length >= 2) return;
    if (value.replace('.', '').length >= 7) return;
    onChange(value === '0' ? k : value + k);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
  return (
    <View style={styles.pad}>
      {keys.map((k) => (
        <View key={k} style={styles.cell}>
          <Pressable
            onPress={() => press(k)}
            style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.surface2 }]}
            accessibilityLabel={k === 'del' ? 'Delete' : k}
          >
            {k === 'del' ? (
              <Ionicons name="backspace-outline" size={26} color={colors.text} />
            ) : (
              <Text style={styles.keyText}>{k}</Text>
            )}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 18, justifyContent: 'center', marginVertical: 28 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.textMuted },
  dotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', maxWidth: 340, alignSelf: 'center' },
  cell: { width: '33.33%', alignItems: 'center', paddingVertical: 6 },
  key: { width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center' },
  keyText: { color: colors.text, fontSize: 30, fontWeight: '500' },
});
