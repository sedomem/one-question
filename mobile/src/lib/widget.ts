import { widgetEn, widgetTr } from '../i18n/ns-widget';
import { formatDay } from './date';
import type { Lang } from './types';

export interface WidgetInput {
  question: string;
  /** UTC day of the question, YYYY-MM-DD. */
  day: string;
  answered: boolean;
  streak: number;
  lang: Lang;
}

/**
 * Everything the widget draws, precomputed so it can go stale without the app running.
 * Strings only: iOS stores this in UserDefaults, which crashes on null.
 */
export type WidgetProps = Record<
  'label' | 'title' | 'status' | 'staleTitle' | 'staleStatus' | 'lapsedStatus' | 'staleAt' | 'streakUntil',
  string
>;

const DAY = 86_400_000;

export function widgetProps({ question, day, answered, streak, lang }: WidgetInput): WidgetProps {
  const t = lang === 'tr' ? widgetTr : widgetEn;
  const start = Date.parse(`${day}T00:00:00.000Z`);
  const flame = streak >= 2 ? ` · 🔥 ${streak}` : '';
  return {
    label: formatDay(day, lang), // the date, not "today": an Android widget can lag behind midnight
    title: question,
    status: (answered ? t.answered : t.answer) + flame,
    staleTitle: t.newQuestion,
    staleStatus: streak >= 2 ? `🔥 ${t.keepStreak.replace('{n}', String(streak))}` : t.answer,
    lapsedStatus: t.answer,
    staleAt: new Date(start + DAY).toISOString(),
    // The streak survives the next day only if this day was answered; after that we no longer know it.
    streakUntil: new Date(start + (answered ? 2 : 1) * DAY).toISOString(),
  };
}

/** iOS timeline: redraw now, when the day ends and when the streak lapses. The far entry keeps WidgetKit from polling. */
export function widgetDates(p: WidgetProps, now = Date.now()): Date[] {
  const stale = Date.parse(p.staleAt);
  const later = [stale, Date.parse(p.streakUntil), stale + 30 * DAY].filter((ms) => ms > now);
  return [...new Set([now, ...later])].map((ms) => new Date(ms));
}
