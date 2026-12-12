import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';

import { Card, SectionTitle, Skeleton, Txt } from '@/components/ui';
import { type HistoryItem, HISTORY_SIZE, type Report } from '@/hooks/report';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/date';
import { space, useTheme } from '@/theme';

const PREVIEW = 5;

/** Weekly summary + history vs. world + category counts, all derived from the user's own answers. */
export function ReportCards({
  report,
  loading,
  failed,
  streak,
  bestStreak,
}: {
  report?: Report;
  loading: boolean;
  failed: boolean;
  streak: number;
  bestStreak: number;
}) {
  const { d } = useI18n();
  if (!report) {
    return loading ? (
      <Card style={{ gap: space(3) }}>
        <Skeleton h={20} w="50%" />
        <Skeleton h={36} r={12} />
      </Card>
    ) : failed ? (
      <Card>
        <Txt tone="text2">{d.report.loadError}</Txt>
      </Card>
    ) : null;
  }
  return (
    <>
      <WeeklyCard report={report} streak={streak} bestStreak={bestStreak} />
      <HistoryCard report={report} />
      {report.categories.length ? <CategoryCard report={report} /> : null}
    </>
  );
}

function WeeklyCard({ report, streak, bestStreak }: { report: Report; streak: number; bestStreak: number }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle style={{ marginBottom: 0 }}>{d.report.weekTitle}</SectionTitle>
      <Txt v="h3" accessibilityRole="header">
        {f(d.report.weekAnswered, { n: report.weekCount })}
      </Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {report.weekDays.map((day, i) => {
          const done = report.weekDone[i];
          const upcoming = i > report.todayIndex;
          const state = done ? d.report.weekDayDone : upcoming ? d.report.weekDayUpcoming : d.report.weekDayMissed;
          return (
            <View key={day} accessible accessibilityLabel={`${d.report.weekDaysLong[i]}: ${state}`} style={{ alignItems: 'center', gap: 4 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? colors.success : colors.surface2,
                  borderWidth: i === report.todayIndex ? 2 : 1,
                  borderColor: i === report.todayIndex ? colors.primary : done ? colors.success : colors.border,
                }}>
                {done ? <Ionicons name="checkmark" size={18} color={colors.onPrimary} /> : null}
              </View>
              <Txt v="tiny" tone={i === report.todayIndex ? 'primary' : 'text3'}>
                {d.report.weekDays[i]}
              </Txt>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: space(4) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${d.report.weekStreak}: ${streak}`}>
          <Ionicons name="flame" size={18} color={colors.accent} />
          <Txt v="small" tone="text2">
            {d.report.weekStreak} · {streak}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${d.report.weekBest}: ${bestStreak}`}>
          <Ionicons name="trophy-outline" size={18} color={colors.text3} />
          <Txt v="small" tone="text2">
            {d.report.weekBest} · {bestStreak}
          </Txt>
        </View>
      </View>
    </Card>
  );
}

function HistoryCard({ report }: { report: Report }) {
  const { d, f, lang, loc } = useI18n();
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  const items = all ? report.history : report.history.slice(0, PREVIEW);
  const pickText = (h: HistoryItem) => {
    const o = h.question?.options?.find((x) => x.id === h.pick);
    return (o ? loc(o) : '') || h.pick.toUpperCase();
  };
  const pctMatch = report.matchTotal ? Math.round((report.matchCount / report.matchTotal) * 100) : 0;
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle style={{ marginBottom: 0 }}>{d.report.historyTitle}</SectionTitle>
      {report.matchTotal > 0 ? (
        <View accessible accessibilityLabel={`${d.report.trendTitle}. ${f(d.report.trend, { total: report.matchTotal, n: report.matchCount, p: pctMatch })}`} style={{ gap: space(2) }}>
          <Txt v="small" tone="text2">
            {f(d.report.trend, { total: report.matchTotal, n: report.matchCount, p: pctMatch })}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'wrap' }} importantForAccessibility="no-hide-descendants">
            {[...report.history]
              .filter((h) => h.matched !== null)
              .reverse()
              .map((h) => (
                <View
                  key={h.day}
                  style={{ width: 8, height: 14, borderRadius: 3, backgroundColor: h.matched ? colors.primary : colors.text3 + '66' }}
                />
              ))}
          </View>
        </View>
      ) : null}
      {items.length === 0 ? <Txt tone="text2">{d.report.historyEmpty}</Txt> : null}
      {items.map((h) => {
        const line =
          h.pct === null
            ? f(d.report.historyNoStats, { pick: pickText(h) })
            : f(d.report.historyLine, { pick: pickText(h), pct: h.pct });
        const q = h.question ? loc(h.question.text) : '';
        return (
          <View key={h.day} accessible accessibilityLabel={`${formatDay(h.day, lang)}. ${q}. ${line}`} style={{ gap: 2 }}>
            <Txt v="tiny" tone="primary">
              {formatDay(h.day, lang)}
            </Txt>
            {q ? (
              <Txt v="small" tone="text3" numberOfLines={2}>
                {q}
              </Txt>
            ) : null}
            <Txt tone="text">{line}</Txt>
          </View>
        );
      })}
      {report.history.length > PREVIEW ? (
        <Txt
          v="small"
          tone="primary"
          accessibilityRole="button"
          onPress={() => setAll((v) => !v)}
          style={{ paddingVertical: space(2) }}>
          {all ? d.report.historyLess : d.report.historyMore}
        </Txt>
      ) : null}
    </Card>
  );
}

function CategoryCard({ report }: { report: Report }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const max = report.categories[0]?.count ?? 1;
  const shown = report.categories.slice(0, 6);
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle style={{ marginBottom: 0 }}>{d.report.categoryTitle}</SectionTitle>
      {shown.map((c) => (
        <View key={c.name} accessible accessibilityLabel={f(d.report.categoryItem, { name: c.name, n: c.count })} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt v="small" numberOfLines={1} style={{ flex: 1 }}>
              {c.name}
            </Txt>
            <Txt v="small" tone="text2">
              {c.count}
            </Txt>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface2 }}>
            <View style={{ height: 6, borderRadius: 3, width: `${Math.round((c.count / max) * 100)}%`, backgroundColor: colors.primary }} />
          </View>
        </View>
      ))}
      <Txt v="tiny" tone="text3">
        {f(d.report.categoryHint, { n: Math.min(HISTORY_SIZE, report.history.length) })}
      </Txt>
    </Card>
  );
}
