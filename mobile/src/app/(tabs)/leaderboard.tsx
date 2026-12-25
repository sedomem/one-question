import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { BannerAdView } from '@/components/BannerAdView';
import { Podium } from '@/components/Podium';
import { SignInGate } from '@/components/SignInGate';
import { Chip, Segmented, SkeletonCard, StateView, Txt } from '@/components/ui';
import { fetchLeaderboard } from '@/hooks/data';
import { fetchMonthly, type MonthlyBoard } from '@/hooks/report';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import { utcDate } from '@/lib/date';
import type { Leaderboard } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

type Kind = 'streak' | 'answers' | 'liked' | 'countries' | 'cities';
interface Row {
  key: string;
  title: string;
  subtitle?: string;
  value: string;
  body?: string;
  mine?: boolean;
  initial?: string;
}

export default function LeaderboardScreen() {
  const { isMember } = useAuth();
  if (!isMember) return <SignInGate />;
  return <Board />;
}

function Board() {
  const { d, f, lang, errorText } = useI18n();
  const { colors } = useTheme();
  const { user, me } = useAuth();
  const [kind, setKind] = useState<Kind>('streak');
  const [period, setPeriod] = useState<'today' | 'current'>('current');
  const lb = useAsync(() => fetchLeaderboard(period), [period]);
  const monthly = useAsync(() => fetchMonthly().catch(() => null), []);

  const all = toRows(lb.data ?? null, kind, user?.uid, lang, d, f, me?.answeredToday ? null : utcDate());
  const usePodium = kind !== 'liked';
  const podium = usePodium ? all.slice(0, 3).map((r) => ({ ...r, initial: r.initial ?? r.title[0]?.toUpperCase() ?? '?' })) : [];
  const rows = usePodium ? all.slice(3) : all;
  const offset = usePodium ? 3 : 0;
  const kinds: { value: Kind; label: string }[] = [
    { value: 'streak', label: d.leaderboard.streak },
    { value: 'answers', label: period === 'today' ? d.report.lbEarliest : d.report.lbMostAnswers },
    { value: 'liked', label: d.leaderboard.liked },
    { value: 'countries', label: d.leaderboard.countries },
    { value: 'cities', label: d.leaderboard.cities },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: space(4), gap: space(3) }}>
        <Txt v="title" accessibilityRole="header">
          {d.tabs.leaderboard}
        </Txt>
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'current', label: d.report.lbAll },
            { value: 'today', label: d.report.lbDaily },
          ]}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {kinds.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </ScrollView>
      </View>
      {lb.loading && !lb.data ? (
        <View style={{ paddingHorizontal: space(4) }}>
          <SkeletonCard lines={5} />
        </View>
      ) : lb.error && !lb.data ? (
        <StateView title={errorText(lb.error)} action={d.common.retry} onAction={lb.reload} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(6), gap: space(2) }}
          refreshControl={<RefreshControl refreshing={lb.refreshing} onRefresh={lb.refresh} tintColor={colors.primary} />}
          ListHeaderComponent={
            <View style={{ gap: space(3) }}>
              <Txt v="small" tone="text2">
                {period === 'today' ? d.report.lbDailyHint : d.report.lbAllHint}
              </Txt>
              {podium.length ? <Podium items={podium} /> : null}
            </View>
          }
          ListFooterComponent={period === 'current' && monthly.data ? <MonthlySection board={monthly.data} uid={user?.uid} /> : undefined}
          ListEmptyComponent={podium.length ? undefined : <StateView title={d.leaderboard.empty} />}
          renderItem={({ item, index: i }) => {
            const index = i + offset;
            return (
            <View
              accessible
              accessibilityLabel={`${index + 1}. ${item.title}, ${item.value}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space(3),
                padding: space(3),
                borderRadius: radius.card,
                backgroundColor: item.mine ? colors.primary + '1F' : colors.surface,
                borderWidth: 1,
                borderColor: item.mine ? colors.primary + '66' : colors.border,
              }}>
              <View style={{ width: 28, alignItems: 'center' }}>
                {index < 3 ? (
                  <Ionicons name="medal" size={22} color={['#FFC94D', '#C9D3DE', '#E0A06A'][index]} />
                ) : (
                  <Txt v="h3" tone="text3">
                    {index + 1}
                  </Txt>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Txt v="h3" numberOfLines={1}>
                  {item.title}
                </Txt>
                {item.subtitle ? (
                  <Txt v="small" tone="text3" numberOfLines={1}>
                    {item.subtitle}
                  </Txt>
                ) : null}
                {item.body ? (
                  <Txt v="small" tone="text2" numberOfLines={3} style={{ marginTop: 4 }}>
                    {item.body}
                  </Txt>
                ) : null}
              </View>
              <Txt v="h3" tone={kind === 'streak' ? 'accent' : 'primary'}>
                {item.value}
              </Txt>
            </View>
            );
          }}
        />
      )}
      <BannerAdView />
    </SafeAreaView>
  );
}

function MonthlySection({ board, uid }: { board: MonthlyBoard; uid?: string }) {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: space(4), gap: space(2) }}>
      <Txt v="h3" accessibilityRole="header">
        {d.report.lbMonthly}
        {board.month ? ` · ${board.month}` : ''}
      </Txt>
      {board.top.slice(0, 10).map((r, i) => {
        const value = f(d.report.lbMonthlyDays, { n: r.days });
        const mine = r.uid === uid;
        return (
          <View
            key={r.uid}
            accessible
            accessibilityLabel={`${i + 1}. ${r.nickname}, ${value}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space(3),
              padding: space(3),
              borderRadius: radius.card,
              backgroundColor: mine ? colors.primary + '1F' : colors.surface,
              borderWidth: 1,
              borderColor: mine ? colors.primary + '66' : colors.border,
            }}>
            <Txt v="h3" tone="text3" style={{ width: 28, textAlign: 'center' }}>
              {i + 1}
            </Txt>
            <View style={{ flex: 1 }}>
              <Txt v="h3" numberOfLines={1}>
                {r.nickname}
              </Txt>
              {r.country ? (
                <Txt v="small" tone="text3" numberOfLines={1}>
                  {flag(r.country)} {countryName(r.country, lang)}
                </Txt>
              ) : null}
            </View>
            <Txt v="h3" tone="primary">
              {value}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

function toRows(
  lb: Leaderboard | null,
  kind: Kind,
  uid: string | undefined,
  lang: string,
  d: ReturnType<typeof useI18n>['d'],
  f: ReturnType<typeof useI18n>['f'],
  /** today's question id while the viewer hasn't answered it: its comments stay hidden (answer-before-reveal). */
  hideQuestionId: string | null = null,
): Row[] {
  if (!lb) return [];
  const place = (cc?: string) => (cc ? `${flag(cc)} ${countryName(cc, lang)}` : undefined);
  switch (kind) {
    case 'streak':
      return (lb.topStreaks ?? []).map((r) => ({
        key: r.uid,
        title: r.nickname,
        subtitle: place(r.country),
        value: `🔥 ${r.streak}`,
        mine: r.uid === uid,
      }));
    case 'answers':
      return (lb.topAnswerers ?? []).map((r) => ({
        key: r.uid,
        title: r.nickname,
        subtitle: place(r.country),
        value: String(r.count),
        mine: r.uid === uid,
      }));
    case 'liked':
      return (lb.topLiked ?? []).map((r) => ({
        key: r.answerId,
        title: r.nickname,
        subtitle: place(r.country),
        body: hideQuestionId && r.questionId === hideQuestionId ? d.errors.ANSWER_FIRST : r.comment,
        value: `♥ ${r.likes}`,
      }));
    case 'countries':
      return (lb.topCountries ?? []).map((r) => ({
        key: r.country,
        title: countryName(r.country, lang) || r.country,
        initial: flag(r.country),
        value: f(d.leaderboard.count, { n: r.count.toLocaleString() }),
      }));
    case 'cities':
      return (lb.topCities ?? []).map((r) => ({
        key: r.key,
        title: r.city,
        subtitle: place(r.country),
        value: f(d.leaderboard.count, { n: r.count.toLocaleString() }),
      }));
  }
}
