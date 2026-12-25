import { View } from 'react-native';

import { useI18n } from '@/i18n';
import type { Bucket, QuestionOption } from '@/lib/types';
import { isLow, pct, pctText } from '@/lib/votes';
import { space } from '@/theme';

import { Crowd } from './reveal/People';
import { StackedBar } from './ResultBars';
import { Txt } from './ui';

export const MIN_BUCKET = 5;

/** Rows of label + stacked option bar (dots under LOW_VOTES, participation bar for text questions). Hides buckets < 5. */
export function Breakdown({
  rows,
  options,
  emptyText,
}: {
  rows: { key: string; label: string; bucket: Bucket }[];
  options: QuestionOption[];
  emptyText: string;
}) {
  const { d, f, lang } = useI18n();
  const visible = rows.filter((r) => (r.bucket?.total ?? 0) >= MIN_BUCKET);
  if (!visible.length) {
    return (
      <Txt v="small" tone="text3">
        {emptyText}
      </Txt>
    );
  }
  const max = Math.max(...visible.map((r) => r.bucket.total));
  return (
    <View style={{ gap: space(3) }}>
      {visible.map((r) => {
        const lead = options.reduce<QuestionOption | undefined>((b, o) => ((r.bucket[o.id] ?? 0) > (b ? r.bucket[b.id] ?? 0 : 0) ? o : b), undefined);
        const low = isLow(r.bucket.total);
        const spoken = low
          ? options.filter((o) => r.bucket[o.id]).map((o) => `, ${o[lang] || o.en} ${r.bucket[o.id]}`).join('')
          : lead
            ? `, ${lead[lang] || lead.en} ${pctText(pct(r.bucket[lead.id], r.bucket.total), lang)}`
            : '';
        return (
          <View
            key={r.key}
            accessible
            accessibilityLabel={`${r.label}: ${f(d.world.answers, { n: r.bucket.total })}${spoken}`}
            style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt v="small" style={{ flex: 1 }} numberOfLines={1}>
                {r.label}
              </Txt>
              <Txt v="small" tone="text3">
                {f(d.world.answers, { n: r.bucket.total.toLocaleString() })}
              </Txt>
            </View>
            {options.length && low ? (
              <Crowd bucket={r.bucket} options={options} />
            ) : options.length ? (
              <StackedBar bucket={r.bucket} options={options} />
            ) : (
              <StackedBar bucket={{ total: max, a: r.bucket.total }} options={[{ id: 'a', tr: '', en: '' }]} />
            )}
          </View>
        );
      })}
    </View>
  );
}
