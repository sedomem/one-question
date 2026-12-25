import type { Widget } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget';

/** Real widgets live in TodayWidget.ios.tsx and TodayWidget.android.tsx; other platforms have none. */
export const todayWidget = null as Widget<WidgetProps> | null;
