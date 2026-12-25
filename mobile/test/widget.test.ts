import { expect, it } from 'vitest';

import { widgetDates, widgetProps } from '@/lib/widget';

const base = { question: 'Q?', day: '2026-12-31', streak: 5, lang: 'tr' as const };

it('goes stale at the next UTC midnight', () => {
  expect(widgetProps({ ...base, answered: true }).staleAt).toBe('2027-01-01T00:00:00.000Z');
});

it('keeps the streak one more day only when the day was answered', () => {
  expect(widgetProps({ ...base, answered: true }).streakUntil).toBe('2027-01-02T00:00:00.000Z');
  const p = widgetProps({ ...base, answered: false });
  expect(p.streakUntil).toBe(p.staleAt);
});

it('writes the texts in the chosen language and hides a streak below 2', () => {
  expect(widgetProps({ ...base, answered: true })).toMatchObject({
    status: 'Cevapladın · 🔥 5',
    staleTitle: 'Yeni soru hazır',
    staleStatus: '🔥 5 günlük serini koru',
  });
  expect(widgetProps({ ...base, answered: false, streak: 1, lang: 'en' })).toMatchObject({
    status: 'Tap to answer',
    staleStatus: 'Tap to answer',
  });
});

it('builds an ascending timeline that starts now and drops past dates', () => {
  const p = widgetProps({ ...base, answered: true });
  const iso = (now: string) => widgetDates(p, Date.parse(now)).map((d) => d.toISOString().slice(0, 13));
  expect(iso('2026-12-31T10:00:00Z')).toEqual(['2026-12-31T10', '2027-01-01T00', '2027-01-02T00', '2027-01-31T00']);
  expect(iso('2027-01-01T08:00:00Z')).toEqual(['2027-01-01T08', '2027-01-02T00', '2027-01-31T00']);
});
