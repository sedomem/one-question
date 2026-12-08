import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/** Soft radial brand glow rendered behind hero content. */
export function Glow({ color = '#3CAFF6', opacity = 0.35, id = 'glow' }: { color?: string; opacity?: number; id?: string }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: -40, bottom: -40, left: -40, right: -40 }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="45%" rx="55%" ry="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.6" stopColor={color} stopOpacity={opacity * 0.25} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
