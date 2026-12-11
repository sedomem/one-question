// Pure helpers for the weekly digest push + monthly consistency board — unit tested.
import { addDays } from './util';

/** ISO-8601 week key (e.g. '2026-W50') of a YYYY-MM-DD date. */
export function isoWeekKey(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  const dow = d.getUTCDay() || 7; // Mon=1..Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - dow); // Thursday of this week decides the year
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The 7 day ids ending at `today` (oldest first). */
export const lastWeekDays = (today: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

/** Distinct days of `days` (answer day ids) that fall in the 7-day window ending at `today`. */
export function daysAnswered(days: Iterable<string>, today: string): number {
  const win = new Set(lastWeekDays(today));
  const seen = new Set<string>();
  for (const d of days) if (win.has(d)) seen.add(d);
  return seen.size;
}

export const isSunday = (localDay: string): boolean => new Date(localDay + 'T00:00:00Z').getUTCDay() === 0;

/** Weekly digest push text. Streak part omitted when 0. */
export function digestText(lang: string | undefined, answered: number, streak: number): { title: string; body: string } {
  const en = lang === 'en';
  const s = streak > 0 ? (en ? ` Streak: ${streak} 🔥` : ` Serin: ${streak} 🔥`) : '';
  return en
    ? { title: 'Your weekly recap 📊', body: `You answered ${answered}/7 days this week.${s}` }
    : { title: 'Haftalık özetin 📊', body: `Bu hafta ${answered}/7 gün cevapladın.${s}` };
}

/** Skip users with no answers this week who have not been seen for 14 days. */
export function isDormant(answered: number, lastSeenAt: unknown, at: Date): boolean {
  if (answered > 0) return false;
  const t = Date.parse(String(lastSeenAt ?? ''));
  return !(t >= at.getTime() - 14 * 86400000);
}

/** uid → days answered (one answer doc per uid per day), sorted by days desc, uid asc. */
export function monthlyCounts(answers: { uid?: string; id: string }[]): { uid: string; days: number }[] {
  const m = new Map<string, number>();
  for (const a of answers) {
    const uid = a.uid ?? a.id.slice(a.id.indexOf('_') + 1);
    m.set(uid, (m.get(uid) ?? 0) + 1);
  }
  return [...m].map(([uid, days]) => ({ uid, days })).sort((a, b) => b.days - a.days || (a.uid < b.uid ? -1 : 1));
}

/** Joins ranked counts with user docs; drops banned / nickname-less / missing users. */
export function monthlyTop(
  ranked: { uid: string; days: number }[],
  users: Map<string, { nickname?: string; country?: string; banned?: boolean }>,
  limit = 20,
) {
  const out: { uid: string; nickname: string; country: string | null; days: number }[] = [];
  for (const r of ranked) {
    const u = users.get(r.uid);
    if (!u?.nickname || u.banned) continue;
    out.push({ uid: r.uid, nickname: u.nickname, country: u.country ?? null, days: r.days });
    if (out.length >= limit) break;
  }
  return out;
}
