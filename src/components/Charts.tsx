import { View, Text } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '../lib/theme';

export function Donut({
  data,
  size = 190,
  stroke = 26,
  center,
}: {
  data: { value: number; color: string }[];
  size?: number;
  stroke?: number;
  center?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  // each slice starts where the ones before it end
  const lens = data.map((d) => (d.value / total) * c);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((s, l) => s + l, 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface2} strokeWidth={stroke} fill="none" />
          {data.map((d, i) => {
            const len = lens[i];
            const gap = data.length > 1 ? 3 : 0;
            return (
              <Circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={d.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-starts[i]}
                strokeLinecap="butt"
              />
            );
          })}
        </G>
      </Svg>
      {center}
    </View>
  );
}

export function Bars({
  data,
  height = 140,
  highlight,
}: {
  data: { label: string; value: number }[];
  height?: number;
  highlight?: number;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: height + 22, gap: 8 }}>
      {data.map((d, i) => {
        const h = Math.max(4, (d.value / max) * height);
        const on = i === (highlight ?? data.length - 1);
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <View
              style={{
                width: '100%',
                height: h,
                borderRadius: 8,
                backgroundColor: on ? colors.accent : colors.surface2,
              }}
            />
            <Text style={{ color: on ? colors.text : colors.textMuted, fontSize: 11, marginTop: 6, fontWeight: '600' }}>
              {d.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function Area({
  values,
  width,
  height = 70,
  color = colors.accent,
}: {
  values: number[];
  width: number;
  height?: number;
  color?: string;
}) {
  if (values.length < 2 || width <= 0) return <View style={{ height }} />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 6 - ((v - min) / (max - min || 1)) * (height - 12)]);
  const line = pts
    .map((p, i) => {
      if (i === 0) return `M${p[0]},${p[1]}`;
      const prev = pts[i - 1];
      const cx = (prev[0] + p[0]) / 2;
      return `C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="a" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`${line} L${width},${height} L0,${height} Z`} fill="url(#a)" />
      <Path d={line} stroke={color} strokeWidth={2.5} fill="none" />
      <Rect x={pts[pts.length - 1][0] - 4} y={pts[pts.length - 1][1] - 4} width={8} height={8} rx={4} fill={color} />
    </Svg>
  );
}
