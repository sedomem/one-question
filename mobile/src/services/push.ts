import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { dictFor } from '@/i18n';
import { api } from '@/lib/api';
import { EAS_PROJECT_ID } from '@/lib/config';
import { pushTarget } from '@/lib/pushLogic';
import type { Lang } from '@/lib/types';

const K_PREFS = 'oq:notif';
/** Set once the permission question was shown or closed (2.2 and older asked right after sign-up). */
const K_ASKED = 'oq:pushAsked';
export interface NotifPrefs {
  enabled: boolean;
  hour: number;
}
export const DEFAULT_PREFS: NotifPrefs = { enabled: true, hour: 10 };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function loadNotifPrefs(): Promise<NotifPrefs> {
  try {
    const raw = await AsyncStorage.getItem(K_PREFS);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveNotifPrefs(p: NotifPrefs) {
  await AsyncStorage.setItem(K_PREFS, JSON.stringify(p)).catch(() => {});
}

const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

export const markPushAsked = () => AsyncStorage.setItem(K_ASKED, '1').catch(() => {});

/** True when the system would still show its permission window and we have not asked on this device yet. */
export async function canOfferPush(): Promise<boolean> {
  try {
    if (!Device.isDevice || (await AsyncStorage.getItem(K_ASKED)) === '1') return false;
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return status !== 'granted' && canAskAgain;
  } catch {
    return false;
  }
}

/** Registers the Expo push token; with `ask` it first requests permission if needed. Returns false if not permitted. */
export async function registerPush(lang: Lang, prefs: NotifPrefs, ask = true, onGranted?: () => void): Promise<boolean> {
  if (!Device.isDevice) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: dictFor(lang).settings.notifChannel,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask && canAskAgain) {
    status = (await Notifications.requestPermissionsAsync()).status;
    if (status === 'granted') onGranted?.();
  }
  if (status !== 'granted') return false;
  const token = (await Notifications.getExpoPushTokenAsync(EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined))
    .data;
  if (!prefs.enabled) {
    await api('/v1/push/register', { method: 'DELETE' }).catch(() => {});
    return true;
  }
  await api('/v1/push/register', {
    method: 'POST',
    body: { token, platform: Platform.OS, lang, tz: tz(), notifHour: prefs.hour },
  });
  return true;
}

/** Opens the right screen when a notification is tapped, also when the tap started the app. Members and guests alike. */
export function usePushTaps(enabled: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!enabled || response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = pushTarget(response.notification.request.content.data);
    // Handled once: otherwise the same tap would navigate again after a remount.
    Notifications.clearLastNotificationResponse();
    if (!target) return;
    if (router.canDismiss()) router.dismissAll();
    router.navigate(target);
  }, [enabled, response]);
}
