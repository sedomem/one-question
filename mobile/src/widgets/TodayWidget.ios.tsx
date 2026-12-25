import { Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, containerBackground, font, foregroundStyle, frame, lineLimit, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget';

import { initialProps } from './initialProps';

// Runs in the widget extension: only @expo/ui components, no outer references, hooks or imports.
function Today(p: WidgetProps, env: WidgetEnvironment) {
  'widget';
  // WidgetKit draws future entries ahead of time, so the entry date decides, not the clock.
  const now = (env.date ?? new Date()).toISOString();
  const stale = now >= p.staleAt;
  const small = env.widgetFamily === 'systemSmall';
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        // iOS 16 has neither system margins nor a container background.
        ...(env.widgetContentMargins ? [] : [padding({ all: 16 })]),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        env.widgetContentMargins ? containerBackground('#0B1420', 'widget') : background('#0B1420'),
        widgetURL('onequestion://?src=widget'),
      ]}>
      <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle('#3CAFF6'), lineLimit(1)]}>
        {stale ? 'One Question' : p.label}
      </Text>
      <Text modifiers={[font({ size: small ? 15 : 18, weight: 'bold' }), foregroundStyle('#F2F6FA'), lineLimit(small ? 4 : 3)]}>
        {stale ? p.staleTitle : p.title}
      </Text>
      <Spacer />
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle('#A9B8C8'), lineLimit(small ? 2 : 1)]}>
        {!stale ? p.status : now < p.streakUntil ? p.staleStatus : p.lapsedStatus}
      </Text>
    </VStack>
  );
}

export const todayWidget = createWidget('TodayWidget', Today, initialProps);
