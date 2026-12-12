import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { Breakdown } from '@/components/Breakdown';
import { DiscoverButton } from '@/components/DiscoverButton';
import { ResultBars } from '@/components/ResultBars';
import { Sheet } from '@/components/Sheet';
import { SignInGate } from '@/components/SignInGate';
import { Card, Segmented, SectionTitle, Skeleton, SkeletonCard, StateView, Txt } from '@/components/ui';
import { type MapMode, WorldMap } from '@/components/WorldMap';
import { fetchStats, fetchToday } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import { AGE_GROUPS, GENDERS } from '@/lib/types';
import { optionColors, space, useTheme } from '@/theme';

export default function WorldScreen() {
  const { user } = useAuth();
  if (!user) return <SignInGate />;
  return <World />;
}

function World() {
  const { d, f, lang, loc, errorText } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<MapMode>('leading');
  const [selected, setSelected] = useState<string | null>(null);
  const { me, meStatus, refreshMe } = useAuth();
  const answered = !!me?.answeredToday;
  const meLoading = !me && meStatus === 'loading';

  // Today's stats are only for those who answered (server enforces ANSWER_FIRST too).
  const data = useAsync(
    async () => {
      const t = await fetchToday(lang);
      const stats = t.question ? await fetchStats(t.question.id) : null;
      return { question: t.question, stats };
    },
    [lang],
    answered,
  );

  const q = data.data?.question;
  const stats = data.data?.stats;
  const options = q?.options ?? [];
  const effMode: MapMode = options.length ? mode : 'participation';

  const topCountries = useMemo(
    () =>
      Object.entries(stats?.byCountry ?? {})
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 10),
    [stats],
  );

  const sel = selected ? stats?.byCountry?.[selected] : undefined;
  const cityRows = useMemo(
    () =>
      Object.entries(stats?.byCity ?? {})
        .filter(([k]) => selected && k.startsWith(`${selected}|`))
        .sort((a, b) => b[1].total - a[1].total)
        .map(([k, b]) => ({ key: k, label: k.slice(k.indexOf('|') + 1), bucket: b })),
    [stats, selected],
  );

  const mapW = width - space(8);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}
        refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={answered ? data.refresh : () => void refreshMe()} tintColor={colors.primary} />}>
        <Txt v="title" accessibilityRole="header">
          {d.world.title}
        </Txt>
        {meLoading || (data.loading && !data.data) ? (
          <>
            <Skeleton h={mapW * 0.52} r={16} />
            <SkeletonCard />
          </>
        ) : !answered ? (
          <StateView title={d.errors.ANSWER_FIRST} />
        ) : data.error && !data.data ? (
          <StateView title={errorText(data.error)} action={d.common.retry} onAction={data.reload} />
        ) : !q || !stats?.total ? (
          <StateView title={d.world.noData} />
        ) : (
          <>
            <Txt tone="text2" numberOfLines={3}>
              {loc(q.text)}
            </Txt>
            <DiscoverButton questionId={q.id} />
            {options.length ? (
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'leading', label: d.world.leading },
                  { value: 'participation', label: d.world.participation },
                ]}
              />
            ) : null}
            <Card style={{ padding: space(2) }}>
              <WorldMap width={mapW - space(4)} byCountry={stats.byCountry ?? {}} mode={effMode} selected={selected} onSelect={setSelected} />
            </Card>
            {effMode === 'leading' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
                {options.map((o) => (
                  <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: optionColors[o.id] }} />
                    <Txt v="small" tone="text2">
                      {o[lang] || o.en}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                <Txt v="tiny" tone="text3">
                  {d.world.fewer}
                </Txt>
                <View style={{ flex: 1, height: 8, borderRadius: 4, flexDirection: 'row', overflow: 'hidden' }}>
                  {[0.25, 0.45, 0.65, 0.85, 1].map((o) => (
                    <View key={o} style={{ flex: 1, backgroundColor: colors.primary, opacity: o }} />
                  ))}
                </View>
                <Txt v="tiny" tone="text3">
                  {d.world.more}
                </Txt>
              </View>
            )}
            <Txt v="small" tone="text3" style={{ textAlign: 'center' }}>
              {d.world.tapHint}
            </Txt>

            <Card>
              <SectionTitle>{d.world.topCountries}</SectionTitle>
              {topCountries.map(([cc, b], i) => (
                <Pressable
                  key={cc}
                  onPress={() => setSelected(cc)}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 }}>
                  <Txt v="small" tone="text3" style={{ width: 20 }}>
                    {i + 1}
                  </Txt>
                  <Txt style={{ flex: 1 }} numberOfLines={1}>
                    {flag(cc)} {countryName(cc, lang)}
                  </Txt>
                  <Txt v="small" tone="text2">
                    {f(d.world.answers, { n: b.total.toLocaleString() })}
                  </Txt>
                </Pressable>
              ))}
            </Card>

            <Card>
              <SectionTitle>{d.world.gender}</SectionTitle>
              <Breakdown
                options={options}
                emptyText={d.world.notEnough}
                rows={GENDERS.map((g) => ({ key: g, label: d.gender[g], bucket: stats.byGender?.[g] ?? { total: 0 } }))}
              />
            </Card>
            <Card>
              <SectionTitle>{d.world.age}</SectionTitle>
              <Breakdown
                options={options}
                emptyText={d.world.notEnough}
                rows={AGE_GROUPS.map((a) => ({ key: a, label: a, bucket: stats.byAge?.[a] ?? { total: 0 } }))}
              />
            </Card>
          </>
        )}
      </ScrollView>

      <Sheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${flag(selected)} ${countryName(selected, lang)}` : ''}
        scroll>
        {sel?.total ? (
          <View style={{ gap: space(4) }}>
            <Txt tone="text2">{f(d.world.answers, { n: sel.total.toLocaleString() })}</Txt>
            {options.length ? <ResultBars options={options} bucket={sel} compact /> : null}
            <View>
              <SectionTitle>{d.world.cities}</SectionTitle>
              <Breakdown rows={cityRows} options={options} emptyText={d.world.noCities} />
            </View>
          </View>
        ) : (
          <Txt tone="text2">{d.world.noData}</Txt>
        )}
      </Sheet>
    </SafeAreaView>
  );
}
