import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useAuth } from '@/auth/AuthProvider';
import { BannerAdView } from '@/components/BannerAdView';
import { PersonaCard } from '@/components/persona/PersonaCard';
import { PromptCard } from '@/components/PromptCard';
import { ReportCards } from '@/components/report/ReportCards';
import { SignInGate } from '@/components/SignInGate';
import { useToast } from '@/components/Toast';
import { Button, Card, SectionTitle, SkeletonCard, Txt } from '@/components/ui';
import { useAppConfig } from '@/hooks/AppConfig';
import { useReport } from '@/hooks/report';
import { useDeleteAccount } from '@/hooks/useDeleteAccount';
import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import type { MeResponse } from '@/lib/types';
import { earnReward } from '@/services/rewards';
import { radius, space, useTheme } from '@/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];

export default function ProfileScreen() {
  const { isMember, isAnonymous, me } = useAuth();
  if (isMember) return <Profile />;
  return isAnonymous && me ? <GuestProfile me={me} /> : <SignInGate />;
}

const reportKey = (me: MeResponse | null) => `${me?.totalAnswers ?? 0}|${me?.lastAnswerDate ?? ''}`;

function SettingsButton() {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/settings')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={d.profile.settings}
      style={[styles.iconBtn, { backgroundColor: colors.surface2 }]}>
      <Ionicons name="settings-outline" size={22} color={colors.text} />
    </Pressable>
  );
}

