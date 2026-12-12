import * as Haptics from 'expo-haptics';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

const APressable = Animated.createAnimatedComponent(Pressable);

/** Large tappable answer card with color accent and spring press feedback. */
function OptionCardBase({
  label,
  color,
  selected,
  letter,
  onPress,
  role = 'radio',
  hint,
}: {
  label: string;
  color: string;
  selected: boolean;
  letter: string;
  onPress: () => void;
  role?: 'radio' | 'button';
  hint?: string;
}) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <APressable
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPressIn={() => (scale.value = withSpring(0.97, { damping: 20, stiffness: 400 }))}
      onPressOut={() => (scale.value = withSpring(1, { damping: 14, stiffness: 300 }))}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[
        styles.card,
        { borderColor: selected ? color : colors.border, backgroundColor: selected ? color + '24' : colors.surface },
        style,
      ]}>
      <View style={[styles.accent, { backgroundColor: color, opacity: selected ? 1 : 0.55 }]} />
      <View style={[styles.letter, { backgroundColor: selected ? color : color + '22' }]}>
        <Txt v="h3" style={{ color: selected ? '#fff' : color }}>
          {letter}
        </Txt>
      </View>
      <Txt v="h3" style={{ flex: 1, fontWeight: selected ? '800' : '600' }}>
        {label}
      </Txt>
    </APressable>
  );
}

export const OptionCard = memo(OptionCardBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    minHeight: 64,
    paddingVertical: space(3),
    paddingRight: space(4),
    paddingLeft: space(5),
    borderRadius: radius.card,
    borderWidth: 2,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  letter: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
