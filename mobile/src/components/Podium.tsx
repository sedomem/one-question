import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';

import { radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

export interface PodiumItem {
  key: string;
  title: string;
  subtitle?: string;
  value: string;
  initial: string;
  mine?: boolean;
}

const MEDALS = ['#FFC94D', '#C9D3DE', '#E0A06A'];
const HEIGHTS = [112, 84, 64];
const ORDER = [1, 0, 2]; // 2nd, 1st, 3rd

function PodiumBase({ items }: { items: PodiumItem[] }) {
  const { colors } = useTheme();
  if (!items.length) return null;
  return (
    <View style={styles.row}>
      {ORDER.map((rank) => {
        const it = items[rank];
        if (!it) return <View key={rank} style={{ flex: 1 }} />;
        const medal = MEDALS[rank];
        return (
          <Animated.View
            key={it.key}
            entering={FadeInUp.delay(rank * 120).springify().damping(15)}
            style={styles.col}
            accessible
            accessibilityLabel={`${rank + 1}. ${it.title}, ${it.value}`}>
            <View style={[styles.avatar, { borderColor: medal, backgroundColor: it.mine ? colors.primary : colors.surface2, width: rank === 0 ? 64 : 52, height: rank === 0 ? 64 : 52 }]}>
              <Txt v={rank === 0 ? 'title' : 'h3'} tone={it.mine ? 'onPrimary' : 'text'}>
                {it.initial}
              </Txt>
            </View>
            <Txt v="small" numberOfLines={1} style={{ fontWeight: '700', maxWidth: '100%' }}>
              {it.title}
            </Txt>
            {it.subtitle ? (
              <Txt v="tiny" tone="text3" numberOfLines={1}>
                {it.subtitle}
              </Txt>
            ) : null}
            <View style={[styles.step, { height: HEIGHTS[rank], backgroundColor: medal + '2E', borderColor: medal + '88' }]}>
              <Txt v="title" style={{ color: medal }}>
                {rank + 1}
              </Txt>
              <Txt v="small" style={{ fontWeight: '700' }} numberOfLines={1}>
                {it.value}
              </Txt>
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

export const Podium = memo(PodiumBase);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space(2), paddingTop: space(2), paddingBottom: space(4) },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  avatar: { borderRadius: 999, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  step: {
    alignSelf: 'stretch',
    borderTopLeftRadius: radius.control,
    borderTopRightRadius: radius.control,
    borderWidth: 1,
    borderBottomWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    gap: 2,
  },
});
