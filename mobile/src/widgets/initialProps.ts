import type { WidgetProps } from '@/lib/widget';

/** iOS draws its placeholder with these; the language is unknown there, so both. */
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
