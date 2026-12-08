import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import type { Bucket, OptionId, QuestionOption } from '@/lib/types';
import { optionColors, radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

export const pct = (n: number | undefined, total: number) => (total > 0 ? Math.round(((n ?? 0) / total) * 100) : 0);

function useCountUp(target: number, delay: number, duration = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const t = setTimeout(() => {
      const step = (ts: number) => {
        if (!start) start = ts;
        const p = Math.min(1, (ts - start) / duration);
        setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [target, delay, duration]);
  return v;
}

function Bar({ label, value, color, mine, delay }: { label: string; value: number; color: string; mine: boolean; delay: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(delay, withTiming(value, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [value, delay, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  const shown = useCountUp(value, delay);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}%`}
      style={[styles.bar, { backgroundColor: colors.surface2, borderColor: mine ? color : 'transparent' }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color + (mine ? '70' : '45') }, fill]} />
      <View style={styles.barRow}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Txt style={{ flex: 1, fontWeight: mine ? '800' : '500' }} numberOfLines={2}>
          {label}
        </Txt>
        {mine ? <Ionicons name="checkmark-circle" size={18} color={color} /> : null}
        <Txt v="h3" style={{ fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' }}>
          {shown}%
        </Txt>
      </View>
    </View>
  );
}

export function ResultBars({
  options,
  bucket,
  myOption,
  compact,
}: {
  options: QuestionOption[];
  bucket?: Partial<Bucket>;
  myOption?: OptionId;
  compact?: boolean;
}) {
  const { lang } = useI18n();
  const total = bucket?.total ?? 0;
  return (
    <View style={{ gap: compact ? space(1.5) : space(2) }}>
      {options.map((o, i) => (
        <Bar
          key={o.id}
          label={o[lang] || o.en}
          value={pct(bucket?.[o.id], total)}
          color={optionColors[o.id]}
          mine={o.id === myOption}
          delay={i * 80}
        />
      ))}
    </View>
  );
}

/** Compact stacked bar for breakdown rows (gender, age, cities). */
export function StackedBar({ bucket, options }: { bucket: Partial<Bucket>; options: QuestionOption[] }) {
  const { colors } = useTheme();
  const total = bucket.total ?? 0;
  return (
    <View style={[styles.stack, { backgroundColor: colors.surface2 }]}>
      {options.map((o) => {
        const p = pct(bucket[o.id], total);
        return p > 0 ? <View key={o.id} style={{ width: `${p}%`, backgroundColor: optionColors[o.id] }} /> : null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  bar: { minHeight: 52, borderRadius: radius.control, overflow: 'hidden', justifyContent: 'center', borderWidth: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(3), paddingVertical: space(2), gap: space(2) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stack: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', flex: 1 },
});
