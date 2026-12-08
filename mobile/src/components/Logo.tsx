import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="56 56 400 400" accessibilityLabel="One Question">
      <Defs>
        <LinearGradient id="g" x1="0.15" y1="0" x2="0.85" y2="1">
          <Stop offset="0" stopColor="#3CAFF6" />
          <Stop offset="1" stopColor="#1478D4" />
        </LinearGradient>
      </Defs>
      <Circle cx="256" cy="256" r="200" fill="url(#g)" />
      <G fill="none" stroke="#fff" strokeOpacity={0.2} strokeWidth={8}>
        <Ellipse cx="256" cy="256" rx="92" ry="191" />
        <Path d="M66 256H446M92 160H420M92 352H420" />
      </G>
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
  );
}
