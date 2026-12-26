import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bars, Donut } from '../../components/Charts';
import { useWallet } from '../../lib/store';
import { categoryMeta, colors, money } from '../../lib/theme';

const BUDGETS: Record<string, number> = {
  food: 300,
  groceries: 400,
  transport: 200,
  shopping: 350,
  entertainment: 120,
  bills: 250,
};

export default function Insights() {
  const { txs } = useWallet();
  const [monthsBack, setMonthsBack] = useState(0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1).getTime();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 1).getTime();
  const monthName = new Date(monthStart).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const { byCat, total, months } = useMemo(() => {
    const spend = txs.filter((t) => t.amount < 0 && t.category !== 'transfer' && t.at >= monthStart && t.at < monthEnd);
    const byCat: Record<string, number> = {};
    for (const t of spend) byCat[t.category] = (byCat[t.category] || 0) - t.amount;
    const total = Object.values(byCat).reduce((a, b) => a + b, 0);
    const months = Array.from({ length: 6 }, (_, i) => {
      const s = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1).getTime();
      const e = new Date(now.getFullYear(), now.getMonth() - (4 - i), 1).getTime();
      return {
        label: new Date(s).toLocaleDateString(undefined, { month: 'short' }),
        value: txs
          .filter((t) => t.amount < 0 && t.category !== 'transfer' && t.at >= s && t.at < e)
          .reduce((a, t) => a - t.amount, 0),
      };
    });
    return { byCat, total, months };
  }, [txs, monthStart, monthEnd]);

  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.h1}>Insights</Text>
        <View style={styles.monthRow}>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => setMonthsBack((m) => Math.min(2, m + 1))}
            hitSlop={10}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={22} color={monthsBack < 2 ? colors.text : colors.textMuted} />
          </Pressable>
          <Text style={styles.month}>{monthName}</Text>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => setMonthsBack((m) => Math.max(0, m - 1))}
            hitSlop={10}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={22} color={monthsBack > 0 ? colors.text : colors.textMuted} />
          </Pressable>
        </View>

        <View style={[styles.panel, { alignItems: 'center' }]}>
          <Donut
            data={cats.map(([k, v]) => ({ value: v, color: categoryMeta[k].color }))}
            center={
              <View style={{ alignItems: 'center' }}>
                <Text style={styles.small}>Spent</Text>
                <Text style={styles.total}>{money(total, { cents: false })}</Text>
              </View>
            }
          />
          <View style={styles.legend}>
            {cats.map(([k, v]) => (
              <View key={k} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: categoryMeta[k].color }]} />
                <Text style={styles.legendText}>{categoryMeta[k].label}</Text>
                <Text style={styles.legendPct}>{Math.round((v / (total || 1)) * 100)}%</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.section}>Budgets</Text>
        <View style={styles.panel}>
          {Object.entries(BUDGETS).map(([k, limit]) => {
            const spent = byCat[k] || 0;
            const pct = spent / limit;
            const meta = categoryMeta[k];
            return (
              <View key={k} style={{ marginBottom: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={16} color={meta.color} />
                  <Text style={styles.budgetName}>{meta.label}</Text>
                  <Text style={[styles.budgetAmt, pct > 1 && { color: colors.red }]}>
                    {money(spent, { cents: false })} / {money(limit, { cents: false })}
                  </Text>
                </View>
                <View style={styles.bar}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.min(100, pct * 100)}%`,
                        backgroundColor: pct > 1 ? colors.red : pct > 0.8 ? colors.amber : meta.color,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.section}>Last 6 months</Text>
        <View style={styles.panel}>
          <Bars data={months} highlight={5 - monthsBack} />
          <Text style={[styles.small, { marginTop: 10 }]}>
            Average {money(months.reduce((a, m) => a + m.value, 0) / 6, { cents: false })} a month (transfers excluded)
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 32, maxWidth: 640, width: '100%', alignSelf: 'center' },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 14 },
  month: { color: colors.text, fontWeight: '700', fontSize: 16 },
  panel: { backgroundColor: colors.surface, borderRadius: 14, padding: 18, borderWidth: 1, borderColor: colors.border },
  small: { color: colors.textMuted, fontSize: 12 },
  total: { color: colors.text, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  legend: { width: '100%', marginTop: 18, gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  swatch: { width: 10, height: 10, borderRadius: 3, marginRight: 10 },
  legendText: { color: colors.text, flex: 1, fontSize: 14 },
  legendPct: { color: colors.textDim, fontWeight: '700' },
  section: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 24,
    marginBottom: 10,
    fontVariant: ['tabular-nums'],
  },
  budgetName: { color: colors.text, flex: 1, marginLeft: 8, fontWeight: '600' },
  budgetAmt: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  bar: { height: 7, borderRadius: 4, backgroundColor: colors.surface2, marginTop: 7, overflow: 'hidden' },
  barFill: { height: 7, borderRadius: 4 },
});
