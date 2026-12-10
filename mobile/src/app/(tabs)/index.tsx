import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { AnswerForm } from '@/components/AnswerForm';
import { AnswersSection } from '@/components/AnswersSection';
import { GuestTeaser } from '@/components/GuestTeaser';
import { LocationGate } from '@/components/LocationGate';
import { Logo } from '@/components/Logo';
import { Countdown, QuestionCard } from '@/components/QuestionCard';
import { Results } from '@/components/Results';
import { ShareCard, type ShareCardHandle } from '@/components/ShareCard';
import { Button, Card, SkeletonCard, StateView, Txt } from '@/components/ui';
import { fetchStats, fetchToday } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { api, isApiError } from '@/lib/api';
import { utcDate } from '@/lib/date';
import type { Answer, MeResponse, Stats } from '@/lib/types';
import { space, useTheme } from '@/theme';

interface AnswerResponse {
  answer: Answer;
  stats: Stats | null;
  user: MeResponse | null;
}

export default function TodayScreen() {
  const { d, f, lang, errorText } = useI18n();
  const { colors } = useTheme();
  const { user, me, setMe, refreshMe } = useAuth();
  const today = useAsync(() => fetchToday(lang), [lang]);
  const question = today.data?.question ?? null;
  const answered = !!me?.answeredToday && (!me.todayAnswer || me.todayAnswer.questionId === question?.id);
  const myAnswer = answered ? me?.todayAnswer : undefined;

  const [stats, setStats] = useState<Stats | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [sharing, setSharing] = useState(false);
  const shareRef = useRef<ShareCardHandle>(null);
  const day = useRef(utcDate());
  const [awaitingNew, setAwaitingNew] = useState(false);
  const focused = useIsFocused();

  const loadStats = useCallback(async () => {
    if (question?.id && answered) setStats(await fetchStats(question.id).catch(() => null));
  }, [question?.id, answered]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // New UTC day while app is open/backgrounded → reload everything.
  useEffect(() => {
    const check = () => {
      if (utcDate() !== day.current) {
        day.current = utcDate();
        setStats(null);
        setAwaitingNew(true);
        today.reload();
        refreshMe();
      }
    };
    const t = setInterval(check, 15000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearInterval(t);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After rollover the new question may not be published yet → retry every 30s until it is.
  useEffect(() => {
    if (!awaitingNew || today.loading) return;
    if (question?.id === utcDate()) {
      setAwaitingNew(false);
      return;
    }
    if (!focused) return;
    const t = setTimeout(() => today.reload(), 30000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingNew, today.loading, question?.id, focused]);

  const onRefresh = async () => {
    await Promise.all([today.refresh(), user ? refreshMe() : null]);
    await loadStats();
    setReloadKey((k) => k + 1);
  };

  const submit = async (v: { optionId?: string; comment?: string }) => {
    if (!question) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const r = await api<AnswerResponse>('/v1/answers', { method: 'POST', body: { questionId: question.id, ...v } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (r.stats) setStats({ ...(r.stats as Stats) });
      setMe((m) => (m ? { ...m, ...(r.user ?? {}), answeredToday: true, todayAnswer: r.answer } : m));
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      if (isApiError(e, 'ALREADY_ANSWERED')) await refreshMe();
      setSubmitError(errorText(e));
    } finally {
      setSubmitting(false);
    }
  };

  const share = async () => {
    setSharing(true);
    try {
      await shareRef.current?.share();
    } catch {
      /* user dismissed */
    } finally {
      setSharing(false);
    }
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), marginBottom: space(1) }}>
      <Logo size={28} />
      <Txt v="title" style={{ flex: 1 }}>
        One Question
      </Txt>
      {me ? (
        <View accessible accessibilityLabel={`${d.profile.streak}: ${me.streak}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="flame" size={20} color={colors.accent} />
          <Txt v="h3" tone="accent">
            {me.streak ?? 0}
          </Txt>
        </View>
      ) : null}
    </View>
  );

  let body: React.ReactNode;
  if (today.loading && !today.data) {
    body = (
      <>
        <SkeletonCard lines={1} />
        <SkeletonCard lines={3} />
      </>
    );
  } else if (today.error && !today.data) {
    body = <StateView title={errorText(today.error)} action={d.common.retry} onAction={today.reload} />;
  } else if (!question) {
    body = (
      <Card style={{ alignItems: 'center', gap: space(3), paddingVertical: space(8) }}>
        <Logo size={72} />
        <Txt v="h3" style={{ textAlign: 'center' }}>
          {d.today.noQuestion}
        </Txt>
        <Countdown />
      </Card>
    );
  } else {
    const participation = today.data?.stats;
    body = (
      <>
        <QuestionCard question={question} />
        {participation && participation.total > 0 ? (
          <Txt v="small" tone="text3" style={{ textAlign: 'center' }}>
            {f(d.today.participation, { n: participation.total.toLocaleString(), c: participation.countries })}
          </Txt>
        ) : null}

        {!user ? (
          <GuestTeaser teaser={today.data?.teaser ?? []} />
        ) : answered ? (
          <>
            {myAnswer?.status === 'pending' ? (
              <Card style={{ flexDirection: 'row', gap: space(2), alignItems: 'center' }}>
                <Ionicons name="hourglass-outline" size={18} color={colors.accent} />
                <Txt v="small" tone="text2" style={{ flex: 1 }}>
                  {d.reveal.pending}
                </Txt>
              </Card>
            ) : null}
            {stats ? (
              <Results
                question={question}
                stats={stats}
                country={myAnswer?.country ?? me?.country}
                city={myAnswer?.city ?? me?.city}
                myOption={myAnswer?.optionId}
              />
            ) : (
              <SkeletonCard lines={3} />
            )}
            <Button
              kind="secondary"
              title={d.reveal.share}
              loading={sharing}
              icon={<Ionicons name="share-social-outline" size={18} color={colors.text} />}
              onPress={share}
            />
            <AnswersSection questionId={question.id} options={question.options} reloadKey={reloadKey} />
            <ShareCard
              ref={shareRef}
              question={question}
              bucket={me?.country && stats?.byCountry?.[me.country]?.total ? stats.byCountry[me.country] : stats ? { total: stats.total, ...stats.byOption } : undefined}
              country={me?.country && stats?.byCountry?.[me.country]?.total ? me.country : undefined}
              myOption={myAnswer?.optionId}
            />
          </>
        ) : (
          <LocationGate>
            <AnswerForm question={question} submitting={submitting} error={submitError} onSubmit={submit} />
          </LocationGate>
        )}
      </>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={today.refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
        {header}
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}
