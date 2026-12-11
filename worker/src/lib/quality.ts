// Question-quality scoring: editor criteria + auto metrics computed from stats/{questionId}.
export const QUALITY_CRITERIA = ['universality', 'option_balance', 'cross_cultural_difference', 'discussion_potential', 'shareability', 'repeat_risk'] as const;
export type QualityCriterion = (typeof QUALITY_CRITERIA)[number];
export type QualityScores = Record<QualityCriterion, number>;

const OPT = ['a', 'b', 'c', 'd'] as const;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const cnt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** Average of the criterion scores, rounded to 1 decimal. */
export function qualityTotal(scores: QualityScores): number {
  const sum = QUALITY_CRITERIA.reduce((s, k) => s + scores[k], 0);
  return Math.round((sum / QUALITY_CRITERIA.length) * 10) / 10;
}

/** 1 - normalized deviation of option shares from an even split (0..1). `optionCount` = number of options (2..4). null when no votes. */
export function balanceMetric(byOption: Record<string, unknown> | undefined, optionCount: number): number | null {
  const k = Math.min(4, Math.max(2, Math.floor(optionCount) || 2));
  const c = OPT.slice(0, k).map((o) => cnt(byOption?.[o]));
  const total = c.reduce((s, n) => s + n, 0);
  if (!total) return null;
  const dev = c.reduce((s, n) => s + Math.abs(n / total - 1 / k), 0);
  return r3(1 - dev / (2 * (1 - 1 / k)));
}

/** Mean absolute pairwise difference of the overall leading option's share between countries with total >= minTotal (0..1). null when < 2 such countries. */
export function crossCulturalMetric(
  byOption: Record<string, unknown> | undefined,
  byCountry: Record<string, Record<string, unknown>> | undefined,
  minTotal = 5,
): number | null {
  if (!byCountry || typeof byCountry !== 'object') return null;
  let lead: (typeof OPT)[number] = 'a';
  for (const o of OPT) if (cnt(byOption?.[o]) > cnt(byOption?.[lead])) lead = o;
  const shares: number[] = [];
  for (const c of Object.values(byCountry)) {
    const t = cnt(c?.total);
    if (t >= minTotal) shares.push(Math.min(1, cnt(c[lead]) / t));
  }
  if (shares.length < 2) return null;
  let sum = 0, n = 0;
  for (let i = 0; i < shares.length; i++) for (let j = i + 1; j < shares.length; j++) { sum += Math.abs(shares[i] - shares[j]); n++; }
  return r3(sum / n);
}

export function autoMetrics(stats: Record<string, any> | undefined, optionCount: number) {
  if (!stats || !cnt(stats.total)) return { balance: null, crossCultural: null, total: 0 };
  return { balance: balanceMetric(stats.byOption, optionCount), crossCultural: crossCulturalMetric(stats.byOption, stats.byCountry), total: cnt(stats.total) };
}
