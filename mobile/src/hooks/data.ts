import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit as qLimit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { formatCountdown, msUntilNextUtcMidnight } from '@/lib/date';
import { db } from '@/lib/firebase';
import type { Answer, AppConfig, Leaderboard, Question, Stats, TodayResponse } from '@/lib/types';

const EMPTY_STATS: Stats = { total: 0, byOption: {}, byCountry: {}, byCity: {}, byGender: {}, byAge: {} };

export const fetchToday = (lang: string) => api<TodayResponse>(`/v1/today?lang=${lang}`, { auth: false });

const STATS_DAYS_MAX = 31;
/** Published (privacy-filtered) stats per day; a day is null when it has none or is still locked (today before answering). */
async function loadStats(days: string[]): Promise<{ stats: Record<string, Stats | null>; locked: string[] }> {
  const out: { stats: Record<string, Stats | null>; locked: string[] } = { stats: {}, locked: [] };
  for (let i = 0; i < days.length; i += STATS_DAYS_MAX) {
    const r = await api<{ stats?: Record<string, Partial<Stats> | null>; locked?: string[] }>(`/v1/stats?days=${days.slice(i, i + STATS_DAYS_MAX).join(',')}`);
    for (const [day, s] of Object.entries(r.stats ?? {})) out.stats[day] = s ? { ...EMPTY_STATS, ...s } : null;
    out.locked.push(...(r.locked ?? []));
  }
  return out;
}

export const fetchStatsMany = async (days: string[]): Promise<Record<string, Stats | null>> => (await loadStats(days)).stats;

export async function fetchStats(id: string): Promise<Stats> {
  const r = await loadStats([id]);
  if (r.locked.includes(id)) throw new ApiError(403, 'ANSWER_FIRST', 'Answer first');
  return r.stats[id] ?? EMPTY_STATS;
}

export async function fetchQuestion(id: string): Promise<Question | null> {
  // Rules only expose live/archived questions; a missing/unpublished one surfaces as permission-denied.
  const snap = await getDoc(doc(db, 'questions', id)).catch((e: any) => {
    if (e?.code === 'permission-denied') return null;
    throw e;
  });
  return snap?.exists() ? ({ id: snap.id, ...snap.data() } as Question) : null;
}

export async function fetchConfig(): Promise<AppConfig> {
  try {
    return await api<AppConfig>('/v1/config', { auth: false });
  } catch {
    const snap = await getDoc(doc(db, 'config', 'app'));
    return (snap.data() as AppConfig) ?? {};
  }
}

export async function fetchLeaderboard(which: 'current' | 'today'): Promise<Leaderboard | null> {
  const snap = await getDoc(doc(db, 'leaderboards', which));
  return snap.exists() ? (snap.data() as Leaderboard) : null;
}

export interface AnswersPage {
  answers: Answer[];
  cursor?: string | null;
}

export async function fetchAnswers(questionId: string, sort: 'top' | 'new', cursor?: string | null): Promise<AnswersPage> {
  const qs = new URLSearchParams({ questionId, sort, limit: '20' });
  if (cursor) qs.set('cursor', cursor);
  const r = await api<any>(`/v1/answers?${qs.toString()}`);
  const raw: any[] = Array.isArray(r) ? r : (r?.answers ?? []);
  const answers: Answer[] = raw.map((a) => ({ ...a, liked: a.likedByMe ?? a.liked ?? false }));
  return { answers, cursor: r?.nextCursor ?? r?.cursor ?? null };
}

const PAGE = 20;
/** Archived questions, newest first. Requires index questions(status ASC, __name__ DESC); falls back to client sort. */
export async function fetchArchivePage(after?: string): Promise<{ items: Question[]; last?: string }> {
  const base = collection(db, 'questions');
  try {
    const parts = [where('status', '==', 'archived'), orderBy(documentId(), 'desc')] as const;
    const q = after
      ? query(base, ...parts, startAfter(after), qLimit(PAGE))
      : query(base, ...parts, qLimit(PAGE));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Question);
    return { items, last: items.length === PAGE ? items[items.length - 1].id : undefined };
  } catch (e: any) {
    if (e?.code !== 'failed-precondition') throw e;
    const snap = await getDocs(query(base, where('status', '==', 'archived'), qLimit(365)));
    const all = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as Question)
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .filter((x) => !after || x.id < after);
    const items = all.slice(0, PAGE);
    return { items, last: all.length > PAGE ? items[items.length - 1].id : undefined };
  }
}

export function useCountdown() {
  const [ms, setMs] = useState(msUntilNextUtcMidnight());
  useEffect(() => {
    const t = setInterval(() => setMs(msUntilNextUtcMidnight()), 1000);
    return () => clearInterval(t);
  }, []);
  return { ms, text: formatCountdown(ms) };
}
