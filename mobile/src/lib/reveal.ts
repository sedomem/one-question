import type { Bucket, Lang, OptionId, QuestionOption } from './types';
import { countOf, isLow, leader, pct, shareOf } from './votes';

/** Reveal choreography, in ms from the moment Results mounts after a fresh answer. */
export const TIMING = {
  /** Other options step back, the question mark appears. */
  recede: 220,
  /** Then half a second of nothing but the dot. */
  hold: 500,
  /** One movement: the dot falls, the others return, the lanes fill. All of it ends together. */
  open: 720,
  /** Verdict and the rest of the page. */
  settle: 320,
} as const;
export const OPEN_AT = TIMING.recede + TIMING.hold;
export const LAND_AT = OPEN_AT + TIMING.open;

/** Gap between the two notes of the sound; the second haptic pulse shares it. */
export const BEAT_MS = 130;

export type RevealKind = 'majority' | 'minority' | 'neutral';
export type Pulse = { at: number; style: 'soft' | 'light' | 'medium' | 'rigid' };

/** Majority sits down softly, minority is the crisper and stronger of the two, neutral is one touch. */
export const HAPTICS: Record<RevealKind, Pulse[]> = {
  majority: [{ at: 0, style: 'soft' }, { at: BEAT_MS, style: 'light' }],
  minority: [{ at: 0, style: 'light' }, { at: BEAT_MS, style: 'medium' }, { at: BEAT_MS * 2, style: 'rigid' }],
  neutral: [{ at: 0, style: 'light' }],
};

/** Within this many points of the best other option it is a close race, not a majority or a minority. */
const CLOSE = 4;

type Options = Pick<QuestionOption, 'id'>[];

export function revealKind(bucket: Partial<Bucket>, options: Options, mine: OptionId): RevealKind {
  const total = bucket.total ?? 0;
  if (isLow(total)) return 'neutral';
  const own = bucket[mine] ?? 0;
  const rival = Math.max(0, ...options.filter((o) => o.id !== mine).map((o) => bucket[o.id] ?? 0));
  if (Math.abs(own - rival) * 100 <= CLOSE * total) return 'neutral';
  return own > rival ? 'majority' : 'minority';
}

export type VerdictKey = 'first' | 'onlyOne' | 'solo' | 'some' | 'all' | 'majority' | 'minority' | 'rare' | 'close';
export interface Verdict {
  key: VerdictKey;
  vars: Record<string, string | number>;
}

/** What to say above the world result to someone who answered. `isToday` false = no "today", no "first". */
export function verdict(bucket: Partial<Bucket>, options: Options, mine: OptionId, lang: Lang, isToday: boolean): Verdict {
  const total = bucket.total ?? 0;
  const own = bucket[mine] ?? 0;
  if (total <= 1) return { key: isToday ? 'first' : 'onlyOne', vars: {} };
  if (isLow(total)) return { key: own <= 1 ? 'solo' : own >= total ? 'all' : 'some', vars: { n: total, same: countOf(own, lang) } };
  if (own <= 1) return { key: 'rare', vars: { n: total } };
  const kind = revealKind(bucket, options, mine);
  return { key: kind === 'neutral' ? 'close' : kind, vars: { share: shareOf(pct(own, total), lang) } };
}

export type ShareLine =
  | { key: 'mineFirst' | 'mineSolo' | 'mineSome' | 'mineAll' | 'worldLead' | 'worldOne'; option: OptionId; vars: Record<string, string | number> }
  | { key: 'worldTie'; vars: Record<string, string | number> };

/** Share headline for a bucket too small for percentages. `mine` = the sharer's own answer; without it the line is about everyone. */
export function lowShareLine(bucket: Partial<Bucket>, options: Options, lang: Lang, mine?: OptionId): ShareLine {
  const total = bucket.total ?? 0;
  const vars = (n: number) => ({ n: total, same: countOf(n, lang) });
  if (mine) {
    const own = bucket[mine] ?? 0;
    const key = total <= 1 ? 'mineFirst' : own <= 1 ? 'mineSolo' : own >= total ? 'mineAll' : 'mineSome';
    return { key, option: mine, vars: vars(own) };
  }
  const top = leader(bucket, options);
  if (!top) return { key: 'worldTie', vars: vars(0) };
  return { key: total <= 1 ? 'worldOne' : 'worldLead', option: top, vars: vars(bucket[top] ?? 0) };
}
