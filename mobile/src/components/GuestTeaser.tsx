import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { flag } from '@/lib/countries';
import type { OptionId, Question, TodayResponse } from '@/lib/types';
import { savePendingAnswer } from '@/services/pendingAnswer';
import { optionColors, radius, space, useTheme } from '@/theme';

import { OptionCard } from './OptionCard';
import { Button, Card, SectionTitle, Skeleton, Txt } from './ui';

export function GuestTeaser({ teaser, question }: { teaser: TodayResponse['teaser']; question?: Question | null }) {
  const { d, lang } = useI18n();
  const { colors, isDark } = useTheme();
  const { leaveGuest } = useAuth();
  const options = question?.type === 'choice' ? question.options ?? [] : [];
  // Guests may pick an option; it is remembered locally and they are sent to sign-in (nothing is submitted).
  const pick = async (id: OptionId) => {
    if (question) await savePendingAnswer(question.id, id);
    leaveGuest();
  };
  const rows = teaser.length ? teaser.slice(0, 3) : [{ nickname: '•••', country: '', likes: 0 }];

  return (
    <View style={{ gap: space(3) }}>
      {options.length ? (
        <View style={{ gap: space(3) }}>
          <SectionTitle>{d.today.chooseOption}</SectionTitle>
          <Txt v="small" tone="text2">
            {d.entry.guestPick}
          </Txt>
          {options.map((o) => (
            <OptionCard
              key={o.id}
              label={o[lang] || o.en}
              letter={o.id.toUpperCase()}
              color={optionColors[o.id]}
              selected={false}
              role="button"
              hint={d.entry.guestPickA11y}
              onPress={() => pick(o.id)}
            />
          ))}
        </View>
      ) : null}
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
            {d.today.guestTitle}
          </Txt>
          <Txt v="small" tone="text2" style={{ textAlign: 'center' }}>
            {d.today.guestBody}
          </Txt>
          <Button title={d.today.guestCta} onPress={leaveGuest} style={{ alignSelf: 'stretch', marginTop: space(2) }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cta: { alignItems: 'center', justifyContent: 'center', padding: space(6), gap: space(2) },
});
