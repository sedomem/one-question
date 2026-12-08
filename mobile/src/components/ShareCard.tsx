import * as Sharing from 'expo-sharing';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useI18n } from '@/i18n';
import { countryName } from '@/lib/countries';
import type { Bucket, OptionId, Question } from '@/lib/types';
import { dark, optionColors, space } from '@/theme';

import { Logo } from './Logo';
import { pct } from './ResultBars';
import { Txt } from './ui';

export interface ShareCardHandle {
  share: () => Promise<void>;
}

interface Props {
  question: Question;
  bucket?: Partial<Bucket>;
  country?: string;
  myOption?: OptionId;
}

/** Off-screen branded card captured to PNG for sharing. Always dark brand styling. */
export const ShareCard = forwardRef<ShareCardHandle, Props>(function ShareCard({ question, bucket, country, myOption }, ref) {
  const { d, f, lang, loc } = useI18n();
  const view = useRef<any>(null);
  const total = bucket?.total ?? 0;
  const opts = question.options ?? [];
  const top = myOption ?? opts.reduce<OptionId | undefined>((best, o) => ((bucket?.[o.id] ?? 0) > (best ? bucket?.[best] ?? 0 : -1) ? o.id : best), undefined);
  const topOpt = opts.find((o) => o.id === top);
  const place = country ? countryName(country, lang) : d.reveal.world;
  const headline =
    topOpt && total > 0 ? f(d.reveal.shareText, { place, pct: pct(bucket?.[topOpt.id], total), option: topOpt[lang] || topOpt.en }) : d.reveal.shareTextPlain;

  useImperativeHandle(ref, () => ({
    share: async () => {
      const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: headline, UTI: 'public.png' });
      } else {
        await Share.share({ message: `${headline}\n${loc(question.text)}` });
      }
    },
  }));

  return (
    <View style={styles.offscreen} pointerEvents="none">
      <View ref={view} collapsable={false} style={styles.card}>
        <View style={styles.brand}>
          <Logo size={40} />
          <Txt v="h3" style={{ color: dark.text }}>
            One Question
          </Txt>
        </View>
        <Txt v="small" style={{ color: dark.text2, marginTop: space(6) }}>
          {d.today.label}
        </Txt>
        <Txt v="hero" style={{ color: dark.text, marginTop: space(2) }}>
          {loc(question.text)}
        </Txt>
        {total > 0 && opts.length ? (
          <View style={{ gap: space(2), marginTop: space(6) }}>
            {opts.map((o) => {
              const p = pct(bucket?.[o.id], total);
              return (
                <View key={o.id} style={styles.row}>
                  <View style={[styles.fill, { width: `${p}%`, backgroundColor: optionColors[o.id] + '66' }]} />
                  <Txt style={{ color: dark.text, flex: 1, fontWeight: '600' }} numberOfLines={1}>
                    {o[lang] || o.en}
                  </Txt>
                  <Txt v="h3" style={{ color: dark.text }}>
                    {p}%
                  </Txt>
                </View>
              );
            })}
          </View>
        ) : null}
        <Txt v="title" style={{ color: dark.accent, marginTop: space(6) }}>
          {headline}
        </Txt>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  card: { width: 1080 / 3, padding: space(6), backgroundColor: dark.bg, borderRadius: 24 },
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
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
