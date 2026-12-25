import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useI18n } from '@/i18n';
import { flag } from '@/lib/countries';
import type { TodayResponse } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

import { Button, Card, SectionTitle, Skeleton, Txt } from './ui';

/** Questions answered in writing need an account: a blurred look at today's top answers with a sign-in button. */
export function GuestTeaser({ teaser }: { teaser: TodayResponse['teaser'] }) {
  const { d } = useI18n();
  const { colors, isDark } = useTheme();
  const rows = teaser.length ? teaser.slice(0, 3) : [{ nickname: '•••', country: '', likes: 0 }];

  return (
    <View style={{ gap: space(3) }}>
      <SectionTitle>{d.today.teaserTitle}</SectionTitle>
      <View style={{ borderRadius: radius.card, overflow: 'hidden', minHeight: 300 }}>
        <View style={{ gap: space(2) }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {rows.map((t, i) => (
            <Card key={i} style={{ gap: space(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                <Txt v="h3">{flag(t.country)}</Txt>
                <Txt v="h3" style={{ flex: 1 }}>
                  {t.nickname}
                </Txt>
                <Ionicons name="heart" size={16} color={colors.danger} />
                <Txt v="small" tone="text2">
                  {t.likes}
                </Txt>
              </View>
              <Skeleton h={12} w="90%" />
              <Skeleton h={12} w="60%" />
            </Card>
          ))}
        </View>
        <BlurView intensity={28} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.cta]}>
          <Ionicons name="lock-closed" size={28} color={colors.primary} />
          <Txt v="h3" style={{ textAlign: 'center' }}>
            {d.flow.textTitle}
          </Txt>
          <Txt v="small" tone="text2" style={{ textAlign: 'center' }}>
            {d.flow.textBody}
          </Txt>
          <Button title={d.today.guestCta} onPress={() => router.push('/sign-in')} style={{ alignSelf: 'stretch', marginTop: space(2) }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cta: { alignItems: 'center', justifyContent: 'center', padding: space(6), gap: space(2) },
});
