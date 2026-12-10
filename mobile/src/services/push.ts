import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { dictFor } from '@/i18n';
import { api } from '@/lib/api';
import { EAS_PROJECT_ID } from '@/lib/config';
import type { Lang } from '@/lib/types';

const K_PREFS = 'oq:notif';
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

/** Asks permission if needed and registers the Expo push token. Returns false if not permitted. */
export async function registerPush(lang: Lang, prefs: NotifPrefs, ask = true): Promise<boolean> {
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
