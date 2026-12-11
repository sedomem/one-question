import { PRIVACY_MIN } from './util';

export const COMPARE_TYPES = ['country', 'age', 'city'] as const;
export type CompareType = (typeof COMPARE_TYPES)[number];
export const OPTION_IDS = ['a', 'b', 'c', 'd'] as const;
type Counts = { total?: number; a?: number; b?: number; c?: number; d?: number };

const BUCKET: Record<CompareType, string> = { country: 'byCountry', age: 'byAge', city: 'byCity' };

export interface CompareSide { key: string; total: number }
export interface CompareResult {
  questionId: string;
  type: CompareType;
  a: CompareSide;
  b: CompareSide;
  options: { id: string; aPct: number; bPct: number; diff: number }[];
  mostDifferent: string;
}

const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0);

/** Integer percentages of a..d (share of option votes). All zeros when no option votes. */
export function percentages(c: Counts): Record<string, number> {
  const sum = OPTION_IDS.reduce((s, o) => s + n(c[o]), 0);
  return Object.fromEntries(OPTION_IDS.map((o) => [o, sum ? Math.round((n(c[o]) / sum) * 100) : 0]));
}

/** World totals from the stats doc root (`total`, `byOption`). */
export function worldCounts(stats: Record<string, any>): Counts {
  return { total: n(stats?.total), ...(stats?.byOption ?? {}) };
}

/** Compare two buckets of a stats doc; omitted b = world. Returns null when either side is below PRIVACY_MIN. */
export function compareStats(
  stats: Record<string, any>, questionId: string, type: CompareType, aKey: string, bKey?: string,
): CompareResult | null {
  const bucket = stats?.[BUCKET[type]] ?? {};
  const ac: Counts | undefined = Object.hasOwn(bucket, aKey) ? bucket[aKey] : undefined;
  const bc: Counts | undefined = bKey ? (Object.hasOwn(bucket, bKey) ? bucket[bKey] : undefined) : worldCounts(stats);
  const at = n(ac?.total), bt = n(bc?.total);
  if (!ac || !bc || at < PRIVACY_MIN || bt < PRIVACY_MIN) return null;
  const ap = percentages(ac), bp = percentages(bc);
  const options = OPTION_IDS.map((id) => ({ id, aPct: ap[id], bPct: bp[id], diff: ap[id] - bp[id] }));
  const mostDifferent = options.reduce((m, o) => (Math.abs(o.diff) > Math.abs(m.diff) ? o : m), options[0]).id;
  return { questionId, type, a: { key: aKey, total: at }, b: { key: bKey ?? 'world', total: bt }, options, mostDifferent };
}

/** Top countries (total >= PRIVACY_MIN) by share choosing `option`; ties broken by larger total. */
export function popularCountries(stats: Record<string, any>, option: string, limit = 5) {
  const rows = Object.entries<Counts>(stats?.byCountry ?? {})
    .filter(([, v]) => n(v?.total) >= PRIVACY_MIN)
    .map(([country, v]) => ({ country, total: n(v.total), pct: percentages(v)[option] ?? 0, raw: n((v as any)[option]) / Math.max(1, n(v.total)) }))
    .sort((x, y) => y.raw - x.raw || y.total - x.total || x.country.localeCompare(y.country))
    .slice(0, limit);
  return rows.map(({ country, total, pct }) => ({ country, total, pct }));
}
