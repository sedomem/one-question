import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { getLocationPermission, type LocPermission, requestLocationPermission, syncLocation } from '@/services/location';
import { space, useTheme } from '@/theme';

import { Button, Card, Skeleton, Txt } from './ui';

/** Renders children only once location permission is granted and the server knows the user's country. */
export function LocationGate({ children }: { children: ReactNode }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { me, setMe } = useAuth();
  const [perm, setPerm] = useState<LocPermission | 'checking'>('checking');
  const [canAsk, setCanAsk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const sync = useCallback(
    async (force: boolean) => {
      setBusy(true);
      setFailed(false);
      try {
        const r = await syncLocation(force);
        if (r) setMe((m) => (m ? { ...m, country: r.country, city: r.city } : m));
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    },
    [setMe],
  );

  const check = useCallback(async () => {
    const r = await getLocationPermission().catch(() => ({ status: 'undetermined' as const, canAskAgain: true }));
    setPerm(r.status);
    setCanAsk(r.canAskAgain);
    if (r.status === 'granted') sync(!me?.country);
  }, [sync, me?.country]);
  // AppState listener is registered once; always call the latest `check` (fresh me.country).
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => {
    checkRef.current();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && checkRef.current());
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (perm === 'checking') return <Skeleton h={120} r={16} />;

  if (perm === 'granted' && me?.country) return <>{children}</>;

  if (perm === 'granted') {
    return (
      <Card style={{ gap: space(3), alignItems: 'center' }}>
        {busy ? (
          <Skeleton h={48} r={12} />
        ) : (
          <>
            <Txt tone="text2" style={{ textAlign: 'center' }}>
              {failed ? d.today.locationFailed : d.common.loading}
            </Txt>
            {failed ? <Button title={d.common.retry} onPress={() => sync(true)} style={{ alignSelf: 'stretch' }} /> : null}
          </>
        )}
      </Card>
    );
  }

  const denied = perm === 'denied' && !canAsk;
  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Ionicons name={denied ? 'location-outline' : 'navigate-circle-outline'} size={24} color={colors.primary} />
        <Txt v="h3" style={{ flex: 1 }}>
          {denied ? d.today.locationDeniedTitle : d.today.locationTitle}
        </Txt>
      </View>
      <Txt tone="text2">{denied ? d.today.locationDeniedBody : d.today.locationBody}</Txt>
      {denied ? (
        <Button kind="secondary" title={d.today.openSettings} onPress={() => Linking.openSettings()} />
      ) : (
        <Button
          title={d.today.locationAllow}
          loading={busy}
          onPress={async () => {
            try {
              const s = await requestLocationPermission();
              const r = await getLocationPermission();
              setPerm(s);
              setCanAsk(r.canAskAgain);
              if (s === 'granted') sync(true);
            } catch {
              // Permission API failed; re-read the current state instead of leaving an unhandled rejection.
              checkRef.current();
            }
          }}
        />
      )}
    </Card>
  );
}
