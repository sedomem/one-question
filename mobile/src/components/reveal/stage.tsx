import * as Haptics from 'expo-haptics';
import { type ReactNode, type RefObject, useCallback, useEffect, useRef } from 'react';
import { type HostInstance, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type WithTimingConfig,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { HAPTICS, LAND_AT, OPEN_AT, type Pulse, type RevealKind, TIMING } from '@/lib/reveal';
import { useTheme } from '@/theme';

/** Progress of the reveal. Everything on screen is derived from these on the UI thread. */
export interface Stage {
  /** 0→1 the options that were not chosen step back. */
  recede: SharedValue<number>;
  /** 0→1 linear; the one opening movement. 1 = the dot has landed. */
  open: SharedValue<number>;
  /** 0→1 after the landing: verdict, other cards. */
  settle: SharedValue<number>;
  /** Scale of the dot while it waits under the question mark. */
  beat: SharedValue<number>;
  /** Place kept for the dot in the chosen option's lane. */
  slot: RefObject<HostInstance | null>;
  onSlotLayout: () => void;
}

export const MY_DOT = 14;
/** The question mark of the logo (viewBox units), scaled so that its own dot is exactly MY_DOT wide. */
const Q = { x: 184, y: 134, w: 144, h: 178, dotX: 256, dotY: 344, dotR: 21 };
const S = MY_DOT / (Q.dotR * 2);
export const MARK_H = Math.ceil((Q.dotY + Q.dotR - Q.y) * S);

const out = Easing.bezier(0.23, 1, 0.32, 1);
const cfg = (duration: number, easing: WithTimingConfig['easing'] = out): WithTimingConfig => ({ duration, easing, reduceMotion: ReduceMotion.Never });

const FEEL = {
  soft: Haptics.ImpactFeedbackStyle.Soft,
  light: Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
};
const pulse = (style: Pulse['style']) => Haptics.impactAsync(FEEL[style]).catch(() => {});

export function playHaptics(kind: RevealKind): () => void {
  const timers = HAPTICS[kind].map((p) => (p.at ? setTimeout(() => pulse(p.style), p.at) : void pulse(p.style)));
  return () => timers.forEach((t) => t && clearTimeout(t));
}

/** Runs the choreography once on mount when `active`. `onLand` fires on the frame the dot reaches its place. */
export function useStage(active: boolean, onLand: () => void) {
  const recede = useSharedValue(active ? 0 : 1);
  const open = useSharedValue(active ? 0 : 1);
  const settle = useSharedValue(active ? 0 : 1);
  const beat = useSharedValue(1);
  const slot = useRef<HostInstance | null>(null);
  const root = useRef<HostInstance | null>(null);
  const target = useSharedValue<{ x: number; y: number } | null>(null);
  const land = useRef(onLand);
  useEffect(() => {
    land.current = onLand;
  });
  const landed = useCallback(() => land.current(), []);

  // Slot and root may be laid out in either order, so both report here.
  const onSlotLayout = useCallback(() => {
    if (!slot.current || !root.current) return;
    slot.current.measureLayout(
      root.current,
      (x: number, y: number) => target.set({ x, y }),
      () => {},
    );
  }, [target]);

  useEffect(() => {
    if (!active) return;
    pulse('light');
    recede.set(withTiming(1, cfg(TIMING.recede)));
    beat.set(
      withDelay(
        TIMING.recede,
        withSequence(withTiming(1.55, cfg(TIMING.hold * 0.45)), withTiming(1, cfg(TIMING.hold * 0.55, Easing.inOut(Easing.quad)))),
        ReduceMotion.Never,
      ),
    );
    open.set(
      withDelay(
        OPEN_AT,
        withTiming(1, cfg(TIMING.open, Easing.linear), (finished) => {
          if (finished) scheduleOnRN(landed);
        }),
        ReduceMotion.Never,
      ),
    );
    settle.set(withDelay(LAND_AT, withTiming(1, cfg(TIMING.settle)), ReduceMotion.Never));
    // Plays once: `active` is latched by the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stage: Stage | undefined = active ? { recede, open, settle, beat, slot, onSlotLayout } : undefined;
  return { stage, root, target, onRootLayout: onSlotLayout };
}

const easeOut = (p: number) => {
  'worklet';
  return 1 - Math.pow(1 - p, 3);
};
const easeInOut = (p: number) => {
  'worklet';
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
};
const span = (p: number, from: number, to: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (p - from) / (to - from)));
};

type BoxProps = { stage?: Stage; style?: ViewStyle | ViewStyle[]; children?: ReactNode };

/** Content that arrives after the landing (`settle`) or towards the end of the opening (`open`). */
export function Arrive({ stage, on = 'settle', style, children }: BoxProps & { on?: 'settle' | 'open' }) {
  return stage ? (
    <ArriveMoving stage={stage} on={on} style={style}>
      {children}
    </ArriveMoving>
  ) : (
    <View style={style}>{children}</View>
  );
}

function ArriveMoving({ stage, on, style, children }: BoxProps & { stage: Stage; on: 'settle' | 'open' }) {
  const { open, settle } = stage;
  const moving = useAnimatedStyle(() => {
    const p = on === 'open' ? easeOut(span(open.get(), 0.55, 1)) : settle.get();
    return { opacity: p, transform: [{ translateY: (1 - p) * 6 }] };
  });
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** Option row: steps back while the dot waits, returns with the opening. The chosen one stays put. */
export function Recede({ stage, mine, style, children }: BoxProps & { mine: boolean }) {
  return stage && !mine ? (
    <RecedeMoving stage={stage} style={style}>
      {children}
    </RecedeMoving>
  ) : (
    <View style={style}>{children}</View>
  );
}

function RecedeMoving({ stage, style, children }: BoxProps & { stage: Stage }) {
  const { recede, open } = stage;
  const moving = useAnimatedStyle(() => {
    const back = recede.get() * (1 - easeOut(span(open.get(), 0, 0.6)));
    return { opacity: 1 - back * 0.68, transform: [{ scale: 1 - back * 0.035 }] };
  });
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** Percentage fill. Only the transform moves, so the row is never laid out again. */
export function Fill({ stage, value, color }: { stage?: Stage; value: number; color: string }) {
  const style: ViewStyle = { position: 'absolute', left: 0, top: 0, bottom: 0, width: `${value}%`, borderRadius: 999, backgroundColor: color };
  return stage ? <FillMoving stage={stage} style={style} /> : <View style={style} />;
}

function FillMoving({ stage, style }: { stage: Stage; style: ViewStyle }) {
  const { open } = stage;
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: `${(easeInOut(open.get()) - 1) * 100}%` }] }));
  return <Animated.View style={[style, moving]} />;
}

