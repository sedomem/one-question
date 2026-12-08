import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { initAds } from '@/services/ads';
import { syncLocation } from '@/services/location';
import { loadNotifPrefs, registerPush } from '@/services/push';

const K_PUSH_ASKED = 'oq:pushAsked';

/** Background chores once a signed-in user has a profile: daily location, push token, ad consent. */
export function SessionEffects() {
  const { me, setMe } = useAuth();
  const { lang } = useI18n();
  const uid = me?.uid ?? (me ? 'me' : null);

  useEffect(() => {
    if (!uid) return;
    const daily = () =>
      syncLocation()
        .then((r) => r && setMe((m) => (m ? { ...m, country: r.country, city: r.city } : m)))
        .catch(() => {});
    daily();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && daily());
    return () => sub.remove();
  }, [uid, setMe]);

  useEffect(() => {
    if (!uid) return;
    (async () => {
      const asked = (await AsyncStorage.getItem(K_PUSH_ASKED).catch(() => null)) === '1';
      const prefs = await loadNotifPrefs();
      await registerPush(lang, prefs, !asked && prefs.enabled).catch(() => false);
      if (!asked) await AsyncStorage.setItem(K_PUSH_ASKED, '1').catch(() => {});
      initAds();
    })();
  }, [uid, lang]);

  return null;
}
