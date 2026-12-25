import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { linkOutcome } from '@/lib/friends';
import type { FriendLink } from '@/lib/types';
import { space, useTheme } from '@/theme';

/** One link: who (on-device label), which question, and how the guesses went. */
export function LinkRow({ link, label }: { link: FriendLink; label?: string }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const t = d.features;
  const o = linkOutcome(link);
  const right = o.correct > 0;
  const result =
    o.guesses === 0 ? t.friendWaiting : o.guesses === 1 ? (right ? t.friendRight : t.friendWrong) : f(t.friendRightOf, { n: o.guesses, c: o.correct });
  const same = o.same === 0 ? '' : o.guesses === 1 ? t.friendSame : f(t.friendSameOf, { n: o.same });
  return (
    <View accessible style={[styles.row, { borderTopColor: colors.border }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontWeight: '700' }} numberOfLines={1}>
          {label ?? t.friendSomeone}
        </Txt>
        {link.questionText ? (
          <Txt v="small" tone="text2" numberOfLines={1}>
            {link.questionText}
          </Txt>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons
            name={o.guesses === 0 ? 'time-outline' : right ? 'checkmark-circle' : 'close-circle-outline'}
            size={16}
            color={right ? colors.success : colors.text3}
          />
          <Txt v="small" tone={o.guesses === 0 ? 'text2' : 'text'} style={{ fontWeight: '700' }}>
            {result}
          </Txt>
        </View>
        {same ? (
          <Txt v="small" tone="text2">
            {same}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3), borderTopWidth: StyleSheet.hairlineWidth },
});
