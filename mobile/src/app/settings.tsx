import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Switch, View } from 'react-native';

import { appleDeletionCode, useAuth } from '@/auth/AuthProvider';
import { Sheet, SheetItem } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { Card, Chip, SectionTitle, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { APP_VERSION, LEGAL } from '@/lib/config';
import { LANGUAGES, type Lang } from '@/lib/types';
import { privacyOptionsRequired, showPrivacyOptions } from '@/services/ads';
import { clearLocationCache } from '@/services/location';
import { clearPendingAnswer } from '@/services/pendingAnswer';
import { playReveal, useSoundPref } from '@/services/sound';
import { canOpenReviewPage, openReviewPage } from '@/services/storeReview';
import { loadNotifPrefs, type NotifPrefs, registerPush, saveNotifPrefs } from '@/services/push';
import { space, useTheme } from '@/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];

function Row({ icon, label, onPress, right, danger }: { icon: Icon; label: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 52, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.text2} />
      <Txt tone={danger ? 'danger' : 'text'} style={{ flex: 1 }}>
        {label}
      </Txt>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.text3} /> : null)}
    </Pressable>
  );
}

export default function Settings() {
  const { d, f, lang, setLang, errorText } = useI18n();
  const { colors } = useTheme();
  const { me, signOut, refreshMe } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  const [hourOpen, setHourOpen] = useState(false);
  const [sound, setSound] = useSoundPref();
  const [adPrivacy, setAdPrivacy] = useState(false);

  useEffect(() => {
    loadNotifPrefs().then(setPrefs);
    privacyOptionsRequired().then(setAdPrivacy);
  }, []);

  const updatePrefs = async (p: NotifPrefs) => {
    setPrefs(p);
    await saveNotifPrefs(p);
    const ok = await registerPush(lang, p, p.enabled).catch(() => false);
    if (p.enabled && !ok) toast(d.settings.notifDenied);
  };

  const changeLang = async (l: Lang) => {
    if (l === lang || !me) return;
    const prev = lang;
    setLang(l);
    try {
      await api('/v1/profile', {
        method: 'POST',
        body: { nickname: me.nickname, lang: l, gender: me.gender, birthYear: me.birthYear, ageConfirmed: true },
      }).catch((e) => {
        setLang(prev); // server still has the old language; keep UI in sync
        throw e;
      });
      await refreshMe();
      if (prefs) registerPush(l, prefs, false).catch(() => {});
    } catch (e) {
      toast(errorText(e));
    }
  };

  const confirmSignOut = () =>
    Alert.alert(d.settings.signOut, d.settings.signOutConfirm, [
      { text: d.common.cancel, style: 'cancel' },
      { text: d.settings.signOut, style: 'destructive', onPress: () => { clearPendingAnswer(); signOut(); } },
    ]);

  const deleteAccount = () =>
    Alert.alert(d.settings.delete1Title, d.settings.delete1Body, [
      { text: d.common.cancel, style: 'cancel' },
      {
        text: d.common.continue,
        style: 'destructive',
        onPress: () =>
          Alert.alert(d.settings.delete2Title, d.settings.delete2Body, [
            { text: d.common.cancel, style: 'cancel' },
            {
              text: d.settings.deleteConfirm,
              style: 'destructive',
              onPress: async () => {
                try {
                  const appleAuthorizationCode = await appleDeletionCode();
                  if (appleAuthorizationCode === null) return; // Apple prompt cancelled → abort deletion
                  await api('/v1/account', { method: 'DELETE', body: appleAuthorizationCode ? { appleAuthorizationCode } : undefined });
                  await clearLocationCache();
                  await clearPendingAnswer();
                  toast(d.settings.deleted);
                  await signOut();
                } catch (e) {
                  toast(errorText(e));
                }
              },
            },
          ]),
      },
    ]);

  const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return (
    <>
      <Stack.Screen options={{ title: d.settings.title }} />
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(10) }}>
        <Card>
          <SectionTitle>{d.settings.language}</SectionTitle>
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            {LANGUAGES.map((l) => (
              <Chip key={l.id} label={l.label} selected={lang === l.id} onPress={() => changeLang(l.id)} />
            ))}
          </View>
        </Card>

        <Card>
          <Row
            icon="notifications-outline"
            label={d.settings.notifications}
            right={
              <Switch
                value={!!prefs?.enabled}
                onValueChange={(v) => {
                  if (prefs) updatePrefs({ ...prefs, enabled: v });
                }}
                trackColor={{ true: colors.primary, false: colors.surface2 }}
                accessibilityLabel={d.settings.notifications}
              />
            }
          />
          {prefs?.enabled ? (
            <Row
              icon="time-outline"
              label={d.settings.notifHour}
              onPress={() => setHourOpen(true)}
              right={<Txt tone="primary">{hourLabel(prefs.hour)}</Txt>}
            />
          ) : null}
          <Row
            icon="volume-medium-outline"
            label={d.result.sound}
            right={
              <Switch
                value={sound}
                onValueChange={(v) => {
                  setSound(v);
                  if (v) playReveal('neutral'); // hear what was just switched on
                }}
                trackColor={{ true: colors.primary, false: colors.surface2 }}
                accessibilityLabel={d.result.sound}
              />
            }
          />
        </Card>

        <Card>
          <Row icon="person-outline" label={d.settings.editProfile} onPress={() => router.push('/edit-profile')} />
          <Row icon="shield-checkmark-outline" label={d.settings.privacy} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)} />
          <Row icon="document-text-outline" label={d.settings.terms} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)} />
          <Row
            icon="megaphone-outline"
            label={d.settings.adPrivacy}
            onPress={async () => {
              if (!adPrivacy) return toast(d.settings.adPrivacyNA);
              await showPrivacyOptions().catch(() => {});
            }}
          />
        </Card>

        <Card>
          {Platform.OS !== 'ios' ? (
            <Row
              icon="star-outline"
              label={d.report.rateApp}
              onPress={async () => {
                if (!(await openReviewPage())) toast(d.report.reviewFailed);
              }}
            />
          ) : null}
          {Platform.OS === 'ios' && canOpenReviewPage() ? (
            <Row
              icon="create-outline"
              label={d.report.writeReview}
              onPress={async () => {
                if (!(await openReviewPage())) toast(d.report.reviewFailed);
              }}
            />
          ) : null}
        </Card>

        <Card>
          <Row icon="log-out-outline" label={d.settings.signOut} onPress={confirmSignOut} />
          <Row icon="trash-outline" label={d.settings.delete} danger onPress={deleteAccount} />
        </Card>

        <Txt v="small" tone="text3" style={{ textAlign: 'center' }}>
          {f(d.settings.version, { v: APP_VERSION })}
        </Txt>
      </ScrollView>

      <Sheet visible={hourOpen} onClose={() => setHourOpen(false)} title={d.settings.notifHour} scroll>
        {Array.from({ length: 24 }, (_, h) => (
          <SheetItem
            key={h}
            label={hourLabel(h)}
            icon={prefs?.hour === h ? 'checkmark' : 'time-outline'}
            onPress={() => {
              setHourOpen(false);
              if (prefs) updatePrefs({ ...prefs, hour: h });
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
