import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];
const icon =
  (on: Icon, off: Icon) =>
  ({ focused, color, size }: { focused: boolean; color: unknown; size: number }) => <Ionicons name={focused ? on : off} color={color as string} size={size} />;

export default function TabsLayout() {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarItemStyle: { minHeight: 44 },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.text3,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: d.tabs.today, tabBarIcon: icon('help-circle', 'help-circle-outline') }} />
      <Tabs.Screen name="world" options={{ title: d.tabs.world, tabBarIcon: icon('earth', 'earth-outline') }} />
      <Tabs.Screen name="leaderboard" options={{ title: d.tabs.leaderboard, tabBarIcon: icon('trophy', 'trophy-outline') }} />
      <Tabs.Screen name="archive" options={{ title: d.tabs.archive, tabBarIcon: icon('calendar', 'calendar-outline') }} />
      <Tabs.Screen name="profile" options={{ title: d.tabs.profile, tabBarIcon: icon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
