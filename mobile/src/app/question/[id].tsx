import { router, Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { AnswersSection } from '@/components/AnswersSection';
import { BannerAdView } from '@/components/BannerAdView';
import { QuestionCard } from '@/components/QuestionCard';
import { Results } from '@/components/Results';
import { CommentsGate } from '@/components/SignInGate';
import { SectionTitle, SkeletonCard, StateView } from '@/components/ui';
import { fetchQuestion, fetchStats } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { formatDay, utcDate } from '@/lib/date';
import { space, useTheme } from '@/theme';

export default function QuestionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { d, lang, errorText } = useI18n();
  const { colors } = useTheme();
  const { user, me, meStatus, refreshMe, isMember } = useAuth();
  const meLoading = !me && meStatus === 'loading';
  // Today's results stay hidden until the user has answered; any result needs a session, which guests get with their first answer.
  const locked = !user || (id === utcDate() && !me?.answeredToday);
  const data = useAsync(
    async () => {
      const [question, stats] = await Promise.all([fetchQuestion(id), fetchStats(id)]);
      return { question, stats };
    },
    [id],
    !locked,
  );
  const q = data.data?.question;

  return (
    <>
      <Stack.Screen options={{ title: formatDay(id, lang) }} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}
        refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={locked ? () => void refreshMe() : data.refresh} tintColor={colors.primary} />}>
        {meLoading || data.loading ? (
          <>
            <SkeletonCard lines={1} />
            <SkeletonCard lines={3} />
          </>
        ) : locked ? (
          <StateView
            title={d.errors.ANSWER_FIRST}
            action={d.flow.goToday}
            onAction={() => {
              if (router.canDismiss()) router.dismissAll();
              router.navigate('/');
            }}
          />
        ) : data.error || !q ? (
          <StateView title={data.error ? errorText(data.error) : d.archive.empty} action={d.common.retry} onAction={data.reload} />
        ) : (
          <>
            <QuestionCard question={q} label={d.archive.title} showCountdown={false} />
            <SectionTitle style={{ marginBottom: -space(2) }}>{d.archive.results}</SectionTitle>
            <Results question={q} stats={data.data!.stats} country={me?.country} city={me?.city} />
            {isMember ? <AnswersSection questionId={q.id} options={q.options} /> : <CommentsGate />}
          </>
        )}
      </ScrollView>
      <BannerAdView />
    </>
  );
}
