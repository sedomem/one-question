// Share-card data for the admin panel. Pure: shapes a question + stats doc into aggregate-only numbers.
// Privacy: only totals/percentages, countries with >= PRIVACY_MIN answers; never user-level data.
import { PRIVACY_MIN } from './util';

export interface CardOption { id: string; tr: string; en: string; n: number; pct: number }
export interface CardCountry { code: string; n: number; pct: Record<string, number> }
export interface CardData {
  id: string; type: 'choice' | 'text';
  text: { tr: string; en: string };
  sponsor: string | null;
  total: number; countryCount: number;
  options: CardOption[]; countries: CardCountry[];
}

const cnt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const rec = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});

/** Percentages as integers that sum to exactly 100 (largest-remainder); all zeros if the sum is 0. */
export function roundPct(counts: number[]): number[] {
  const sum = counts.reduce((a, b) => a + b, 0);
  if (!sum) return counts.map(() => 0);
  const raw = counts.map((c) => (c / sum) * 100);
  const base = raw.map(Math.floor);
  let left = 100 - base.reduce((a, b) => a + b, 0);
  raw.map((r, i) => ({ i, f: r - base[i] })).sort((a, b) => b.f - a.f || a.i - b.i).forEach(({ i }) => { if (left-- > 0) base[i]++; });
  return base;
}

export function buildCardData(id: string, q: Record<string, any>, stats: Record<string, any> | undefined): CardData {
  const type = q.type === 'text' ? 'text' : 'choice';
  const s = rec(stats);
  const opts = (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o: any) => ({ id: String(o?.id ?? ''), tr: String(o?.tr ?? ''), en: String(o?.en ?? '') }));
  const byOption = rec(s.byOption);
  const counts = opts.map((o: { id: string }) => cnt(byOption[o.id]));
  const pcts = roundPct(counts);
  const byCountry = rec(s.byCountry);
  const eligible = Object.entries(byCountry).filter(([, v]) => cnt(rec(v).total) >= PRIVACY_MIN);
  const countries: CardCountry[] = [];
  if (type === 'choice') {
    for (const [code, v] of eligible) {
      const c = rec(v);
      const oc = opts.map((o: { id: string }) => cnt(c[o.id]));
      const sum = oc.reduce((a: number, b: number) => a + b, 0);
      if (sum < PRIVACY_MIN) continue;
      countries.push({ code, n: sum, pct: Object.fromEntries(opts.map((o: { id: string }, i: number) => [o.id, Math.round((oc[i] / sum) * 100)])) });
    }
  }
  return {
    id, type,
    text: { tr: String(q.text?.tr ?? ''), en: String(q.text?.en ?? '') },
    sponsor: typeof q.sponsor?.name === 'string' && q.sponsor.name ? q.sponsor.name : null,
    total: cnt(s.total), countryCount: eligible.length,
    options: type === 'choice' ? opts.map((o: any, i: number) => ({ ...o, n: counts[i], pct: pcts[i] })) : [],
    countries,
  };
}
