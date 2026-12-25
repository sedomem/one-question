import Svg, { Circle, Path } from 'react-native-svg';

import type { PersonaType } from '@/lib/persona';

type P = [number, number];
const ring = (n: number, r: number, cx = 60, cy = 60, turn = 0): P[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

/** The dot of the logo's question mark is "you"; the other dots are the world. Each type is a different place among them. */
const ART: Record<PersonaType, { me: P; world: P[]; path?: string }> = {
  pulse: { me: [60, 60], world: [...ring(7, 25), ...ring(13, 44, 60, 60, 0.2)] },
  rare: { me: [92, 28], world: [[38, 80], ...ring(6, 14, 38, 80), ...ring(11, 28, 38, 80, 0.3)] },
  route: {
    me: [94, 26],
    world: [[12, 96], [28, 96], [44, 96], [60, 96], [76, 96], [92, 96], [108, 96]],
    path: 'M12 96 C40 90 30 52 56 54 C80 56 70 28 94 26',
  },
  bridge: { me: [60, 48], world: [[22, 72], ...ring(6, 14, 22, 72), [98, 72], ...ring(6, 14, 98, 72)], path: 'M22 72 Q60 24 98 72' },
  regular: { me: [92, 92], world: [[28, 28], [60, 28], [92, 28], [28, 60], [60, 60], [92, 60], [28, 92], [60, 92]] },
  explorer: {
    me: [96, 28],
    world: [[20, 90], [42, 58], [66, 84], [76, 46], [28, 24], [102, 86], [56, 20]],
    path: 'M20 90 L42 58 L66 84 L76 46 L96 28',
  },
  spark: { me: [60, 60], world: [...ring(8, 28), ...ring(8, 46, 60, 60, Math.PI / 8)] },
};

export function PersonaEmblem({ type, size, crowd, me }: { type: PersonaType; size: number; crowd: string; me: string }) {
  const a = ART[type];
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {a.path ? <Path d={a.path} stroke={me} strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
      {a.world.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={5} fill={crowd} fillOpacity={0.75} />
      ))}
      <Circle cx={a.me[0]} cy={a.me[1]} r={16} fill={me} fillOpacity={0.2} />
      <Circle cx={a.me[0]} cy={a.me[1]} r={10} fill={me} />
    </Svg>
  );
}
