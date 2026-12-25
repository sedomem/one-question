import type { Lang, MeResponse } from '@/lib/types';

/** Pure rules for guest (Firebase anonymous) sessions. */

/** `/v1/me` for a guest: no nickname, and before the first answer no user document at all. */
export function guestMe(uid: string, lang: Lang, m?: Partial<MeResponse> | null): MeResponse {
  return {
    ...m,
    uid,
    guest: true,
    nickname: '',
    lang: m?.lang ?? lang,
    streak: m?.streak ?? 0,
    bestStreak: m?.bestStreak ?? 0,
    freezes: m?.freezes ?? 0,
    suggestCredits: m?.suggestCredits ?? 0,
    totalAnswers: m?.totalAnswers ?? 0,
    totalLikesReceived: m?.totalLikesReceived ?? 0,
    answeredToday: !!m?.answeredToday,
    todayAnswer: m?.todayAnswer ?? undefined,
  };
}

/** A `/me` response that was already on its way when the user answered must not undo that answer. */
export function mergeMe(prev: MeResponse | null, next: MeResponse, today: string): MeResponse {
  const keep = prev?.uid === next.uid && prev.answeredToday && prev.todayAnswer?.questionId === today && !next.answeredToday;
  return keep ? { ...next, streak: prev.streak, bestStreak: prev.bestStreak, totalAnswers: prev.totalAnswers, lastAnswerDate: prev.lastAnswerDate, answeredToday: true, todayAnswer: prev.todayAnswer } : next;
}

const code = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? '');

/** Linking found an account that already owns this Google/Apple identity (or its e-mail): sign in to that one instead. */
export const isExistingAccount = (e: unknown) => ['auth/credential-already-in-use', 'auth/email-already-in-use'].includes(code(e));

/** Apple identity tokens are single-use for Firebase: the second attempt with the same one is refused. */
export const isUsedAppleCredential = (e: unknown) => ['auth/missing-or-invalid-nonce', 'auth/invalid-credential'].includes(code(e));

/** Guest session that no longer exists on the server; nothing left to link or merge. */
export const isDeadSession = (e: unknown) => ['auth/user-token-expired', 'auth/user-disabled', 'auth/user-not-found', 'auth/invalid-user-token'].includes(code(e));

export interface PendingMerge {
  /** Guest ID token, taken before switching accounts. In memory only. */
  token: string;
  guestUid: string;
  /** ms epoch; ID tokens live one hour. */
  expiresAt: number;
}
export const MERGE_TTL_MS = 55 * 60 * 1000;

export const mergeUsable = (p: PendingMerge | null, uid: string | undefined, now: number): p is PendingMerge =>
  !!p && !!uid && p.guestUid !== uid && now < p.expiresAt;

/** After a failed merge: keep the guest token for another try, or give up. */
export const keepMerge = (status: number, errorCode: string) =>
  errorCode === 'PROFILE_REQUIRED' || errorCode === 'CONFLICT' || status === 0 || status === 429 || status >= 500;

/** A dismissed card stays away for `days` days (UTC dates). */
export function cardAllowed(dismissedDay: string | null, today: string, days: number): boolean {
  if (!dismissedDay) return true;
  const gap = (Date.parse(today) - Date.parse(dismissedDay)) / 86400000;
  return !Number.isFinite(gap) || gap >= days;
}
