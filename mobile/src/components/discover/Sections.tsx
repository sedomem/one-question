import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Crowd } from '@/components/reveal/People';
import { ResultBars, StackedBar } from '@/components/ResultBars';
import { Card, SectionTitle, Txt } from '@/components/ui';
import type { DiscoverData } from '@/hooks/discover';
import { useI18n } from '@/i18n';
import { countryName } from '@/lib/countries';
import type { Bucket, OptionId, QuestionOption } from '@/lib/types';
import { countOf, headCount, isLow, pctText } from '@/lib/votes';
import { optionColors, space } from '@/theme';

import { signed } from '../Compare';

type Props = { data: DiscoverData; options: QuestionOption[] };

const toBucket = (rows: { id: OptionId; pct: number }[], low: boolean, total: number): Partial<Bucket> => {
  const b: Partial<Bucket> = { total: low ? total : 100 };
  rows.forEach((r) => (b[r.id] = low ? headCount(r.pct, total) : r.pct));
  return b;
};

export function WorldAnswers({ data, options }: Props) {
  const { d, f } = useI18n();
  const bucket: Partial<Bucket> = { total: data.total };
  data.options.forEach((o) => (bucket[o.id] = o.count));
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle>{d.discover.sWorld}</SectionTitle>
      <Txt tone="text2">{f(d.discover.votes, { n: data.total.toLocaleString() })}</Txt>
      <ResultBars options={options} bucket={bucket} myOption={data.mine?.optionId} />
    </Card>
  );
}

export function MineVsWorld({ data, options }: Props) {
  const { d, f, lang } = useI18n();
  const { me } = useAuth();
  const mine = data.mine;
  const countryTotal = data.countries.find((c) => c.code === me?.country?.toUpperCase())?.total;
  // Under LOW_VOTES: "4 of 6" instead of 67%.
  const share = (p: number, total = Infinity) =>
    isLow(total) ? f(d.result.ofPeople, { n: total, same: countOf(headCount(p, total), lang) }) : pctText(Math.round(p), lang);
  const opt = options.find((o) => o.id === mine?.optionId);
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle>{d.discover.sMine}</SectionTitle>
      {!mine || !opt ? (
        <Txt tone="text2">{d.discover.mineHint}</Txt>
      ) : (
        <>
          <Txt tone="text2">{d.discover.yourAnswer}</Txt>
          <Txt v="title" style={{ color: optionColors[opt.id] }}>
            {opt[lang] || opt.en}
          </Txt>
          <View style={{ flexDirection: 'row', gap: space(3) }}>
            <Stat label={d.discover.worldShare} value={share(mine.worldPct, data.total)} />
            <Stat label={d.discover.countryShare} value={mine.countryPct == null ? '–' : share(mine.countryPct, countryTotal)} />
          </View>
          {mine.countryPct == null ? (
            <Txt v="small" tone="text3">
              {d.discover.countryHidden}
            </Txt>
          ) : null}
        </>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, gap: 2 }}>
      <Txt v="tiny" tone="text3">
        {label}
      </Txt>
      <Txt v="hero" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Txt>
    </View>
  );
}

export function MostDifferent({ data, options }: Props) {
  const { d, f, lang } = useI18n();
  // A gap in points means nothing until both sides are large enough for percentages.
  const rows = isLow(data.total) ? [] : data.mostDifferent.filter((r) => !isLow(r.total));
  return (
    <Card style={{ gap: space(2) }}>
      <SectionTitle>{d.discover.sDiff}</SectionTitle>
      {rows.length ? (
        <>
          {rows.map((r) => {
            const o = options.find((x) => x.id === r.optionId);
            const pts = f(d.discover.pts, { n: signed(r.diff) });
            return (
              <View
                key={r.country}
                accessible
                accessibilityLabel={`${countryName(r.country, lang)}, ${o?.[lang] || o?.en || ''}, ${f(d.discover.ptsA11y, { n: signed(r.diff) })}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 }}>
                <Txt style={{ flex: 1 }} numberOfLines={1}>
                  {countryName(r.country, lang)}
                </Txt>
                <Txt v="small" tone="text2" numberOfLines={1} style={{ flexShrink: 1, color: optionColors[r.optionId] }}>
                  {o?.[lang] || o?.en}
                </Txt>
                <Txt v="h3" style={{ minWidth: 64, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                  {pts}
                </Txt>
              </View>
            );
          })}
          <Txt v="small" tone="text3">
            {d.discover.diffNote}
          </Txt>
        </>
      ) : (
        <Txt tone="text2">{d.discover.empty}</Txt>
      )}
    </Card>
  );
}

export function AgeGroups({ data, options }: Props) {
  const { d, f, lang } = useI18n();
  const g = (s: string) => s.replace('-', '–');
  const low = (group: string) => isLow(data.ages.find((a) => a.group === group)?.total ?? 0);
  const gap = data.ageGap && !low(data.ageGap.a) && !low(data.ageGap.b) ? data.ageGap : null;
  const gapOpt = options.find((o) => o.id === gap?.optionId);
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle>{d.discover.sAges}</SectionTitle>
      {data.ages.length ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
            {options.map((o) => (
              <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: optionColors[o.id] }} />
                <Txt v="small" tone="text2">
                  {o[lang] || o.en}
                </Txt>
              </View>
            ))}
          </View>
          {data.ages.map((a) => (
            <View
              key={a.group}
              accessible
              accessibilityLabel={`${g(a.group)}: ${a.options.map((x) => `${options.find((o) => o.id === x.id)?.[lang] ?? x.id} ${isLow(a.total) ? headCount(x.pct, a.total) : pctText(Math.round(x.pct), lang)}`).join(', ')}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 28 }}>
              <Txt v="small" tone="text2" style={{ width: 52 }}>
                {g(a.group)}
              </Txt>
              {isLow(a.total) ? (
                <Crowd bucket={toBucket(a.options, true, a.total)} options={options} />
              ) : (
                <StackedBar bucket={toBucket(a.options, false, a.total)} options={options} />
              )}
            </View>
          ))}
          {gap && gapOpt ? (
            <Txt>
              {f(d.discover.ageGap, { a: g(gap.a), b: g(gap.b), opt: gapOpt[lang] || gapOpt.en, n: Math.round(gap.points) })}
            </Txt>
          ) : null}
          <Txt v="small" tone="text3">
            {d.discover.ageNote}
          </Txt>
        </>
      ) : (
        <Txt tone="text2">{d.discover.ageNone}</Txt>
      )}
    </Card>
  );
}
