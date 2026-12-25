import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { type GapData, type ShareFormat, type ShareInput, shareCaptured, useShareContent } from '@/hooks/share';
import { useI18n } from '@/i18n';
import { countryName } from '@/lib/countries';
import { isLow, pct, pctText } from '@/lib/votes';
import { dark, optionColors, space } from '@/theme';

import { Logo } from './Logo';
import { People } from './reveal/People';
import { Txt } from './ui';

export interface ShareCardHandle {
  share: () => Promise<void>;
}

interface ViewProps extends ShareInput {
  format?: ShareFormat;
  gap?: GapData;
}

export const CARD_WIDTH = 1080 / 3;

/** The branded card itself (always dark brand styling, no personal data). Ref = the capturable View. */
export const ShareCardView = forwardRef<any, ViewProps>(function ShareCardView({ format = 'mine', gap, ...input }, ref) {
  const { d, f, lang } = useI18n();
  const { headline, link, world, optName, questionText } = useShareContent(input, format, gap);
  const opts = input.question.options ?? [];
  // Bars: world for world/mine formats (falls back to the legacy bucket).
  const bars = world?.total ? world : input.bucket;
  const total = bars?.total ?? 0;
  const low = isLow(total);
  const mine = format === 'mine' ? input.myOption : undefined;
  const place = gap ? countryName(gap.country, lang) : '';

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.brand}>
        <Logo size={40} />
        <Txt v="h3" style={{ color: dark.text }}>
          One Question
        </Txt>
      </View>
      <Txt v="small" style={{ color: dark.text2, marginTop: space(6) }}>
        {format === 'gap' ? d.sharing.gapTitle : d.today.label}
      </Txt>
      <Txt v="hero" style={{ color: dark.text, marginTop: space(2) }}>
        {questionText}
      </Txt>

      {format === 'gap' && gap ? (
        <View style={{ gap: space(2), marginTop: space(5) }}>
          <View style={styles.legend}>
            <Txt v="tiny" style={{ color: dark.text2 }}>
              {place}
            </Txt>
            <Txt v="tiny" style={{ color: dark.text3 }}>
              {d.sharing.worldLabel}
            </Txt>
          </View>
          {opts.map((o) => {
            const r = gap.rows.find((x) => x.id === o.id);
            if (!r) return null;
            const hot = r.id === gap.top.id;
            return (
              <View key={o.id} style={[styles.gapRow, hot && { borderColor: dark.accent }]}>
                <Txt style={{ color: dark.text, fontWeight: '600' }} numberOfLines={1}>
                  {optName(o.id)}
                </Txt>
                <GapBar value={r.a} color={optionColors[o.id]} />
                <GapBar value={r.b} color={dark.text3} />
              </View>
            );
          })}
        </View>
      ) : total > 0 && opts.length ? (
        <View style={{ gap: space(2), marginTop: space(6) }}>
          {opts.map((o) => {
            const p = pct(bars?.[o.id], total);
            const isMine = o.id === mine;
            const n = bars?.[o.id] ?? 0;
            if (low) {
              return (
                <View key={o.id} style={[styles.crowdRow, isMine && { borderColor: optionColors[o.id] }]}>
                  <View style={styles.crowdHead}>
                    <Txt style={{ color: dark.text, flex: 1, fontWeight: '600' }} numberOfLines={1}>
                      {optName(o.id)}
                    </Txt>
                    <Txt v="small" style={{ color: n ? dark.text : dark.text3 }}>
                      {n ? f(d.result.people, { n }) : d.result.nobody}
                    </Txt>
                  </View>
                  {n ? <People count={n} color={optionColors[o.id]} ring={dark.text} mine={isMine} /> : null}
                </View>
              );
            }
            return (
              <View key={o.id} style={[styles.row, isMine && { borderColor: optionColors[o.id] }]}>
                <View style={[styles.fill, { width: `${p}%`, backgroundColor: optionColors[o.id] + '66' }]} />
                <Txt style={{ color: dark.text, flex: 1, fontWeight: '600' }} numberOfLines={1}>
                  {optName(o.id)}
                </Txt>
                <Txt v="h3" style={{ color: dark.text }}>
                  {pctText(p, lang)}
                </Txt>
              </View>
            );
          })}
          {format === 'world' && !low ? (
            <Txt v="tiny" style={{ color: dark.text3 }}>
              {f(d.sharing.votes, { n: total.toLocaleString() })}
            </Txt>
          ) : null}
        </View>
      ) : null}

      <Txt v="title" style={{ color: dark.accent, marginTop: space(6) }}>
        {headline}
      </Txt>
      <View style={styles.footer}>
        <Txt v="h3" style={{ color: dark.text }}>
          {d.sharing.cta}
        </Txt>
        <Txt v="small" style={{ color: dark.primary }}>
          {link}
        </Txt>
      </View>
    </View>
  );
});

function GapBar({ value, color }: { value: number; color: string }) {
  const { lang } = useI18n();
  const p = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.gapBarRow}>
      <View style={styles.gapTrack}>
        <View style={{ width: `${p}%`, flex: 0, height: '100%', backgroundColor: color, borderRadius: 4 }} />
      </View>
      <Txt v="small" style={{ color: dark.text, minWidth: 36, textAlign: 'right' }}>
        {pctText(p, lang)}
      </Txt>
    </View>
  );
}

/** Off-screen card captured to PNG for sharing (single-tap default: "my answer"). */
export const ShareCard = forwardRef<ShareCardHandle, ViewProps>(function ShareCard(props, ref) {
  const view = useRef<any>(null);
  const { message } = useShareContent(props, props.format ?? 'mine', props.gap);

  useImperativeHandle(ref, () => ({
    share: () => shareCaptured(view, message),
  }));

  return (
    <View style={styles.offscreen} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <ShareCardView ref={view} {...props} />
    </View>
  );
});

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  card: { width: CARD_WIDTH, padding: space(6), backgroundColor: dark.bg, borderRadius: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  row: {
    minHeight: 40,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: dark.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(3),
    gap: space(2),
    borderWidth: 2,
    borderColor: 'transparent',
  },
  crowdRow: { borderRadius: 10, backgroundColor: dark.surface2, paddingHorizontal: space(3), paddingVertical: space(2), gap: space(1.5), borderWidth: 2, borderColor: 'transparent' },
  crowdHead: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
  gapRow: { borderRadius: 10, backgroundColor: dark.surface2, padding: space(2.5), gap: space(1), borderWidth: 2, borderColor: 'transparent' },
  gapBarRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  gapTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: dark.bg, overflow: 'hidden' },
  footer: { marginTop: space(5), paddingTop: space(4), borderTopWidth: 1, borderTopColor: dark.border, gap: space(1) },
});
