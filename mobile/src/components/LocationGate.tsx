import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import type { MeResponse } from '@/lib/types';
import { getLocationPermission, isCountryCode, type LocPermission, requestLocationPermission, setManualCountry, syncLocation } from '@/services/location';
import { space, useTheme } from '@/theme';

import { CountryPicker } from './CountryPicker';
import { Button, Card, Skeleton, Txt } from './ui';

/** `/v1/me` may carry how the country was set (server-side addition). */
type Source = 'gps' | 'manual' | undefined;
const sourceOf = (m: MeResponse | null): Source => (m as (MeResponse & { countrySource?: Source }) | null)?.countrySource;

/** Renders children only once location permission is granted and the server knows the user's country. */
export function LocationGate({ children }: { children: ReactNode }) {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const { me, setMe } = useAuth();
  const [perm, setPerm] = useState<LocPermission | 'checking'>('checking');
  const [canAsk, setCanAsk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [manualError, setManualError] = useState(false);
  const manual = sourceOf(me) === 'manual';

  const sync = useCallback(
    async (force: boolean) => {
      setBusy(true);
      setFailed(false);
      try {
        const r = await syncLocation(force);
        if (r) setMe((m) => (m ? ({ ...m, country: r.country, city: r.city, countrySource: 'gps' } as MeResponse) : m));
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
    // A manual country is replaced by GPS as soon as permission is granted (force sync).
    if (r.status === 'granted') sync(!me?.country || manual);
  }, [sync, me?.country, manual]);
  // AppState listener is registered once; always call the latest `check` (fresh me.country).
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => {
    checkRef.current();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && checkRef.current());
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = async (code: string) => {
    if (!isCountryCode(code)) return;
    setManualError(false);
    setBusy(true);
    try {
      const r = await setManualCountry(code);
      setMe((m) => (m ? ({ ...m, country: r.country, city: undefined, countrySource: 'manual' } as MeResponse) : m));
      setPicking(false);
    } catch {
      setManualError(true);
    } finally {
      setBusy(false);
    }
  };
  const picker = <CountryPicker visible={picking} onClose={() => setPicking(false)} onSelect={choose} selected={me?.country} />;

  if (perm === 'checking') return <Skeleton h={120} r={16} />;

  if (perm === 'granted' && me?.country && !manual) return <>{children}</>;

  // Country chosen by hand (permission not granted): continue, with a note and a way to change it.
  if (me?.country && manual) {
    return (
      <View style={{ gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Txt v="small" tone="text2" style={{ flex: 1 }}>
            {f(d.entry.country, { c: `${flag(me.country)} ${countryName(me.country, lang)}` })}
          </Txt>
          <Button kind="ghost" title={d.entry.change} onPress={() => setPicking(true)} />
        </View>
        <Txt v="tiny" tone="text3">
          {d.entry.manualNote}
        </Txt>
        {manualError ? (
          <Txt v="small" tone="danger" accessibilityRole="alert">
            {d.entry.manualFailed}
          </Txt>
        ) : null}
        {children}
        {picker}
      </View>
    );
  }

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
            {failed ? <Button kind="ghost" title={d.entry.pickCountry} onPress={() => setPicking(true)} style={{ alignSelf: 'stretch' }} /> : null}
          </>
        )}
        {picker}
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
      <Button kind="ghost" title={d.entry.pickCountry} onPress={() => setPicking(true)} />
      <Txt v="tiny" tone="text3">
        {d.entry.manualNote}
      </Txt>
      {manualError ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {d.entry.manualFailed}
        </Txt>
      ) : null}
      {picker}
    </Card>
  );
}
