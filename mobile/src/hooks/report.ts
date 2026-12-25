import { collection, doc, documentId, getDoc, getDocs, limit as qLimit, orderBy, query, where } from 'firebase/firestore';

import { fetchQuestion, fetchStatsMany } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { db } from '@/lib/firebase';
import { shareInFlight } from '@/lib/inFlight';
import type { OptionId, Question, Stats } from '@/lib/types';
import { isLow } from '@/lib/votes';

/** Newest answers we look at for history / trend / categories. */
export const HISTORY_SIZE = 30;
const MAX_ANSWERS = 60;

export interface HistoryItem {
  day: string;
  pick: OptionId;
  question: Question | null;
  /** share of today's world result that chose the same option (0-100); null when no stats or too few answers for a percentage. */
  pct: number | null;
  /** user's pick equals (or ties for) the world's most chosen option. */
  matched: boolean | null;
}

export interface Report {
  /** Monday..Sunday (UTC) of the current week as YYYY-MM-DD. */
  weekDays: string[];
  weekDone: boolean[];
  weekCount: number;
  todayIndex: number;
  history: HistoryItem[];
  /** World results of the history days; null when they could not be loaded. */
  stats: Record<string, Stats | null> | null;
  matchCount: number;
  matchTotal: number;
  categories: { name: string; count: number }[];
}

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function currentWeek(now = Date.now()): { days: string[]; todayIndex: number } {
  const t = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const idx = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  const start = t - idx * DAY;
  return { days: Array.from({ length: 7 }, (_, i) => iso(start + i * DAY)), todayIndex: idx };
}

/** Own answer days (answer ids are `${day}_${uid}`), newest first. Rules allow reading only own answers. */
async function fetchOwnAnswers(uid: string): Promise<{ day: string; optionId?: OptionId }[]> {
  const base = collection(db, 'answers');
  const map = (s: Awaited<ReturnType<typeof getDocs>>) =>
    s.docs.map((d) => {
      const x = d.data() as { questionId?: string; optionId?: OptionId };
      return { day: x.questionId ?? d.id.slice(0, 10), optionId: x.optionId };
    });
  let rows: { day: string; optionId?: OptionId }[];
  try {
    rows = map(await getDocs(query(base, where('uid', '==', uid), orderBy(documentId(), 'desc'), qLimit(MAX_ANSWERS))));
  } catch (e: any) {
    if (e?.code !== 'failed-precondition') throw e;
    rows = map(await getDocs(query(base, where('uid', '==', uid), qLimit(MAX_ANSWERS))));
  }
  return rows.sort((a, b) => (a.day < b.day ? 1 : -1));
}

async function buildReport(uid: string): Promise<Report> {
  const answers = await fetchOwnAnswers(uid);
  const { days, todayIndex } = currentWeek();
  const have = new Set(answers.map((a) => a.day));
  const weekDone = days.map((d) => have.has(d));

  const recent = answers.slice(0, HISTORY_SIZE);
  const allStats = recent.length ? fetchStatsMany(recent.map((a) => a.day)).catch(() => null) : null;
  const history: HistoryItem[] = await Promise.all(
    recent.map(async (a) => {
      const [question, byDay] = await Promise.all([fetchQuestion(a.day).catch(() => null), allStats]);
      const stats = byDay?.[a.day];
      let pct: number | null = null;
      let matched: boolean | null = null;
      if (a.optionId && stats && stats.total > 0) {
        const mine = stats.byOption[a.optionId] ?? 0;
        const top = Math.max(0, ...Object.values(stats.byOption).map((n) => n ?? 0));
        pct = isLow(stats.total) ? null : Math.round((mine / stats.total) * 100);
        matched = mine > 0 && mine >= top;
      }
      return { day: a.day, pick: a.optionId as OptionId, question, pct, matched };
    }),
  );

  const choice = history.filter((h) => h.pick && h.matched !== null);
  const cats = new Map<string, number>();
  for (const h of history) {
    const c = h.question?.category?.trim();
    if (c) cats.set(c, (cats.get(c) ?? 0) + 1);
  }
  return {
    weekDays: days,
    weekDone,
    weekCount: weekDone.filter(Boolean).length,
    todayIndex,
    history: history.filter((h) => h.pick),
    stats: recent.length ? await allStats : {},
    matchCount: choice.filter((h) => h.matched).length,
    matchTotal: choice.length,
    categories: [...cats].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

/** Two Profile cards need the same report at the same moment: they share one request while it is running. `key` changes with a new answer. */
export const loadReport = shareInFlight(buildReport);

export const useReport = (uid: string | undefined, refreshKey: unknown) =>
  useAsync(() => loadReport(uid as string, refreshKey), [uid, refreshKey], !!uid);

export interface MonthlyBoard {
  month: string;
  top: { uid: string; nickname: string; country?: string | null; days: number }[];
}

/** `leaderboards/monthly`; null when missing or empty. */
export async function fetchMonthly(): Promise<MonthlyBoard | null> {
  const snap = await getDoc(doc(db, 'leaderboards', 'monthly'));
  if (!snap.exists()) return null;
  const x = snap.data() as Partial<MonthlyBoard>;
  return x.top?.length ? { month: x.month ?? '', top: x.top } : null;
}
