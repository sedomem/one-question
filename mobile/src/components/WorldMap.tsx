import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import world from 'world-atlas/countries-110m.json';

import { NAME_TO_ALPHA2, NUMERIC_TO_ALPHA2 } from '@/lib/countries';
import type { Bucket, OptionId } from '@/lib/types';
import { optionColors, useTheme } from '@/theme';

type Feat = { code: string; geom: any };

const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const FEATURES: Feat[] = (feature(topo, topo.objects.countries) as any).features
  .map((f: any) => ({ code: NUMERIC_TO_ALPHA2[f.id] ?? NAME_TO_ALPHA2[f.properties?.name] ?? '', geom: f }))
  .filter((f: Feat) => f.code !== 'AQ');

const ASPECT = 0.52;

function mix(hexA: string, hexB: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hexA);
  const b = p(hexB);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export type MapMode = 'leading' | 'participation';

function leadingOption(b: Bucket): OptionId | null {
  let best: OptionId | null = null;
  let n = 0;
  (['a', 'b', 'c', 'd'] as OptionId[]).forEach((k) => {
    if ((b[k] ?? 0) > n) {
      n = b[k] ?? 0;
      best = k;
    }
  });
  return best;
}

function WorldMapBase({
  width,
  byCountry,
  mode,
  selected,
  onSelect,
}: {
  width: number;
  byCountry: Record<string, Bucket>;
  mode: MapMode;
  selected?: string | null;
  onSelect: (code: string) => void;
}) {
  const { colors, isDark } = useTheme();
  const height = Math.round(width * ASPECT);

  const paths = useMemo(() => {
    const projection = geoNaturalEarth1().fitSize([width, height], { type: 'FeatureCollection', features: FEATURES.map((f) => f.geom) } as any);
    const gen = geoPath(projection);
    return FEATURES.map((f) => ({ code: f.code, d: gen(f.geom) ?? '' }));
  }, [width, height]);

  const max = useMemo(() => Math.max(1, ...Object.values(byCountry).map((b) => b.total ?? 0)), [byCountry]);
  const empty = colors.mapEmpty;

  const fillFor = (code: string) => {
    const b = byCountry[code];
    if (!b || !b.total) return empty;
    if (mode === 'participation') {
      const t = 0.25 + 0.75 * (Math.log(1 + b.total) / Math.log(1 + max));
      return mix(empty.startsWith('#') ? empty : '#22374F', colors.primary, t);
    }
    const lead = leadingOption(b);
    return lead ? optionColors[lead] : empty;
  };

  return (
    <View style={{ width, height }} accessibilityRole="image">
      <Svg width={width} height={height}>
        <G>
          {paths.map((p, i) => (
            <Path
              key={`${p.code}-${i}`}
              d={p.d}
              fill={fillFor(p.code)}
              stroke={p.code && p.code === selected ? colors.text : isDark ? colors.bg : '#FFFFFF'}
              strokeWidth={p.code && p.code === selected ? 1.5 : 0.5}
              onPress={p.code ? () => onSelect(p.code) : undefined}
            />
          ))}
        </G>
      </Svg>
    </View>
  );
}

export const WorldMap = memo(WorldMapBase);
export const MAP_ASPECT = ASPECT;
