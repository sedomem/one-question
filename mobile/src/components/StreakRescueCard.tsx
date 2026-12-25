import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppConfig } from '@/hooks/AppConfig';
import { useI18n } from '@/i18n';
import { utcDate } from '@/lib/date';
import { rescuableStreak } from '@/lib/streak';
import type { MeResponse } from '@/lib/types';
import { space, useTheme } from '@/theme';

import { Button, Card, Txt } from './ui';

/** Before answering, when yesterday was missed: points to the freeze flow in Profile. No ad is ever opened from here. */
export function StreakRescueCard({ me }: { me: MeResponse }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const config = useAppConfig();
  const n = rescuableStreak(me, utcDate());
  // Freezes can only be earned while rewarded ads are on.
  if (!n || config.data?.adsEnabled === false) return null;
  return (
    <Card style={{ gap: space(3), borderColor: colors.accent + '88' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <View style={[styles.icon, { backgroundColor: colors.accent + '22' }]}>
          <Ionicons name="flame" size={26} color={colors.accent} />
          <View style={[styles.snow, { backgroundColor: colors.surface }]}>
            <Ionicons name="snow" size={14} color={colors.primary} />
          </View>
        </View>
        <Txt v="h3" accessibilityRole="header" style={{ flex: 1 }}>
          {f(d.features.rescueTitle, { n })}
        </Txt>
      </View>
      <Txt tone="text2">{d.features.rescueBody}</Txt>
      <Txt v="small" tone="text2">
        {d.features.rescueNote}
      </Txt>
      <Button kind="secondary" title={d.features.rescueCta} onPress={() => router.navigate('/profile')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  snow: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