/** One person of the crowd, arriving in turn. */
export function Arriving({ stage, order, style }: { stage: Stage; order: number; style: ViewStyle }) {
  const { open } = stage;
  const moving = useAnimatedStyle(() => {
    const from = Math.min(0.6, 0.12 + order * 0.04);
    const p = easeOut(span(open.get(), from, from + 0.35));
    return { opacity: p, transform: [{ translateX: (1 - p) * 10 }] };
  });
  return <Animated.View style={[style, moving]} />;
}

/** The place in the lane that belongs to the user's dot. Filled the moment the flying dot arrives. */
export function MyDot({ stage, color, ring, style }: { stage?: Stage; color: string; ring: string; style?: ViewStyle }) {
  const base = [styles.dot, { backgroundColor: color, borderColor: ring }, style];
  return stage ? <MyDotSlot stage={stage} style={base as ViewStyle[]} /> : <View style={base} />;
}

function MyDotSlot({ stage, style }: { stage: Stage; style: ViewStyle[] }) {
  const { open } = stage;
  const shown = useAnimatedStyle(() => ({ opacity: open.get() >= 1 ? 1 : 0 }));
  return <Animated.View ref={stage.slot as any} collapsable={false} onLayout={stage.onSlotLayout} style={[style, shown]} />;
}

/** The question mark whose dot is the user's answer; the dot leaves it and falls into the crowd. */
export function FlyingMark({
  stage,
  target,
  width,
  headH,
  color,
  ring,
}: {
  stage: Stage;
  target: SharedValue<{ x: number; y: number } | null>;
  width: number;
  headH: number;
  color: string;
  ring: string;
}) {
  const { colors } = useTheme();
  const { recede, open, settle, beat } = stage;
  const top = Math.max(0, (headH - MARK_H) / 2);
  const startX = width / 2 - MY_DOT / 2;
  const startY = top + (Q.dotY - Q.dotR - Q.y) * S;

  const hook = useAnimatedStyle(() => {
    const gone = easeOut(span(open.get(), 0.05, 0.4));
    return { opacity: recede.get() * (1 - gone), transform: [{ translateY: (1 - recede.get()) * 6 - gone * 6 }] };
  });
  const dot = useAnimatedStyle(() => {
    const p = open.get();
    const t = target.get();
    const end = t ?? { x: startX, y: startY };
    // Sideways it glides, downwards it falls: together a single arc.
    return {
      opacity: p >= 1 || (!t && p > 0) ? 0 : recede.get(),
      transform: [
        { translateX: startX + (end.x - startX) * easeInOut(p) },
        { translateY: startY + (end.y - startY) * Math.pow(p, 1.9) },
        { scale: beat.get() },
      ],
    };
  });
  const ripple = useAnimatedStyle(() => {
    const p = settle.get();
    const t = target.get();
    return {
      opacity: t && p > 0 && p < 1 ? 0.55 * (1 - p) : 0,
      transform: [{ translateX: t?.x ?? 0 }, { translateY: t?.y ?? 0 }, { scale: 1 + p * 1.9 }],
    };
  });

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: 'absolute', top, left: width / 2 - (Q.w * S) / 2 }, hook]}>
        <Svg width={Q.w * S} height={Q.h * S} viewBox={`${Q.x} ${Q.y} ${Q.w} ${Q.h}`}>
          <Path
            d="M204 212C204 176 228 154 256 154C288 154 308 176 308 202C308 224 294 238 276 250C262 259 256 268 256 292"
            fill="none"
            stroke={colors.text2}
            strokeWidth={36}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.dot, styles.free, { borderColor: color }, ripple]} />
      <Animated.View style={[styles.dot, styles.free, { backgroundColor: color, borderColor: ring }, dot]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: MY_DOT, height: MY_DOT, borderRadius: MY_DOT / 2, borderWidth: 2.5 },
  free: { position: 'absolute', left: 0, top: 0 },
});
