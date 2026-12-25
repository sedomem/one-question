import { Column, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, height, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget';

import { initialProps } from './initialProps';

// Runs in the isolated widget runtime: only the Glance subset of @expo/ui, no outer references, hooks or imports.
function Today(p: WidgetProps) {
  'widget';
  // Android has no timeline: this runs on every redraw (app update, boot, resize and the periodic
  // refresh set in plugins/withTodayWidget.js), so the clock decides.
  const now = new Date().toISOString();
  const stale = now >= p.staleAt;
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background('#0B1420'),
        cornerRadius(20),
        openURL('onequestion://?src=widget'),
        paddingAll(14),
      ]}>
      <Text color="#3CAFF6" maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>
        {stale ? 'One Question' : p.label}
      </Text>
      <Spacer modifiers={[height(6)]} />
      <Text color="#F2F6FA" maxLines={3} style={{ fontSize: 16, fontWeight: 'bold' }}>
        {stale ? p.staleTitle : p.title}
      </Text>
      <Spacer modifiers={[height(6)]} />
      <Text color="#A9B8C8" maxLines={1} style={{ fontSize: 12 }}>
        {!stale ? p.status : now < p.streakUntil ? p.staleStatus : p.lapsedStatus}
      </Text>
    </Column>
  );
}

export const todayWidget = createWidget('TodayWidget', Today, initialProps);
