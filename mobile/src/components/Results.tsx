import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import type { OptionId, Question, Stats } from '@/lib/types';
import { space, useTheme } from '@/theme';

import { DiscoverButton } from '@/components/DiscoverButton';

import { ResultBars } from './ResultBars';
import { ShareSheet } from './ShareSheet';
import { Button, Card, Txt } from './ui';

/** Mirrors worker util.sanitizeKey/cityKey: stats.byCity keys are `${CC}|${city}` with . / ` \ and control chars stripped. */
const sanitizeKey = (raw: string) => {
  const s = raw
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[./`\\\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return /^__.*__$/.test(s) ? s.replace(/^_+|_+$/g, '') : s;
};
export const cityKey = (cc: string, city: string) => `${sanitizeKey(cc).toUpperCase()}|${sanitizeKey(city) || 'Unknown'}`;

function Block({
  title,
  subtitle,
  children,
  delay,
  highlight,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  delay: number;
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={ZoomIn.delay(delay).springify().damping(16)}>
      <Card style={{ gap: space(3), borderColor: highlight ? colors.primary + '88' : colors.border, borderWidth: highlight ? 2 : 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt v="h3" style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </Txt>
          {subtitle ? (
            <Txt v="small" tone="text3">
              {subtitle}
            </Txt>
          ) : null}
        </View>
        {children}
      </Card>
    </Animated.View>
  );
}

export function Results({
  question,
  stats,
  country,
  city,
  myOption,
}: {
  question: Question;
  stats: Stats;
  country?: string;
  city?: string;
  myOption?: OptionId;
  /** True only right after a fresh answer. */
  animate?: boolean;
}) {
  const { d, f, lang, loc } = useI18n();
  const { colors } = useTheme();
  const [shareOpen, setShareOpen] = useState(false);
  const opts = question.options ?? [];
  const votes = (n: number) => f(d.reveal.votes, { n: n.toLocaleString() });
  const cBucket = country ? stats.byCountry?.[country] : undefined;
  const cityB = country && city ? stats.byCity?.[cityKey(country, city)] : undefined;

  return (
    <View style={{ gap: space(3) }}>
      {question.aiSummary ? (
        <Card>
          <Txt tone="text2">{loc(question.aiSummary)}</Txt>
        </Card>
      ) : null}
      <Block title={`🌍 ${d.reveal.world}`} subtitle={votes(stats.total)} delay={0}>
        {opts.length ? (
          <ResultBars options={opts} bucket={{ total: stats.total, ...stats.byOption }} myOption={myOption} />
        ) : (
          <Txt tone="text2">{f(d.today.participation, { n: stats.total, c: Object.keys(stats.byCountry ?? {}).length })}</Txt>
        )}
      </Block>
      {opts.length && cBucket?.total ? (
        <Block title={`${flag(country)} ${d.reveal.yourCountry} · ${countryName(country, lang)}`} subtitle={votes(cBucket.total)} delay={150} highlight>
          <ResultBars options={opts} bucket={cBucket} myOption={myOption} />
        </Block>
      ) : null}
      {opts.length && city ? (
        <Block title={`📍 ${d.reveal.yourCity} · ${city}`} subtitle={cityB && cityB.total >= 5 ? votes(cityB.total) : undefined} delay={300}>
          {cityB && cityB.total >= 5 ? (
            <ResultBars options={opts} bucket={cityB} myOption={myOption} />
          ) : (
            <Txt v="small" tone="text3">
              {d.reveal.cityHidden}
            </Txt>
          )}
        </Block>
      ) : null}
      <Button
        kind="secondary"
        title={d.reveal.share}
        icon={<Ionicons name="share-social-outline" size={18} color={colors.text} />}
        onPress={() => setShareOpen(true)}
      />
      <DiscoverButton questionId={question.id} />
      <ShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        question={question}
        stats={stats}
        country={country}
        myOption={myOption}
      />
    </View>
  );
}
