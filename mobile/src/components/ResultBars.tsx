import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useI18n } from '@/i18n';
import type { Bucket, OptionId, QuestionOption } from '@/lib/types';
import { isLow, pct, pctText } from '@/lib/votes';
import { optionColors, radius, space, useTheme } from '@/theme';

import { People } from './reveal/People';
import { Arrive, Fill, MyDot, MY_DOT, Recede, type Stage } from './reveal/stage';
import { Txt } from './ui';

export { pct };

/**
 * One row per option: name and number above, a lane below.
 * From LOW_VOTES answers on the lane is a percentage bar; under it, one dot per person.
 */
export function ResultBars({
  options,
  bucket,
  myOption,
  compact,
  stage,
}: {
  options: QuestionOption[];
  bucket?: Partial<Bucket>;
  myOption?: OptionId;
  compact?: boolean;
  /** Only the world result right after answering; everything else is drawn finished. */
  stage?: Stage;
}) {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const total = bucket?.total ?? 0;
  const low = isLow(total);
  return (
    <View style={{ gap: compact ? space(1.5) : space(2) }}>
      {options.map((o) => {
        const label = o[lang] || o.en;
        const n = bucket?.[o.id] ?? 0;
        const p = pct(n, total);
        const color = optionColors[o.id];
        const mine = o.id === myOption;
        const value = !low ? pctText(p, lang) : n ? f(d.result.people, { n }) : d.result.nobody;
        return (
          <Recede key={o.id} stage={stage} mine={mine}>
            <View
              accessible
              accessibilityLabel={`${label}: ${value}${mine ? `, ${d.reveal.yourAnswer}` : ''}`}
              style={[styles.row, { backgroundColor: colors.surface2, borderColor: mine ? color : 'transparent' }]}>
              <View style={styles.head}>
                <Txt style={{ flex: 1, fontWeight: mine ? '800' : '500' }}>{label}</Txt>
                {mine ? <Ionicons name="checkmark-circle" size={18} color={color} /> : null}
                <Arrive stage={stage} on="open">
                  <Txt
                    v={low ? 'small' : 'h3'}
                    tone={low && !n ? 'text3' : 'text'}
                    style={{ fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'right' }}>
                    {value}
                  </Txt>
                </Arrive>
              </View>
              {low && !n && !stage ? null : low ? ( // while the reveal runs every row keeps its lane, so an empty one gives nothing away
                <People count={n} color={color} ring={colors.text} mine={mine && n > 0} stage={stage} />
              ) : (
                <View style={styles.lane}>
                  <View style={[styles.track, { backgroundColor: colors.border }]}>
                    <Fill stage={stage} value={p} color={color} />
                  </View>
                  {mine ? (
                    <View style={styles.rail}>
                      <MyDot stage={stage} color={color} ring={colors.text} style={{ left: `${p}%` }} />
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          </Recede>
        );
      })}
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
  row: { borderRadius: radius.control, borderWidth: 2, paddingHorizontal: space(3), paddingVertical: space(2.5), gap: space(2) },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  lane: { height: MY_DOT, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  // The dot travels inside the lane: at 0% and at 100% it still sits fully on the track.
  rail: { position: 'absolute', left: 0, right: MY_DOT, top: 0, bottom: 0 },
  stack: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', flex: 1 },
});
