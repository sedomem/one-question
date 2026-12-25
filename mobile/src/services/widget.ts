import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { widgetDates, type WidgetInput, widgetProps } from '@/lib/widget';

/** Refreshes the home screen widget. Never throws; does nothing where the widget is not built in. */
export function updateWidget(v: WidgetInput): void {
  // iOS builds made with WIDGET_IOS=0 have no widget target or app group.
  if (Platform.OS === 'ios' && !Constants.expoConfig?.extra?.widgetIos) return;
  try {
    // Lazy: importing expo-widgets throws when the native module is missing (Expo Go).
    const { todayWidget } = require('@/widgets/TodayWidget') as typeof import('@/widgets/TodayWidget');
    const props = widgetProps(v);
    if (Platform.OS === 'ios') todayWidget?.updateTimeline(widgetDates(props).map((date) => ({ date, props })));
    else todayWidget?.updateSnapshot(props);
  } catch (e) {
    if (__DEV__) console.warn('widget', e);
  }
}
