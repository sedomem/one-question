import { categoryKey } from './categories';
import type { OptionId, Stats } from './types';

/** Answers needed before a type is revealed. */
export const PERSONA_MIN_ANSWERS = 7;
/** A day is compared with the world only when at least this many people answered it… */
export const COMPARE_MIN_VOTES = 5;
/** …and world-based types need at least this many such days. */
export const COMPARE_MIN_DAYS = 4;

/** First four compare with the world, last three use only the person's own rhythm and topics. */
export type PersonaType = 'pulse' | 'rare' | 'route' | 'bridge' | 'regular' | 'explorer' | 'spark';
/** Types that come from comparing with the world. */
export const WORLD_TYPES: readonly PersonaType[] = ['pulse', 'rare', 'route', 'bridge'];

export interface PersonaAnswer {
  day: string; // YYYY-MM-DD (UTC)
  optionId: OptionId;
  category?: string;
}
type StatsByDay = Record<string, Pick<Stats, 'total' | 'byOption'> | null | undefined>;

export interface Persona {
  answered: number;
  /** null until PERSONA_MIN_ANSWERS. */
  type: PersonaType | null;
  comparedDays: number;
  /** Compared days on which the pick was (or tied for) the most chosen option. */
  sameDays: number;
}

export interface WeekSummary {
  same: number;
  different: number;
  /** This week's least shared pick that differed from the majority. */
  rarest: { day: string; optionId: OptionId } | null;
}

interface Compared {
  answer: PersonaAnswer;
  share: number; // 0..1, includes the person's own vote
  same: boolean;
}

function compare(answers: PersonaAnswer[], stats: StatsByDay): Compared[] {
  return answers.flatMap((answer) => {
    const s = stats[answer.day];
    const mine = s?.byOption?.[answer.optionId] ?? 0;
    // mine === 0: stats have not caught up with this answer yet.
    if (!s || s.total < COMPARE_MIN_VOTES || mine <= 0) return [];
    return [{ answer, share: mine / s.total, same: mine >= Math.max(...Object.values(s.byOption).map((n) => n ?? 0)) }];
  });
}

const dayNo = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86400000;

/** Answered days / days since the first answer in the window. Today never counts against someone who hasn't answered yet. */
function regularity(answers: PersonaAnswer[], today: string): number {
  const days = [...new Set(answers.map((a) => dayNo(a.day)))];
  const end = Math.max(dayNo(today) - 1, ...days);
  return days.length / (end - Math.min(...days) + 1);
}

export function computePersona(answers: PersonaAnswer[], stats: StatsByDay, today: string): Persona {
  const compared = compare(answers, stats);
  const n = compared.length;
  const sameDays = compared.filter((c) => c.same).length;
  const base = { answered: answers.length, comparedDays: n, sameDays };
  if (answers.length < PERSONA_MIN_ANSWERS) return { ...base, type: null };

  if (n >= COMPARE_MIN_DAYS) {
    const rare = compared.filter((c) => !c.same && c.share <= 0.25).length / n;
    const same = sameDays / n;
    return { ...base, type: rare >= 0.4 ? 'rare' : same >= 0.7 ? 'pulse' : same <= 0.4 ? 'route' : 'bridge' };
  }
  if (regularity(answers, today) >= 0.8) return { ...base, type: 'regular' };
  const topics = new Set(answers.map((a) => categoryKey(a.category)).filter(Boolean)).size;
  return { ...base, type: topics >= 4 ? 'explorer' : 'spark' };
}

export function summarizeWeek(answers: PersonaAnswer[], stats: StatsByDay, weekDays: string[]): WeekSummary {
  const compared = compare(answers.filter((a) => weekDays.includes(a.day)), stats);
  const different = compared.filter((c) => !c.same).sort((a, b) => a.share - b.share);
  return {
    same: compared.length - different.length,
    different: different.length,
    rarest: different[0] ? { day: different[0].answer.day, optionId: different[0].answer.optionId } : null,
  };
}
