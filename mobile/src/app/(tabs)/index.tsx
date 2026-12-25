import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, type LayoutChangeEvent, RefreshControl, ScrollView, type ScrollViewInstance, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { AnswerForm } from '@/components/AnswerForm';
import { AnswersSection } from '@/components/AnswersSection';
import { FriendResultsCard } from '@/components/friends/FriendResultsCard';
import { FriendGuessCard } from '@/components/friends/FriendGuessCard';
import { GuestTeaser } from '@/components/GuestTeaser';
import { LegalConsent } from '@/components/LegalConsent';
import { AddCityCard, CountryLine, CountryNeeded } from '@/components/LocationCards';
import { Logo } from '@/components/Logo';
import { NextQuestionCard } from '@/components/NextQuestionCard';
import { PushCard } from '@/components/PushCard';
import { Countdown, QuestionCard } from '@/components/QuestionCard';
import { QuoteCard } from '@/components/QuoteCard';
import { Results } from '@/components/Results';
import { CommentsGate } from '@/components/SignInGate';
import { SignUpCard } from '@/components/SignUpCard';
import { StreakRescueCard } from '@/components/StreakRescueCard';
import { Button, Card, SkeletonCard, StateView, Txt } from '@/components/ui';
import { UndoBar } from '@/components/UndoBar';
import { useAiConsent } from '@/hooks/useAiConsent';
import { fetchStats, fetchToday } from '@/hooks/data';
import { useAsync } from '@/hooks/useAsync';
import { UNDO_MS, useDelayedSend } from '@/hooks/useDelayedSend';
import { useScreenReader } from '@/hooks/useScreenReader';
import { useI18n } from '@/i18n';
import { api, isApiError } from '@/lib/api';
import { utcDate } from '@/lib/date';
import type { Answer, MeResponse, OptionId, Stats } from '@/lib/types';
import { track } from '@/services/events';
import { clearPendingAnswer, getPendingAnswer, savePendingAnswer } from '@/services/pendingAnswer';
import { updateWidget } from '@/services/widget';
import { space, useTheme } from '@/theme';

interface AnswerResponse {
  answer: Answer;
  stats: Stats | null;
  user: MeResponse | null;
}

interface Draft {
  optionId?: OptionId;
  comment?: string;
}

