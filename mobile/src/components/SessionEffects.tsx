import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { initAds } from '@/services/ads';
import { syncLocation } from '@/services/location';
import { loadNotifPrefs, registerPush } from '@/services/push';

/**
 * Background chores. Members: daily location (only if already permitted), push token, ad consent.
 * Guests: push token only, once they have answered. Notification permission is asked by PushCard, never here.
 */
export function SessionEffects() {
  const { me, setMe, isMember } = useAuth();
  const { lang } = useI18n();
  const uid = me?.uid ?? (me ? 'me' : null);
  const active = isMember || !!me?.answeredToday || !!me?.totalAnswers;

  useEffect(() => {
    if (!uid || !isMember) return;
    const daily = () =>
      syncLocation()
        .then((r) => r && setMe((m) => (m ? { ...m, country: r.country, city: r.city, countrySource: 'gps' } : m)))
        .catch(() => {});
    daily();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && daily());
    return () => sub.remove();
  }, [uid, isMember, setMe]);

  useEffect(() => {
    if (!uid || !active) return;
    (async () => {
      await registerPush(lang, await loadNotifPrefs(), false).catch(() => false);
      if (isMember) initAds();
    })();
  }, [uid, active, isMember, lang]);

  return null;
}
