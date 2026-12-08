import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

const AEllipse = Animated.createAnimatedComponent(Ellipse);

/** Brand globe with spinning meridians and a floating question mark. */
export function AnimatedGlobe({ size = 200 }: { size?: number }) {
  const spin = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1, false);
    float.value = withRepeat(
      withSequence(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) })),
      -1,
    );
  }, [spin, float]);

  // Two meridians phase-shifted to fake rotation.
  const m1 = useAnimatedProps(() => ({ rx: Math.abs(Math.cos(spin.value * Math.PI)) * 190 + 2 }));
  const m2 = useAnimatedProps(() => ({ rx: Math.abs(Math.cos(spin.value * Math.PI + Math.PI / 2)) * 190 + 2 }));
  const qStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * float.value }, { rotate: `${(float.value - 0.5) * 8}deg` }] }));

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 512 512" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
            <Stop offset="0.6" stopColor="#3CAFF6" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#3CAFF6" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="globe" x1="0.15" y1="0" x2="0.85" y2="1">
            <Stop offset="0" stopColor="#3CAFF6" />
            <Stop offset="1" stopColor="#1478D4" />
          </LinearGradient>
        </Defs>
        <Circle cx="256" cy="256" r="256" fill="url(#halo)" />
        <Circle cx="256" cy="256" r="196" fill="url(#globe)" />
        <G fill="none" stroke="#fff" strokeOpacity={0.22} strokeWidth={7}>
          <AEllipse cx="256" cy="256" ry="194" animatedProps={m1} />
          <AEllipse cx="256" cy="256" ry="194" animatedProps={m2} />
          <Path d="M66 256H446M92 160H420M92 352H420" />
        </G>
      </Svg>
      <Animated.View style={[{ position: 'absolute', width: size, height: size }, qStyle]}>
        <Svg width={size} height={size} viewBox="0 0 512 512">
          <Path
            d="M204 212C204 176 228 154 256 154C288 154 308 176 308 202C308 224 294 238 276 250C262 259 256 268 256 292"
            fill="none"
            stroke="#fff"
            strokeWidth={36}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="256" cy="344" r="21" fill="#fff" />
        </Svg>
      </Animated.View>
    </View>
  );
}
