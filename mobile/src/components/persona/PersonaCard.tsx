import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, SectionTitle, Skeleton, Txt } from '@/components/ui';
import { fetchStatsMany } from '@/hooks/data';
import { loadReport, type Report } from '@/hooks/report';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { utcDate } from '@/lib/date';
import { computePersona, PERSONA_MIN_ANSWERS, summarizeWeek, type WeekSummary, WORLD_TYPES } from '@/lib/persona';
import { track } from '@/services/events';
import { radius, space, useTheme } from '@/theme';

import { PersonaEmblem } from './PersonaEmblem';
import { PersonaShareSheet } from './PersonaShareSheet';

async function loadPersona(uid: string, refreshKey: unknown) {
  const report = await loadReport(uid, refreshKey);
  // Without results the type would be a wrong one: try again here and let a second failure show the retry button.
  return { report, stats: report.stats ?? (await fetchStatsMany(report.history.map((h) => h.day))) };
}

/** Question type (progress until 7 answers) and this week, both computed on the device from the user's own answers. */
export function PersonaCard({ uid, refreshKey }: { uid: string; refreshKey: unknown }) {
  const { d, f, errorText } = useI18n();
  const { colors } = useTheme();
  const { data, error, loading, reload } = useAsync(() => loadPersona(uid, refreshKey), [uid, refreshKey]);
  const [sharing, setSharing] = useState(false);
  const t = d.features;

  const result = useMemo(() => {
    if (!data) return null;
    const answers = data.report.history.map((h) => ({ day: h.day, optionId: h.pick, category: h.question?.category }));
    return {
      persona: computePersona(answers, data.stats, utcDate()),
      week: summarizeWeek(answers, data.stats, data.report.weekDays),
    };
  }, [data]);
  const type = result?.persona.type ?? null;

  useEffect(() => {
    if (type) track('persona_view');
  }, [type]);

  if (!data || !result) {
    return error && !loading ? (
      <Card style={{ gap: space(3) }}>
        <Txt tone="text2">{errorText(error)}</Txt>
        <Button kind="secondary" title={d.common.retry} onPress={reload} />
      </Card>
    ) : (
      <Card style={{ gap: space(3) }} accessibilityLabel={d.common.loading}>
        <Skeleton h={14} w="35%" />
        <Skeleton h={72} r={12} />
        <Skeleton h={32} r={16} />
      </Card>
    );
  }

  const { persona, week } = result;
  const detail =
    type && WORLD_TYPES.includes(type)
      ? f(t.personaSame, { a: persona.sameDays, b: persona.comparedDays })
      : f(t.personaBasis, { n: persona.answered });

  return (
    <Card style={{ gap: space(4) }}>
      {type ? (
        <View style={{ gap: space(3) }}>
          <View style={styles.head}>
            <View style={[styles.emblem, { backgroundColor: colors.surface2 }]}>
              <PersonaEmblem type={type} size={84} crowd={colors.primary} me={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <SectionTitle style={{ marginBottom: 0 }}>{t.personaTitle}</SectionTitle>
              <Txt v="hero" accessibilityRole="header">
                {t.personaTypes[type].name}
              </Txt>
              <Txt v="small" tone="text2">
                {detail}
              </Txt>
            </View>
          </View>
          <Txt>{t.personaTypes[type].line}</Txt>
          <Button
            kind="secondary"
            title={t.personaShare}
            icon={<Ionicons name="share-social-outline" size={18} color={colors.text} />}
            onPress={() => setSharing(true)}
          />
          <Txt v="small" tone="text2" style={{ textAlign: 'center' }}>
            {t.personaForFun}
          </Txt>
          <PersonaShareSheet visible={sharing} onClose={() => setSharing(false)} type={type} detail={detail} />
        </View>
      ) : (
        <Progress answered={persona.answered} />
      )}
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <Week report={data.report} week={week} />
    </Card>
  );
}

function Progress({ answered }: { answered: number }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <SectionTitle style={{ marginBottom: 0 }}>{d.features.personaTitle}</SectionTitle>
        <Txt v="small" tone="text2" style={{ fontVariant: ['tabular-nums'] }}>
          {answered}/{PERSONA_MIN_ANSWERS}
        </Txt>
      </View>
      <Txt v="h3" accessibilityRole="header">
        {f(d.features.personaProgress, { n: PERSONA_MIN_ANSWERS - answered })}
      </Txt>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        {Array.from({ length: PERSONA_MIN_ANSWERS }, (_, i) => (
          <View key={i} style={[styles.step, { backgroundColor: i < answered ? colors.accent : colors.surface2 }]} />
        ))}
      </View>
      <Txt v="small" tone="text2">
        {d.features.personaProgressBody}
      </Txt>
    </View>
  );
}

function Week({ report, week }: { report: Report; week: WeekSummary }) {
  const { d, f, loc } = useI18n();
  const { colors } = useTheme();
  const t = d.features;
  const { rarest } = week;
  const rarestText = rarest && loc(report.history.find((h) => h.day === rarest.day)?.question?.options?.find((o) => o.id === rarest.optionId));
  const counts = [week.same ? f(t.weekSame, { n: week.same }) : '', week.different ? f(t.weekDifferent, { n: week.different }) : ''].filter(Boolean);
  return (
    <View style={{ gap: space(3) }}>
      <SectionTitle style={{ marginBottom: 0 }}>{d.report.weekTitle}</SectionTitle>
      <Txt v="h3">{f(d.report.weekAnswered, { n: report.weekCount })}</Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {report.weekDays.map((day, i) => {
          const done = report.weekDone[i];
          const isToday = i === report.todayIndex;
          const state = done ? d.report.weekDayDone : i > report.todayIndex ? d.report.weekDayUpcoming : d.report.weekDayMissed;
          return (
            <View key={day} accessible accessibilityLabel={`${d.report.weekDaysLong[i]}: ${state}`} style={{ alignItems: 'center', gap: 4 }}>
              <View
                style={[
                  styles.day,
                  {
                    backgroundColor: done ? colors.success : colors.surface2,
                    borderWidth: isToday ? 2 : 1,
                    borderColor: isToday ? colors.primary : done ? colors.success : colors.border,
                  },
                ]}>
                {done ? <Ionicons name="checkmark" size={18} color={colors.onPrimary} /> : null}
              </View>
              <Txt v="tiny" tone={isToday ? 'primary' : 'text3'}>
                {d.report.weekDays[i]}
              </Txt>
            </View>
          );
        })}
      </View>
      {counts.length ? (
        <Txt v="small" tone="text2">
          {counts.join(' · ')}
        </Txt>
      ) : null}
      {rarestText ? (
        <Txt v="small" tone="text2">
          {f(t.weekRarest, { pick: rarestText })}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  emblem: { width: 96, height: 96, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  step: { flex: 1, height: 12, borderRadius: 6 },
  day: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
