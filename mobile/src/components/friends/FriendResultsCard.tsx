import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Txt } from '@/components/ui';
import { useNewGuesses } from '@/hooks/friends';
import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

import { LinkRow } from './LinkRow';

const MAX_ROWS = 3;

/** Guesses that came in since last time (e.g. after tapping the push), shown until dismissed. Nothing new → nothing rendered. */
export function FriendResultsCard() {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const { fresh, labels, dismiss } = useNewGuesses(lang);
  if (!fresh.length) return null;
  const more = fresh.length - MAX_ROWS;
  return (
    <Card style={{ paddingVertical: space(2), borderColor: colors.accent + '88' }}>
      <View style={styles.head}>
        <Ionicons name="eye-outline" size={20} color={colors.accent} />
        <Txt v="h3" accessibilityRole="header" style={{ flex: 1 }}>
          {d.features.friendNewTitle}
        </Txt>
        <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={d.common.close} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.text2} />
        </Pressable>
      </View>
      {fresh.slice(0, MAX_ROWS).map((l) => (
        <LinkRow key={l.code} link={l} label={labels[l.code]} />
      ))}
      {more > 0 ? (
        <Txt v="small" tone="text2" style={{ paddingBottom: space(2) }}>
          {f(d.features.friendNewMore, { n: more })}
        </Txt>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  close: { width: 44, height: 44, marginRight: -space(3), alignItems: 'center', justifyContent: 'center' },
});
