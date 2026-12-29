import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bars, Donut } from '../../components/Charts';
import { useInsights } from '../../lib/hooks';
import { categoryMeta, colors, money } from '../../lib/theme';

/** The oldest month the switcher goes back to (six months, like the bar chart). */
const OLDEST = 5;

const monthLabel = (key: string, opts: Intl.DateTimeFormatOptions) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, opts);
};

export default function Insights() {
  const [monthsBack, setMonthsBack] = useState(0);
  // Signed in, the server works these out from the ledger; offline, the phone does.
  const ins = useInsights(monthsBack);
  const monthName = ins.month ? monthLabel(ins.month, { month: 'long', year: 'numeric' }) : '';
  const total = ins.totalCents / 100;
  const cats = ins.byCategory.map((c) => [c.category, c.cents / 100] as const);
  const months = ins.months.map((m) => ({ label: monthLabel(m.month, { month: 'short' }), value: m.cents / 100 }));

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.h1}>Insights</Text>
        <View style={styles.monthRow}>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => setMonthsBack((m) => Math.min(OLDEST, m + 1))}
            hitSlop={10}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={22} color={monthsBack < OLDEST ? colors.text : colors.textMuted} />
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

        {ins.error ? <Text style={styles.notice}>{ins.error}</Text> : null}
        {ins.loading ? (
          <ActivityIndicator
            style={{ marginVertical: 30 }}
            color={colors.accent}
            accessibilityLabel="Loading insights"
          />
        ) : null}
        <View style={[styles.panel, { alignItems: 'center' }]}>
          {!ins.loading && !cats.length ? <Text style={styles.small}>No spending in {monthName}.</Text> : null}
          <Donut
            data={cats.map(([k, v]) => ({ value: v, color: (categoryMeta[k] || categoryMeta.shopping).color }))}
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
                <View style={[styles.swatch, { backgroundColor: (categoryMeta[k] || categoryMeta.shopping).color }]} />
                <Text style={styles.legendText}>{(categoryMeta[k] || categoryMeta.shopping).label}</Text>
                <Text style={styles.legendPct}>{Math.round((v / (total || 1)) * 100)}%</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.section}>Budgets</Text>
        <View style={styles.panel}>
          {ins.budgets.map((b) => {
            const k = b.category;
            const spent = b.spentCents / 100;
            const limit = b.limitCents / 100;
            const pct = spent / limit;
            const meta = categoryMeta[k] || categoryMeta.shopping;
            return (
              <View key={k} style={{ marginBottom: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={16} color={meta.color} />
                  <Text style={styles.budgetName}>{meta.label}</Text>
                  <Text
                    style={[
                      styles.budgetAmt,
                      b.state === 'near' && { color: colors.amber },
                      b.state === 'over' && { color: colors.red },
                    ]}
                    accessibilityLabel={`${meta.label}: ${money(spent, { cents: false })} of ${money(limit, { cents: false })}${b.state === 'over' ? ', over budget' : b.state === 'near' ? ', close to the budget' : ''}`}
                  >
                    {money(spent, { cents: false })} / {money(limit, { cents: false })}
                  </Text>
                </View>
                <View style={styles.bar}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.min(100, pct * 100)}%`,
                        backgroundColor:
                          b.state === 'over' ? colors.red : b.state === 'near' ? colors.amber : meta.color,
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
          {months.length ? <Bars data={months} highlight={5 - monthsBack} /> : null}
          <Text style={[styles.small, { marginTop: 10 }]}>
            Average {money(months.reduce((a, m) => a + m.value, 0) / Math.max(1, months.length), { cents: false })} a
            month (transfers excluded)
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
  notice: {
    color: colors.amber,
    backgroundColor: 'rgba(251,191,36,0.1)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    fontSize: 12,
  },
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
