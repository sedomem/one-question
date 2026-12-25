import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import type { OptionId, Question, Stats } from '@/lib/types';
import { isLow } from '@/lib/votes';
import { track } from '@/services/events';
import { space, useTheme } from '@/theme';

import { DiscoverButton } from '@/components/DiscoverButton';

import { ResultBars } from './ResultBars';
import { Arrive, useStage } from './reveal/stage';
import { useLanding, WorldReveal } from './reveal/WorldReveal';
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
  highlight,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  return (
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
  );
}

/**
 * Results of one question. `animate` plays the reveal once and is read only when the component mounts:
 * pass true right after a fresh answer, leave it out everywhere else and the results are drawn finished.
 */
export function Results({
  question,
  stats,
  country,
  city,
  myOption,
  animate,
  afterWorld,
}: {
  question: Question;
  stats: Stats;
  country?: string;
  city?: string;
  myOption?: OptionId;
  animate?: boolean;
  /** Placed directly under the world result, e.g. the quote of the day. */
  afterWorld?: ReactNode;
}) {
  const { d, f, lang, loc } = useI18n();
  const { colors } = useTheme();
  const [shareOpen, setShareOpen] = useState(false);
  const opts = question.options ?? [];
  const votes = (n: number) => f(isLow(n) ? d.result.people : d.reveal.votes, { n: n.toLocaleString() });
  const cBucket = country ? stats.byCountry?.[country] : undefined;
  const cityB = country && city ? stats.byCity?.[cityKey(country, city)] : undefined;
  const world = { total: stats.total, ...stats.byOption };

  const reduced = useReducedMotion();
  const [fresh] = useState(() => !!animate && !!myOption && opts.length > 0);
  const land = useLanding(fresh, reduced, question, world, myOption);
  const reveal = useStage(fresh && !reduced, land);
  // With a single answer in the world the country and city cards would only repeat it.
  const places = opts.length > 0 && stats.total > 1;

  return (
    <View style={{ gap: space(3) }}>
      {question.aiSummary ? (
        <Card>
          <Txt tone="text2">{loc(question.aiSummary)}</Txt>
        </Card>
      ) : null}
      <Block title={`🌍 ${d.reveal.world}`} subtitle={votes(stats.total)}>
        {opts.length && myOption ? (
          <WorldReveal question={question} bucket={world} myOption={myOption} reveal={reveal} />
        ) : opts.length ? (
          <ResultBars options={opts} bucket={world} />
        ) : (
          <Txt tone="text2">{f(d.today.participation, { n: stats.total, c: Object.keys(stats.byCountry ?? {}).length })}</Txt>
        )}
      </Block>
      {afterWorld}
      <Arrive stage={reveal.stage} style={{ gap: space(3) }}>
        {places && cBucket?.total ? (
          <Block title={`${flag(country)} ${d.reveal.yourCountry} · ${countryName(country, lang)}`} subtitle={votes(cBucket.total)} highlight>
            {cBucket.total === 1 && myOption && cBucket[myOption] ? (
              <Txt tone="text2">{d.result.countryFirst}</Txt>
            ) : (
              <ResultBars options={opts} bucket={cBucket} myOption={myOption} />
            )}
          </Block>
        ) : null}
        {places && city ? (
          <Block title={`📍 ${d.reveal.yourCity} · ${city}`} subtitle={cityB && cityB.total >= 5 ? votes(cityB.total) : undefined}>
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
          onPress={() => {
            track('share_open');
            setShareOpen(true);
          }}
        />
        <DiscoverButton questionId={question.id} />
      </Arrive>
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
