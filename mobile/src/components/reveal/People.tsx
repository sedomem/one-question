import { View } from 'react-native';

import type { Bucket, QuestionOption } from '@/lib/types';
import { optionColors } from '@/theme';

import { Arriving, MyDot, MY_DOT, type Stage } from './stage';

const DOT = 10;
const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, minHeight: MY_DOT } as const;
const person = (backgroundColor: string) => ({ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor });

/** One dot per person. The user's own is larger, ringed, and stands at the end of the line. */
export function People({ count, color, ring, mine, stage }: { count: number; color: string; ring: string; mine?: boolean; stage?: Stage }) {
  const others = Math.max(0, count - (mine ? 1 : 0));
  return (
    <View style={row}>
      {Array.from({ length: others }, (_, i) =>
        stage ? <Arriving key={i} stage={stage} order={i} style={person(color)} /> : <View key={i} style={person(color)} />,
      )}
      {mine ? <MyDot stage={stage} color={color} ring={ring} /> : null}
    </View>
  );
}

/** A small mixed group in one line, coloured by option (breakdown and age rows). */
export function Crowd({ bucket, options }: { bucket: Partial<Bucket>; options: QuestionOption[] }) {
  return (
    <View style={[row, { flex: 1 }]}>
      {options.flatMap((o) => Array.from({ length: bucket[o.id] ?? 0 }, (_, i) => <View key={`${o.id}${i}`} style={person(optionColors[o.id])} />))}
    </View>
  );
}
