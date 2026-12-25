import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  type TextProps,
  type TextStyle,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { useI18n } from '@/i18n';
import { radius, space, type as typo, useTheme } from '@/theme';

type Variant = keyof typeof typo;
type Tone = 'text' | 'text2' | 'text3' | 'primary' | 'accent' | 'danger' | 'success' | 'onPrimary';

export function Txt({ v = 'body', tone = 'text', style, ...rest }: TextProps & { v?: Variant; tone?: Tone }) {
  const { colors } = useTheme();
  return <Text maxFontSizeMultiplier={1.6} {...rest} style={[typo[v], { color: colors[tone] }, style]} />;
}

export function Card({ style, children, ...rest }: ViewProps) {
  const { colors } = useTheme();
  return (
    <View
      {...rest}
      style={[
        { backgroundColor: colors.surface, borderRadius: radius.card, padding: space(4), borderWidth: 1, borderColor: colors.border },
        style,
      ]}>
      {children}
    </View>
  );
}

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  haptic?: boolean;
}

export function Button({ title, kind = 'primary', loading, icon, style, disabled, haptic, onPress, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const bg =
    kind === 'primary' ? colors.primary : kind === 'danger' ? colors.danger : kind === 'secondary' ? colors.surface2 : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? colors.onPrimary : kind === 'ghost' ? colors.primary : colors.text;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={(e) => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 1, borderColor: colors.border },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon}
          <Text maxFontSizeMultiplier={1.6} style={[typo.h3, { color: fg, fontSize: 16, flexShrink: 1, textAlign: 'center' }]} numberOfLines={2}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  style,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.seg, { backgroundColor: colors.surface2 }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, on && { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
            <Txt v="small" tone={on ? 'text' : 'text2'} numberOfLines={1} style={{ fontWeight: on ? '700' : '500' }}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary + '22' : colors.surface },
      ]}>
      <Txt v="small" tone={selected ? 'primary' : 'text2'}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Skeleton({ h = 16, w = '100%', r = 8, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: ViewStyle }) {
  const { colors } = useTheme();
  const a = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: colors.surface2, opacity: a }, style]} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  const { d } = useI18n();
  return (
    <Card style={{ gap: space(3) }} accessibilityLabel={d.common.loading}>
      <Skeleton h={22} w="70%" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} h={44} r={12} />
      ))}
    </Card>
  );
}

export function StateView({
  title,
  body,
  action,
  onAction,
  icon,
}: {
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
  icon?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.state}>
      {icon ?? (
        <View style={[styles.stateIcon, { backgroundColor: colors.surface2 }]}>
          <Ionicons name="planet-outline" size={32} color={colors.primary} />
        </View>
      )}
      <Txt v="title" style={{ textAlign: 'center' }}>
        {title}
      </Txt>
      {body ? (
        <Txt tone="text2" style={{ textAlign: 'center' }}>
          {body}
        </Txt>
      ) : null}
      {action && onAction ? <Button title={action} onPress={onAction} style={{ alignSelf: 'stretch', marginTop: space(2) }} /> : null}
    </View>
  );
}

export function SectionTitle({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const { upper } = useI18n(); // locale-aware: avoids Turkish dotted İ in English text on tr devices
  return (
    <Txt v="tiny" tone="text3" style={[{ letterSpacing: 0.8, marginBottom: space(2) }, style]}>
      {typeof children === 'string' ? upper(children) : children}
    </Txt>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 52,
    borderRadius: radius.control,
    paddingHorizontal: space(5),
    paddingVertical: space(1),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
  },
  seg: { flexDirection: 'row', borderRadius: radius.control, padding: 3 },
  segItem: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 6 },
  chip: { paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: 1, minHeight: 36, justifyContent: 'center' },
  state: { alignItems: 'center', gap: space(3), padding: space(8) },
  stateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
});
