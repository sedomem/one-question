import { PRIVACY_MIN, AGE_GROUPS } from './util';
import { OPTION_IDS } from './compare';

type Counts = { total?: number; a?: number; b?: number; c?: number; d?: number };
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const own = (o: unknown): Record<string, Counts> => (o && typeof o === 'object' ? (o as Record<string, Counts>) : {});

/** Integer shares over the option sum (0 when no option votes). */
function shares(c: Counts | undefined): { id: string; count: number; share: number }[] {
  const sum = OPTION_IDS.reduce((s, o) => s + n(c?.[o]), 0);
  return OPTION_IDS.map((id) => ({ id, count: n(c?.[id]), share: sum ? (n(c?.[id]) / sum) * 100 : 0 }));
}
const pct = (x: number) => Math.round(x);

export interface Discover {
  questionId: string;
  total: number;
  options: { id: string; count: number; pct: number }[];
  mine: { optionId: string; worldPct: number; countryPct: number | null } | null;
  mostDifferent: { country: string; total: number; optionId: string; diff: number }[];
  ages: { group: string; total: number; options: { id: string; pct: number }[] }[];
  ageGap: { optionId: string; points: number; a: string; b: string } | null;
  countries: { code: string; total: number }[];
  cities: { key: string; total: number }[];
}

/** Pure: builds the discover payload from a stats doc, caller's option and country. Never exposes buckets below PRIVACY_MIN. */
export function buildDiscover(
  stats: Record<string, any> | undefined | null, questionId: string, myOption?: string | null, myCountry?: string | null,
): Discover {
  const s = stats ?? {};
  const world = shares(s.byOption);
  const worldSum = world.reduce((t, o) => t + o.count, 0);
  const options = world.map((o) => ({ id: o.id, count: o.count, pct: pct(o.share) }));

  const byCountry = own(s.byCountry);
  const eligible = Object.entries(byCountry)
    .map(([code, v]) => ({ code, total: n(v?.total), v }))
    .filter((r) => r.total >= PRIVACY_MIN);

  let mine: Discover['mine'] = null;
  if (myOption && (OPTION_IDS as readonly string[]).includes(myOption) && worldSum > 0) {
    const cc = myCountry ? myCountry.toUpperCase() : '';
    const row = cc ? eligible.find((r) => r.code === cc) : undefined;
    const cs = row ? shares(row.v) : null;
    const csum = cs ? cs.reduce((t, o) => t + o.count, 0) : 0;
    mine = {
      optionId: myOption,
      worldPct: pct(world.find((o) => o.id === myOption)!.share),
      countryPct: cs && csum > 0 ? pct(cs.find((o) => o.id === myOption)!.share) : null,
    };
  }

  const mostDifferent = eligible
    .map((r) => {
      let best = { optionId: 'a', diff: 0, abs: -1 };
      shares(r.v).forEach((o, i) => {
        const d = o.share - world[i].share;
        if (Math.abs(d) > best.abs || (Math.abs(d) === best.abs && d > best.diff)) best = { optionId: o.id, diff: d, abs: Math.abs(d) };
      });
      return { country: r.code, total: r.total, optionId: best.optionId, diff: pct(best.diff), abs: best.abs };
    })
    .filter((r) => worldSum > 0 && r.abs >= 0 && r.diff !== 0)
    .sort((x, y) => y.abs - x.abs || y.total - x.total || x.country.localeCompare(y.country))
    .slice(0, 5)
    .map(({ abs, ...r }) => r);

  const byAge = own(s.byAge);
  const ages = AGE_GROUPS.filter((g) => Object.hasOwn(byAge, g) && n(byAge[g]?.total) >= PRIVACY_MIN).map((group) => {
    const sh = shares(byAge[group]);
    return { group, total: n(byAge[group].total), options: sh.map((o) => ({ id: o.id, pct: pct(o.share) })), raw: sh };
  });
  let ageGap: Discover['ageGap'] = null;
  let bestGap = 0;
  for (let i = 0; i < ages.length; i++)
    for (let j = i + 1; j < ages.length; j++)
      OPTION_IDS.forEach((id, k) => {
        const d = Math.abs(ages[i].raw[k].share - ages[j].raw[k].share);
        if (d > bestGap) {
          bestGap = d;
          ageGap = { optionId: id, points: pct(d), a: ages[i].group, b: ages[j].group };
        }
      });
  if (ageGap && (ageGap as NonNullable<Discover['ageGap']>).points === 0) ageGap = null;

  const countries = eligible.map((r) => ({ code: r.code, total: r.total }))
    .sort((x, y) => y.total - x.total || x.code.localeCompare(y.code)).slice(0, 60);
  const cities = Object.entries(own(s.byCity))
    .map(([key, v]) => ({ key, total: n(v?.total) }))
    .filter((r) => r.total >= PRIVACY_MIN)
    .sort((x, y) => y.total - x.total || x.key.localeCompare(y.key)).slice(0, 40);

  return {
    questionId, total: n(s.total), options, mine, mostDifferent,
    ages: ages.map(({ raw, ...a }) => a), ageGap, countries, cities,
  };
}
