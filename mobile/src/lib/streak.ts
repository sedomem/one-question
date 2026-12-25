import type { MeResponse } from './types';

type StreakInput = Pick<MeResponse, 'streak' | 'lastAnswerDate' | 'freezes' | 'answeredToday' | 'guest'>;

/** Same threshold as the 20:00 streak push: a one-day streak is not worth a rescue. */
export const RESCUE_MIN_STREAK = 2;

/**
 * Streak length that one earned freeze would still save right now, or 0 when there is nothing to rescue.
 * Mirrors worker `computeStreak`: exactly one missed UTC day (last answer = the day before yesterday), no freeze
 * left, not answered yet. `me.streak` is the stored value, which the server only resets on the next answer.
 * Guests can't earn freezes (no ads in a guest session).
 */
export function rescuableStreak(me: StreakInput, today: string): number {
  if (me.guest || me.answeredToday || (me.freezes || 0) > 0) return 0;
  const twoDaysAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 2 * 86400000).toISOString().slice(0, 10);
  const streak = me.streak || 0;
  return me.lastAnswerDate === twoDaysAgo && streak >= RESCUE_MIN_STREAK ? streak : 0;
}
