import type { WidgetProps } from '@/lib/widget';

/** Shown in the widget gallery and until the app first runs; the language is unknown then, so both. */
export const initialProps: WidgetProps = {
  label: 'One Question',
  title: 'Günün tek sorusu\nOne question a day',
  status: 'Dokun · Tap',
  staleTitle: '',
  staleStatus: '',
  lapsedStatus: '',
  staleAt: '9999',
  streakUntil: '9999',
};
