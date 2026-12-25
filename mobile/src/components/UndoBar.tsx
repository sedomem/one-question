import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

/** Bar above the tab bar: "Your answer: X · Undo" with a shrinking line, then a short sending state. */
export function UndoBar({ option, durationMs, onUndo }: { option: string; durationMs: number; onUndo?: () => void }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const left = useSharedValue(1);
  const waiting = !!onUndo;

  useEffect(() => {
    left.value = 1;
    if (waiting && !reduced) left.value = withTiming(0, { duration: durationMs, easing: Easing.linear });
    // Restarts when another option is tapped.
  }, [option, waiting, reduced, durationMs, left]);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: left.value }] }));

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
      <Txt v="small" style={{ flex: 1 }} numberOfLines={2} accessibilityLiveRegion="polite">
        {waiting ? f(d.flow.chosen, { option }) : d.flow.sending}
      </Txt>
      {waiting ? (
        <Pressable onPress={onUndo} hitSlop={12} accessibilityRole="button" accessibilityLabel={d.flow.undo} style={styles.undo}>
          <Txt v="h3" tone="primary">
            {d.flow.undo}
          </Txt>
        </Pressable>
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
      {waiting ? <Animated.View style={[styles.line, { backgroundColor: colors.primary }, line]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: space(4),
    right: space(4),
    bottom: space(3),
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
  },
  undo: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, transformOrigin: 'left' },
});
