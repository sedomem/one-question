import { useState } from 'react';
import { View } from 'react-native';

import { Card, SectionTitle, Skeleton, Txt } from '@/components/ui';
import { type HistoryItem, HISTORY_SIZE, type Report } from '@/hooks/report';
import { useI18n } from '@/i18n';
import { groupCategories } from '@/lib/categories';
import { formatDay } from '@/lib/date';
import { space, useTheme } from '@/theme';

const PREVIEW = 5;

/** History vs. world + category counts, all derived from the user's own answers. The week lives in PersonaCard. */
export function ReportCards({
  report,
  loading,
  failed,
}: {
  report?: Report;
  loading: boolean;
  failed: boolean;
  /** No longer shown here (the streak card above and PersonaCard cover them); callers can drop these. */
  streak?: number;
  bestStreak?: number;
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
      <HistoryCard report={report} />
      {report.categories.length ? <CategoryCard report={report} /> : null}
    </>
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
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const shown = groupCategories(report.categories, lang).slice(0, 6);
  const max = shown[0]?.count ?? 1;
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