export default function TodayScreen() {
  const { d, f, lang, loc, errorText } = useI18n();
  const { colors } = useTheme();
  const { user, me, setMe, refreshMe, isMember, isAnonymous, ageOk, confirmAge, ensureGuest } = useAuth();
  const screenReader = useScreenReader();
  const today = useAsync(() => fetchToday(lang), [lang]);
  const question = today.data?.question ?? null;
  const answered = !!me?.answeredToday && (!me.todayAnswer || me.todayAnswer.questionId === question?.id);
  const myAnswer = answered ? me?.todayAnswer : undefined;

  const [stats, setStats] = useState<Stats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const day = useRef(utcDate());
  const loadedId = useRef<string>(undefined);
  useEffect(() => {
    loadedId.current = question?.id;
  }, [question?.id]);
  const [awaitingNew, setAwaitingNew] = useState(false);
  const focused = useIsFocused();
  const [optionId, setOptionId] = useState<OptionId>();
  /** Option brought back from before sign-in: selected, but the user sends it. */
  const [restored, setRestored] = useState(false);
  /** Answer the server refused until the country is known. */
  const [needsCountry, setNeedsCountry] = useState<Draft | null>(null);
  /** The error can be solved by signing in (guest limit). */
  const [offerSignIn, setOfferSignIn] = useState(false);
  /** Question answered just now: its results open with the reveal animation, once. */
  const [fresh, setFresh] = useState<string | null>(null);
  const sending = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const shown = useRef<string | null>(null);
  const reducedMotion = useReducedMotion();
  const aiConsent = useAiConsent();

  // Option remembered before sign-in → pre-select it for the member (they still confirm).
  useEffect(() => {
    if (!question?.id) return;
    if (answered) {
      clearPendingAnswer();
      return;
    }
    if (!isMember) return;
    let live = true;
    getPendingAnswer(question.id).then((o) => {
      if (!live || !o || !question.options?.some((x) => x.id === o)) return;
      setOptionId((cur) => cur ?? o);
      setRestored(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMember, question?.id, answered]);

  const loadStats = useCallback(async () => {
    if (!question?.id || !answered) return;
    setStatsFailed(false);
    try {
      setStats(await fetchStats(question.id));
    } catch {
      setStatsFailed(true); // shown only when there is nothing on screen yet
    }
  }, [question?.id, answered]);

  useEffect(() => {
    // A fresh answer came with its results; replacing them would disturb the reveal.
    if (fresh !== question?.id || !stats) loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadStats]);

  useEffect(() => {
    if (!focused) setFresh(null);
  }, [focused]);

  useEffect(() => {
    if (answered && stats && focused) track('reveal_view');
  }, [answered, stats, focused]);

  const questionText = question ? loc(question.text) : '';
  const streak = me?.streak ?? 0;
  useEffect(() => {
    // Wait for the profile of a signed-in user, otherwise the widget would briefly say "not answered".
    if (question?.id && (!user || me)) updateWidget({ question: questionText, day: question.id, answered, streak, lang });
    // `!!me`: streak and answered already follow the profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id, questionText, answered, streak, lang, user, !!me]);

  const resetDraft = () => {
    delayed.cancel();
    setOptionId(undefined);
    setRestored(false);
    setSubmitError(null);
    setNeedsCountry(null);
    setOfferSignIn(false);
  };

  /** Old flow, also the fallback when guest sessions are unavailable: remember the choice, then sign in. */
  const goSignIn = async (v?: OptionId) => {
    if (question && v) await savePendingAnswer(question.id, v);
    resetDraft();
    router.push('/sign-in');
  };

  /** Yesterday's results and choice go away; only values that never change are used, so the timer below may call it too. */
  const startNewDay = () => {
    day.current = utcDate();
    setStats(null);
    setFresh(null);
    resetDraft();
    setAwaitingNew(true);
    today.reload();
    refreshMe();
  };

  const submit = async (v: Draft) => {
    if (!question || sending.current) return;
    sending.current = true;
    // Comments are moderated by an AI provider: asked once, before the first one is sent.
    if (v.comment && !(await aiConsent.ensure())) {
      sending.current = false;
      return;
    }
    const asGuest = !isMember;
    setSubmitting(true);
    setSubmitError(null);
    setNeedsCountry(null);
    setOfferSignIn(false);
    try {
      if (asGuest && !(await ensureGuest())) return await goSignIn(v.optionId);
      const r = await api<AnswerResponse>('/v1/answers', {
        method: 'POST',
        // The 13+ sentence was on screen before the tap (welcome screen or under the options).
        body: { questionId: question.id, ...v, ...(asGuest ? { ageConfirmed: true, lang } : {}) },
      });
      track(asGuest ? 'answer_guest' : 'answer_member');
      if (asGuest) confirmAge();
      if (r.stats) setStats({ ...(r.stats as Stats) });
      clearPendingAnswer();
      resetDraft();
      setFresh(question.id);
      setMe((m) => (m ? { ...m, ...(r.user ?? {}), answeredToday: true, todayAnswer: r.answer } : m));
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      if (isApiError(e, 'ALREADY_ANSWERED')) await refreshMe();
      else if (isApiError(e, 'QUESTION_CLOSED')) startNewDay();
      else if (asGuest && isApiError(e, 'PROFILE_REQUIRED')) return await goSignIn(v.optionId);
      else if (isApiError(e, 'LOCATION_REQUIRED')) return setNeedsCountry(v);
      else if (asGuest && isApiError(e, 'GUEST_LIMIT')) setOfferSignIn(true);
      setSubmitError(errorText(e));
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };
  const delayed = useDelayedSend<Draft>(submit);

  const pick = (id: OptionId, auto: boolean) => {
    if (sending.current) return;
    // Second tap of a double tap: the undo window is already running.
    if (delayed.pending?.optionId === id) return;
    track('option_tap');
    setOptionId(id);
    setRestored(false);
    setSubmitError(null);
    setNeedsCountry(null);
    setOfferSignIn(false);
    if (!auto) return;
    delayed.start({ optionId: id });
    // Opens the guest session during the undo window so sending is quick; a failure is handled in submit.
    if (!user) ensureGuest();
  };

  const undo = () => {
    delayed.cancel();
    setOptionId(undefined);
    AccessibilityInfo.announceForAccessibility(d.flow.undone);
  };

  // New UTC day while app is open/backgrounded → reload everything.
  useEffect(() => {
    const check = () => {
      if (utcDate() === day.current) return;
      if (loadedId.current === utcDate()) {
        // Already on the new question (late answer refused, pull to refresh): a choice or result there must stay.
        day.current = utcDate();
        refreshMe();
      } else startNewDay();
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

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), marginBottom: space(1) }}>
      <Logo size={28} />
      <Txt v="title" style={{ flex: 1 }}>
        One Question
      </Txt>
      {me && (isMember || streak > 0) ? (
        <View accessible accessibilityLabel={`${d.profile.streak}: ${me.streak}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="flame" size={20} color={colors.accent} />
          <Txt v="h3" tone="accent">
            {me.streak ?? 0}
          </Txt>
        </View>
      ) : null}
    </View>
  );

  // A fresh result is brought into view once, so the reveal is not played below the edge of a small phone.
  const showResults = (e: LayoutChangeEvent) => {
    if (!fresh || shown.current === fresh) return;
    shown.current = fresh;
    scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - space(4)), animated: !reducedMotion });
  };

  // Someone who moved to another tab during the undo window must not hear or feel a reveal they cannot see.
  const reveal = focused && !!fresh && fresh === question?.id;

  const picked = question?.options?.find((o) => o.id === optionId);
  const optionName = picked ? picked[lang] || picked.en : '';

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
        {user ? <FriendResultsCard /> : null}
        {isMember && me && !answered ? <StreakRescueCard me={me} /> : null}
        <QuestionCard question={question} showCountdown={!answered} />
        {participation && participation.total > 0 ? (
          <Txt v="small" tone="text3" style={{ textAlign: 'center' }}>
            {f(d.today.participation, { n: participation.total.toLocaleString(), c: participation.countries })}
          </Txt>
        ) : null}

        {answered ? (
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
              <View onLayout={showResults}>
                <Results
                  key={question.id}
                  question={question}
                  stats={stats}
                  country={myAnswer?.country ?? me?.country}
                  city={myAnswer?.city ?? me?.city}
                  myOption={myAnswer?.optionId}
                  animate={reveal}
                  afterWorld={<QuoteCard question={question} animate={reveal} />}
                />
              </View>
            ) : statsFailed ? (
              <StateView title={d.common.networkError} action={d.common.retry} onAction={loadStats} />
            ) : (
              <SkeletonCard lines={3} />
            )}
            <CountryLine />
            {isAnonymous ? <SignUpCard /> : <AddCityCard />}
            {question.type === 'choice' && myAnswer?.optionId ? <FriendGuessCard question={question} myOption={myAnswer.optionId} /> : null}
            <NextQuestionCard />
            <PushCard />
            {isMember ? <AnswersSection questionId={question.id} options={question.options} reloadKey={reloadKey} /> : <CommentsGate />}
          </>
        ) : !isMember && question.type !== 'choice' ? (
          <GuestTeaser teaser={today.data?.teaser ?? []} />
        ) : (
          <>
            {needsCountry ? <CountryNeeded onSaved={() => submit(needsCountry)} /> : null}
            <AnswerForm
              key={question.id}
              question={question}
              optionId={optionId}
              onPick={pick}
              waiting={!!delayed.pending}
              submitting={submitting}
              error={submitError}
              confirm={screenReader}
              restored={restored && !!optionId}
              canComment={isMember}
              onComment={delayed.cancel}
              onSubmit={submit}
            />
            {offerSignIn ? <Button title={d.flow.signInCta} onPress={() => goSignIn(optionId)} /> : null}
            {!isMember && !ageOk ? <LegalConsent text={d.flow.consentAnswer} /> : null}
          </>
        )}
      </>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={today.refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
        {header}
        {body}
      </ScrollView>
      {aiConsent.dialog}
      {delayed.pending || (submitting && optionId && !screenReader) ? (
        <UndoBar option={optionName} durationMs={UNDO_MS} onUndo={delayed.pending ? undo : undefined} />
      ) : null}
    </SafeAreaView>
  );
}
