import type { Lang, Localized } from './types';

/** Canonical category → labels plus every other spelling seen in seed files, the admin list or AI drafts. */
const CATEGORIES: Record<string, Localized & { also?: string[] }> = {
  general: { tr: 'Genel', en: 'General' },
  society: { tr: 'Toplum', en: 'Society' },
  relationships: { tr: 'Aşk & İlişkiler', en: 'Love & relationships', also: ['relationship', 'love', 'aşk', 'ilişkiler', 'aşk ve ilişkiler'] },
  food: { tr: 'Yemek', en: 'Food', also: ['yemekler', 'food & drink'] },
  travel: { tr: 'Seyahat', en: 'Travel' },
  tech: { tr: 'Teknoloji', en: 'Technology' },
  money: { tr: 'Para', en: 'Money' },
  sports: { tr: 'Spor', en: 'Sports', also: ['sport'] },
  ethics: { tr: 'Etik', en: 'Ethics' },
  fun: { tr: 'Eğlence', en: 'Entertainment' },
  life: { tr: 'Hayat', en: 'Life', also: ['lifestyle', 'yaşam', 'yaşam tarzı'] },
  happiness: { tr: 'Mutluluk', en: 'Happiness' },
  dilemma: { tr: 'İkilem', en: 'Dilemmas', also: ['ikilemler'] },
  future: { tr: 'Gelecek', en: 'Future' },
  values: { tr: 'Değerler', en: 'Values' },
  work: { tr: 'İş', en: 'Work', also: ['iş hayatı', 'career'] },
  suggestion: { tr: 'Sizden gelenler', en: 'From the community', also: ['öneri'] },
};

/** Case, accent, punctuation and dotted/dotless-i insensitive. */
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/[^\p{L}\p{N}]/gu, '');

const INDEX = new Map(
  Object.entries(CATEGORIES).flatMap(([key, c]) => [key, c.tr, c.en, ...(c.also ?? [])].map((s) => [fold(s), key] as const)),
);

/** Canonical key; an unknown category is its own key (trimmed). Empty → undefined. */
export function categoryKey(raw?: string | null): string | undefined {
  const s = raw?.trim();
  return s ? (INDEX.get(fold(s)) ?? s) : undefined;
}

export function categoryLabel(raw: string, lang: Lang): string {
  const key = categoryKey(raw) ?? raw;
  return CATEGORIES[key]?.[lang] ?? key;
}

/** Merges counts of different spellings of one category and labels them, most answered first. */
export function groupCategories(items: { name: string; count: number }[], lang: Lang): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const i of items) {
    const key = categoryKey(i.name);
    if (key) counts.set(key, (counts.get(key) ?? 0) + i.count);
  }
  return [...counts]
    .map(([key, count]) => ({ name: categoryLabel(key, lang), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
