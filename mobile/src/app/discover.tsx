import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Compare } from '@/components/Compare';
import { AgeGroups, MineVsWorld, MostDifferent, WorldAnswers } from '@/components/discover/Sections';
import { SignInGate } from '@/components/SignInGate';
import { Skeleton, SkeletonCard, StateView, Txt } from '@/components/ui';
import { fetchDiscover } from '@/hooks/discover';
import { fetchQuestion } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

export default function DiscoverScreen() {
  const { user } = useAuth();
  if (!user) return <SignInGate />;
  return <Discover />;
}

function Discover() {
  const { questionId } = useLocalSearchParams<{ questionId: string }>();
  const { d, loc, errorText } = useI18n();
  const { colors } = useTheme();
  const { me } = useAuth();

  const res = useAsync(
    async () => {
      const [data, question] = await Promise.all([fetchDiscover(questionId), fetchQuestion(questionId).catch(() => null)]);
      return { data, question };
    },
    [questionId],
    !!questionId,
  );
  const data = res.data?.data;
  const question = res.data?.question;
  const options = question?.options ?? [];
  const top = data?.mostDifferent.find((r) => r.country !== me?.country?.toUpperCase())?.country;

  return (
    <>
      <Stack.Screen options={{ title: d.discover.title }} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}
        refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refresh} tintColor={colors.primary} />}>
        <View style={{ gap: space(1) }}>
          <Txt v="title" accessibilityRole="header">
            {d.discover.title}
          </Txt>
          <Txt tone="text2">{d.discover.subtitle}</Txt>
          {question ? (
            <Txt tone="text3" numberOfLines={3}>
              {loc(question.text)}
            </Txt>
          ) : null}
        </View>
        {res.loading && !res.data ? (
          <>
            <Skeleton h={160} r={16} />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : res.error && !res.data ? (
          <StateView title={errorText(res.error)} action={d.common.retry} onAction={res.reload} />
        ) : !data || !data.total || !options.length ? (
          <StateView title={d.discover.noData} />
        ) : (
          <>
            <WorldAnswers data={data} options={options} />
            <MineVsWorld data={data} options={options} />
            <MostDifferent data={data} options={options} />
            <Compare
              key={`c-${questionId}`}
              questionId={questionId}
              type="country"
              options={options}
              items={data.countries.map((c) => ({ key: c.code, total: c.total }))}
              myCountry={me?.country}
              suggestedB={top}
            />
            <Compare
              key={`t-${questionId}`}
              questionId={questionId}
              type="city"
              options={options}
              items={data.cities}
              myCountry={me?.country}
              myCity={me?.city}
            />
            <AgeGroups data={data} options={options} />
          </>
        )}
      </ScrollView>
    </>
  );
}