/** Guest: streak, answers, persona card and data deletion. No ads, rewards or public profile. */
function GuestProfile({ me }: { me: MeResponse }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  const deleteGuest = useDeleteAccount();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(8) }}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Txt v="title" accessibilityRole="header">
              {d.flow.guestName}
            </Txt>
            <Txt tone="text2">{d.flow.guestDataNote}</Txt>
          </View>
          <SettingsButton />
        </View>
        <View style={styles.statsRow}>
          <Stat label={d.profile.streak} value={me.streak ?? 0} icon="flame" />
          <Stat label={d.profile.totalAnswers} value={me.totalAnswers ?? 0} icon="chatbubble-ellipses" />
        </View>
        <PromptCard
          icon="flame-outline"
          title={d.flow.signUpTitle}
          body={d.flow.signUpBody}
          action={d.flow.signUpCta}
          onAction={() => router.push('/sign-in')}
        />
        {me.totalAnswers ? <PersonaCard uid={me.uid} refreshKey={reportKey(me)} /> : null}
        <Button
          kind="ghost"
          title={d.flow.deleteGuest}
          icon={<Ionicons name="trash-outline" size={18} color={colors.primary} />}
          onPress={deleteGuest}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Profile() {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const { me, setMe, refreshMe } = useAuth();
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<'suggest' | 'freeze' | null>(null);
  const config = useAppConfig();
  const adsOn = config.data?.adsEnabled !== false;
  const report = useReport(me?.uid, reportKey(me));

  if (!me) return <SkeletonCard lines={4} />;

  const reward = async (kind: 'suggest' | 'freeze') => {
    setBusy(kind);
    try {
      const r = await earnReward(kind, me, (m) => setMe(m));
      if (r === 'credited') toast(kind === 'suggest' ? d.profile.creditAdded : d.profile.freezeAdded);
      else if (r === 'pending') toast(d.profile.creditPending);
      else if (r === 'failed') toast(d.profile.adFailed);
      if (r === 'credited' && kind === 'suggest') router.push('/suggest');
    } catch {
      toast(d.profile.adFailed);
    } finally {
      setBusy(null);
    }
  };

  const badges: { key: string; icon: Icon; label: string; got: boolean; color: string }[] = [
    ...[7, 30, 100].map((n) => ({
      key: `s${n}`,
      icon: 'flame' as Icon,
      label: f(d.profile.badgeStreak, { n }),
      got: (me.bestStreak ?? 0) >= n,
      color: colors.accent,
    })),
    ...[50, 100].map((n) => ({
      key: `a${n}`,
      icon: 'chatbubbles' as Icon,
      label: f(d.profile.badgeAnswers, { n }),
      got: (me.totalAnswers ?? 0) >= n,
      color: colors.primary,
    })),
  ];
  const place = [me.city, countryName(me.country, lang)].filter(Boolean).join(', ');
  const freezes = me.freezes ?? 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(8) }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([refreshMe(), report.reload()]);
              setRefreshing(false);
            }}
          />
        }>
        <View style={styles.head}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Txt v="hero" tone="onPrimary">
              {me.nickname[0]?.toUpperCase()}
            </Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="title" numberOfLines={1} accessibilityRole="header">
              {me.nickname}
            </Txt>
            {place ? (
              <Txt tone="text2" numberOfLines={1}>
                {flag(me.country)} {place}
              </Txt>
            ) : null}
          </View>
          <SettingsButton />
        </View>

        <View style={[styles.streak, { borderColor: colors.accent + '55' }]} accessible accessibilityLabel={`${d.profile.streak} ${me.streak}`}>
          <Svg style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="fl" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.28} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0.04} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#fl)" />
          </Svg>
          <Ionicons name="flame" size={56} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: 44, lineHeight: 50, fontWeight: '800', color: colors.accent }}>{me.streak ?? 0}</Txt>
            <Txt tone="text2">{f(d.leaderboard.days, { n: me.streak ?? 0 })}</Txt>
          </View>
          <View style={{ alignItems: 'flex-end', gap: space(1) }}>
            <Txt v="small" tone="text3">
              {d.profile.bestStreak} · {me.bestStreak ?? 0}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`${d.profile.freezes} ${freezes}/3`}>
              {[0, 1, 2].map((i) => (
                <Ionicons key={i} name="snow" size={18} color={i < freezes ? colors.primary : colors.text3 + '66'} />
              ))}
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          <Stat label={d.profile.totalAnswers} value={me.totalAnswers ?? 0} icon="chatbubble-ellipses" />
          <Stat label={d.profile.likes} value={me.totalLikesReceived ?? 0} icon="heart" />
          <Stat label={d.profile.freezes} value={freezes} icon="snow" />
        </View>

        <PersonaCard uid={me.uid} refreshKey={reportKey(me)} />

        <ReportCards
          report={report.data}
          loading={report.loading}
          failed={!!report.error}
          streak={me.streak ?? 0}
          bestStreak={me.bestStreak ?? 0}
        />

        <Card>
          <SectionTitle>{d.profile.badges}</SectionTitle>
          <View style={styles.badges}>
            {badges.map((b) => (
              <View key={b.key} style={styles.badge} accessible accessibilityLabel={b.label} accessibilityState={{ disabled: !b.got }}>
                <View style={[styles.badgeIcon, { backgroundColor: b.got ? b.color + '26' : colors.surface2, borderColor: b.got ? b.color : colors.border }]}>
                  <Ionicons name={b.got ? b.icon : 'lock-closed'} size={24} color={b.got ? b.color : colors.text3} />
                </View>
                <Txt v="tiny" tone={b.got ? 'text' : 'text3'} style={{ textAlign: 'center' }}>
                  {b.label}
                </Txt>
              </View>
            ))}
          </View>
        </Card>

        <Card style={{ gap: space(3) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <Ionicons name="bulb-outline" size={20} color={colors.primary} />
            <Txt v="h3" style={{ flex: 1 }}>
              {d.profile.suggest}
            </Txt>
            <Txt v="small" tone="text3">
              {f(d.profile.suggestCredits, { n: me.suggestCredits ?? 0 })}
            </Txt>
          </View>
          {(me.suggestCredits ?? 0) > 0 ? (
            <Button title={d.profile.suggest} onPress={() => router.push('/suggest')} />
          ) : adsOn ? (
            <Button
              kind="secondary"
              title={busy === 'suggest' ? d.profile.adLoading : d.profile.suggestWatch}
              loading={busy === 'suggest'}
              disabled={!!busy}
              icon={<Ionicons name="play-circle-outline" size={18} color={colors.text} />}
              onPress={() => reward('suggest')}
            />
          ) : null}
        </Card>

        <Card style={{ gap: space(3) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <Ionicons name="snow-outline" size={20} color={colors.primary} />
            <Txt v="h3" style={{ flex: 1 }}>
              {d.profile.freezeEarn}
            </Txt>
            <Txt v="small" tone="text3">
              {freezes}/3
            </Txt>
          </View>
          <Txt v="small" tone="text2">
            {freezes >= 3 ? d.profile.freezeMax : d.profile.freezeHint}
          </Txt>
          {adsOn ? (
            <Button
              kind="secondary"
              title={busy === 'freeze' ? d.profile.adLoading : d.profile.freezeEarn}
              loading={busy === 'freeze'}
              disabled={!!busy || freezes >= 3}
              icon={<Ionicons name="play-circle-outline" size={18} color={colors.text} />}
              onPress={() => reward('freeze')}
            />
          ) : null}
        </Card>
      </ScrollView>
      <BannerAdView />
    </SafeAreaView>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: Icon }) {
  const { colors } = useTheme();
  return (
    <Card style={{ flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: space(2) }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={18} color={colors.text3} />
      <Txt v="title">{value.toLocaleString()}</Txt>
      <Txt v="tiny" tone="text3" numberOfLines={1}>
        {label}
      </Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(5),
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  statsRow: { flexDirection: 'row', gap: space(2) },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3), justifyContent: 'space-between' },
  badge: { width: '30%', alignItems: 'center', gap: space(2), minWidth: 84 },
  badgeIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
