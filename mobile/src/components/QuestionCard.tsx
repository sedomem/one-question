import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';

import { useCountdown } from '@/hooks/data';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/date';
import type { Question } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

import { Glow } from './Glow';
import { Card, Txt } from './ui';

export function Countdown() {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { text } = useCountdown();
  return (
    <View
      accessible
      accessibilityLabel={`${d.today.nextIn} ${text}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
      <Ionicons name="time-outline" size={14} color={colors.text3} />
      <Txt v="small" tone="text3">
        {d.today.nextIn}
      </Txt>
      <Txt v="small" tone="text2" style={{ fontVariant: ['tabular-nums'], fontWeight: '700' }}>
        {text}
      </Txt>
    </View>
  );
}

export function QuestionCard({ question, label, showCountdown = true }: { question: Question; label?: string; showCountdown?: boolean }) {
  const { d, lang, loc } = useI18n();
  const { colors, isDark } = useTheme();
  const sp = question.sponsor;
  return (
    <View>
      <Glow opacity={isDark ? 0.32 : 0.18} id={`glow-${question.id}`} />
    <Card style={{ gap: space(4), padding: space(6), borderColor: colors.primary + '44' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt v="tiny" tone="primary" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
          {label ?? d.today.label}
        </Txt>
        <Txt v="tiny" tone="text3">
          {formatDay(question.id, lang)}
        </Txt>
      </View>
      <Txt v="display" accessibilityRole="header">
        {loc(question.text)}
      </Txt>
      {sp?.name ? (
        <Pressable
          disabled={!sp.url}
          onPress={() => sp.url && WebBrowser.openBrowserAsync(sp.url)}
          accessibilityRole={sp.url ? 'link' : 'text'}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space(2),
            alignSelf: 'flex-start',
            paddingHorizontal: space(3),
            paddingVertical: space(1),
            borderRadius: radius.pill,
            backgroundColor: colors.surface2,
          }}>
          {sp.logoUrl ? <Image source={{ uri: sp.logoUrl }} style={{ width: 18, height: 18, borderRadius: 4 }} contentFit="contain" /> : null}
          <Txt v="small" tone="text2">
            {d.today.sponsoredBy} <Txt v="small">{sp.name}</Txt>
          </Txt>
        </Pressable>
      ) : null}
      {showCountdown ? <Countdown /> : null}
    </Card>
    </View>
  );
}
