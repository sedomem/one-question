import * as Sharing from 'expo-sharing';
import { type RefObject, useCallback, useEffect, useState } from 'react';
import { PixelRatio, Platform, Share } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useI18n } from '@/i18n';
import { api, isApiError } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { countryName } from '@/lib/countries';
import { lowShareLine } from '@/lib/reveal';
import type { Bucket, OptionId, Question, Stats } from '@/lib/types';
import { isLow, pct } from '@/lib/votes';

export type ShareFormat = 'mine' | 'world' | 'gap';

export interface GapRow {
  id: OptionId;
  /** Selected country, percent 0-100 */
  a: number;
  /** World, percent 0-100 */
  b: number;
}

export interface GapData {
  country: string;
  rows: GapRow[];
  /** Option with the largest absolute difference */
  top: GapRow;
}

export interface ShareInput {
  question: Question;
  /** Legacy bucket (country bucket when `country` is set, else world). */
  bucket?: Partial<Bucket>;
  country?: string;
  myOption?: OptionId;
  /** Full stats: lets the card show world numbers. Optional. */
  stats?: Stats;
}

export const shareUrl = (questionId: string) => `${API_URL}/s/${encodeURIComponent(questionId)}`;

const worldBucketOf = (i: ShareInput): Partial<Bucket> | undefined =>
  i.stats ? { total: i.stats.total, ...i.stats.byOption } : i.country ? undefined : i.bucket;

/** Texts shared by the card and the message. All derived from already-loaded data (offline-capable). */
export function useShareContent(i: ShareInput, format: ShareFormat, gap?: GapData) {
  const { d, f, lang, loc } = useI18n();
  const opts = i.question.options ?? [];
  const optName = (id?: OptionId) => {
    const o = opts.find((x) => x.id === id);
    return o ? o[lang] || o.en : '';
  };
  const world = worldBucketOf(i);
  const top = (b?: Partial<Bucket>) =>
    opts.reduce<OptionId | undefined>((best, o) => ((b?.[o.id] ?? 0) > (best ? (b?.[best] ?? 0) : -1) ? o.id : best), undefined);

  let headline: string = d.reveal.shareTextPlain;
  if (format === 'gap' && gap) {
    headline = f(d.sharing.gap, {
      place: countryName(gap.country, lang),
      option: optName(gap.top.id),
      a: Math.round(gap.top.a),
      b: Math.round(gap.top.b),
    });
  } else if (world?.total && isLow(world.total) && opts.length) {
    const line = lowShareLine(world, opts, lang, format === 'mine' ? i.myOption : undefined);
    headline = f(d.result[line.key], { ...line.vars, option: 'option' in line ? optName(line.option) : '' });
  } else if ((format === 'world' || !i.myOption) && world?.total) {
    const t = top(world);
    if (t) headline = f(d.sharing.world, { option: optName(t), pct: pct(world[t], world.total) });
  } else if (format === 'mine') {
    const mine = i.myOption ?? top(i.bucket);
    if (mine && world?.total) {
      headline = f(d.sharing.mine, { option: optName(mine), pct: pct(world[mine], world.total) });
    } else if (mine && i.bucket?.total && !isLow(i.bucket.total)) {
      // Legacy: only a country bucket is known.
      headline = f(d.reveal.shareText, {
        place: i.country ? countryName(i.country, lang) : d.reveal.world,
        pct: pct(i.bucket[mine], i.bucket.total),
        option: optName(mine),
      });
    }
  }

  const link = shareUrl(i.question.id);
  const message = `${headline}\n${d.sharing.cta} ${link}`;
  return { headline, message, link, world, optName, questionText: loc(i.question.text), topOf: top };
}

/**
 * Capture the card and open the system share sheet (image path); text-only fallback when sharing is unavailable.
 * `size` is in pixels of the finished image: view-shot takes points on iOS (times the screen scale) but pixels on Android.
 */
export async function shareCaptured(view: RefObject<any>, message: string, size?: { width: number; height: number }) {
  const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1;
  const target = size && { width: size.width / scale, height: size.height / scale };
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile', ...target });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: message, UTI: 'public.png' });
  } else {
    await Share.share({ message });
  }
}

/** Rejects when the sheet was closed without sharing (only iOS tells), so callers count real shares. */
export const shareText = async (message: string) => {
  if ((await Share.share({ message })).action === Share.dismissedAction) throw new Error('dismissed');
};

interface CompareResponse {
  a?: { total?: number };
  b?: { total?: number };
  options?: { id: OptionId; aPct: number; bPct: number; diff?: number }[];
}

export type GapState = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

/** GET /v1/compare (country vs world). 422 NOT_ENOUGH_DATA => 'unavailable'. Only runs when `enabled`. */
export function useCountryGap(questionId: string, country: string | undefined, enabled: boolean) {
  const [state, setState] = useState<GapState>('idle');
  const [gap, setGap] = useState<GapData>();
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!enabled || !country) return;
    let live = true;
    setState('loading');
    const qs = new URLSearchParams({ questionId, type: 'country', a: country });
    api<CompareResponse>(`/v1/compare?${qs.toString()}`)
      .then((r) => {
        if (!live) return;
        // Percentages of a handful of people are not worth sharing as a gap.
        if (isLow(r.a?.total ?? 0) || isLow(r.b?.total ?? 0)) return setState('unavailable');
        // Accept 0-1 fractions as well as 0-100 percentages.
        const raw = r.options ?? [];
        const scale = raw.length && raw.every((o) => o.aPct <= 1 && o.bPct <= 1) && raw.some((o) => o.aPct > 0 || o.bPct > 0) ? 100 : 1;
        const rows = raw.map((o) => ({ id: o.id, a: o.aPct * scale, b: o.bPct * scale }));
        const top = rows.reduce<GapRow | undefined>((m, r2) => (!m || Math.abs(r2.a - r2.b) > Math.abs(m.a - m.b) ? r2 : m), undefined);
        if (!top) return setState('unavailable');
        setGap({ country, rows, top });
        setState('ready');
      })
      .catch((e) => {
        if (!live) return;
        setState(isApiError(e, 'NOT_ENOUGH_DATA') || (isApiError(e) && e.status === 422) ? 'unavailable' : 'error');
      });
    return () => {
      live = false;
    };
  }, [enabled, country, questionId, n]);

  const reload = useCallback(() => setN((x) => x + 1), []);
  return { state: !country ? ('unavailable' as GapState) : state, gap, reload };
}
