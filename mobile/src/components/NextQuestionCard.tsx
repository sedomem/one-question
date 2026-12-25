import { StyleSheet, View } from 'react-native';

import { useCountdown } from '@/hooks/data';
import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Card, Txt } from './ui';

const HOURS = Array.from({ length: 24 }, (_, i) => i);

/** Countdown to the next question. The row of dots is the day: passed hours are filled, the current one glows. */
export function NextQuestionCard() {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const { ms, text } = useCountdown();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const time = new Date(Math.round((Date.now() + ms) / 60000) * 60000).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US', {
    hour: lang === 'tr' ? '2-digit' : 'numeric', // 03:00, 7:00 PM
    minute: '2-digit',
  });
  const now = 23 - Math.min(23, h);

  return (
    <Card accessible accessibilityLabel={`${f(d.features.nextLabel, { h, m })}. ${f(d.features.nextAt, { time })}`} style={{ gap: space(4) }}>
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Txt v="h3">{d.features.nextTitle}</Txt>
          <Txt v="small" tone="text2">
            {f(d.features.nextAt, { time })}
          </Txt>
        </View>
        <Txt v="hero" style={{ fontVariant: ['tabular-nums'] }}>
          {text}
        </Txt>
      </View>
      <View style={styles.dots}>
        {HOURS.map((i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i === now ? colors.accent : i < now ? colors.primary : colors.surface2 }]} />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(3) },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
