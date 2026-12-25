import type { FriendLink } from './types';

/** link code → name typed by the user. Lives only on this device. */
export type FriendLabels = Record<string, string>;

export const LABEL_MAX = 24;
export const BEST_MIN_GUESSES = 3;
const LABELS_KEPT = 100;

export const cleanLabel = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
export const labelKey = (s?: string) => cleanLabel(s ?? '').toLocaleLowerCase('tr-TR');

/** Adds a label, dropping the oldest ones beyond the cap (string keys keep insertion order). */
export function withLabel(labels: FriendLabels, code: string, label: string): FriendLabels {
  const l = cleanLabel(label);
  if (!l) return labels;
  const { [code]: _old, ...rest } = labels;
  return Object.fromEntries([...Object.entries(rest), [code, l]].slice(-LABELS_KEPT));
}

export function linkOutcome(link: Pick<FriendLink, 'guesses'>): { guesses: number; correct: number; same: number } {
  const g = link.guesses ?? [];
  return { guesses: g.length, correct: g.filter((x) => x.correct).length, same: g.filter((x) => x.same).length };
}

/** Distinct names, newest link first. */
export function recentLabels(links: FriendLink[], labels: FriendLabels, max = 5): string[] {
  const seen = new Map<string, string>();
  for (const l of links) {
    const label = labels[l.code];
    if (label && !seen.has(labelKey(label))) seen.set(labelKey(label), label);
  }
  return [...seen.values()].slice(0, max);
}

/** An unopened link for the same question and person can be sent again instead of creating another one. */
export const reusableLink = (links: FriendLink[], labels: FriendLabels, questionId: string, label: string) =>
  links.find((l) => l.questionId === questionId && !l.guesses?.length && labelKey(labels[l.code]) === labelKey(label));

export interface BestFriend {
  label: string;
  guesses: number;
  correct: number;
}

/** Name with the best hit rate among those with enough guesses; ties go to more guesses, then to the newest link. */
export function bestFriend(links: FriendLink[], labels: FriendLabels): BestFriend | null {
  const by = new Map<string, BestFriend>();
  for (const l of links) {
    const label = labels[l.code];
    if (!label) continue;
    const b = by.get(labelKey(label)) ?? { label, guesses: 0, correct: 0 };
    const o = linkOutcome(l);
    by.set(labelKey(label), { ...b, guesses: b.guesses + o.guesses, correct: b.correct + o.correct });
  }
  return (
    [...by.values()]
      .filter((b) => b.guesses >= BEST_MIN_GUESSES && b.correct > 0)
      .sort((a, b) => b.correct / b.guesses - a.correct / a.guesses || b.guesses - a.guesses)[0] ?? null
  );
}

/** link code → number of guesses the user has already been shown. The server only ever appends guesses. */
export type SeenGuesses = Record<string, number>;

export const seenCounts = (links: FriendLink[]): SeenGuesses =>
  Object.fromEntries(links.filter((l) => l.guesses.length).map((l) => [l.code, l.guesses.length]));

/** Links with guesses that have not been shown yet, holding only those guesses. */
export const newGuesses = (links: FriendLink[], seen: SeenGuesses): FriendLink[] =>
  links.map((l) => ({ ...l, guesses: l.guesses.slice(seen[l.code] ?? 0) })).filter((l) => l.guesses.length);
