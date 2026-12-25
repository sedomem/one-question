import type { Bucket, Lang, OptionId, QuestionOption } from './types';

/** Below this many answers a bucket is shown as people, never as percentages. */
export const LOW_VOTES = 20;
export const isLow = (total: number) => total < LOW_VOTES;

/** Whole percent. 0 and 100 are kept for "nobody" and "everybody" (1 of 500 is 1, 499 of 500 is 99). */
export const pct = (n: number | undefined, total: number) => {
  const v = n ?? 0;
  if (total <= 0 || v <= 0) return 0;
  if (v >= total) return 100;
  return Math.min(99, Math.max(1, Math.round((v / total) * 100)));
};

export const pctText = (p: number, lang: Lang) => (lang === 'tr' ? `%${p}` : `${p}%`);

/** Head count behind a whole percentage. Exact for low buckets: under 20 people one person is over 5 points. */
export const headCount = (percent: number, total: number) => Math.round((percent / 100) * total);

/** Most chosen option; undefined when nobody voted or first place is shared. */
export function leader(bucket: Partial<Bucket> | undefined, options: Pick<QuestionOption, 'id'>[]): OptionId | undefined {
  const top = Math.max(0, ...options.map((o) => bucket?.[o.id] ?? 0));
  const first = top > 0 ? options.filter((o) => (bucket?.[o.id] ?? 0) === top) : [];
  return first.length === 1 ? first[0].id : undefined;
}

// ---------- Turkish number suffixes ----------

// Last spoken word of the number → [vowel of the suffix, word ends in a vowel].
const ONES: [string, boolean][] = [['ı', false], ['i', false], ['i', true], ['ü', false], ['ü', false], ['i', false], ['ı', true], ['i', true], ['i', false], ['u', false]];
const TENS: [string, boolean][] = [['', false], ['u', false], ['i', true], ['u', false], ['ı', false], ['i', true], ['ı', false], ['i', false], ['i', false], ['ı', false]];

function lastWord(n: number): [string, boolean] {
  if (n % 10 || n === 0) return ONES[n % 10];
  if (n % 100) return TENS[(n % 100) / 10];
  if (n % 1000) return ['ü', false]; // yüz
  if (n % 1e6) return ['i', false]; // bin
  return ['u', false]; // milyon
}

/** "4'ü", "6'sı", "10'u": n of them (possessive), or "6'yı" as an object (accusative). */
export function trSuffix(n: number, kind: 'possessive' | 'accusative' = 'possessive'): string {
  const [vowel, open] = lastWord(Math.abs(Math.trunc(n)));
  return `${n}'${open ? (kind === 'possessive' ? 's' : 'y') : ''}${vowel}`;
}

/** Count as it reads inside a sentence: "4'ü" in Turkish, "4" in English. */
export const countOf = (n: number, lang: Lang) => (lang === 'tr' ? trSuffix(n) : String(n));
/** Percentage inside a sentence: "%62'si" / "62%". */
export const shareOf = (p: number, lang: Lang) => (lang === 'tr' ? `%${trSuffix(p)}` : `${p}%`);
