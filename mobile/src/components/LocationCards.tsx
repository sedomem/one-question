import { useState } from 'react';
import { Linking } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/components/Toast';
import { useDismissible } from '@/hooks/useDismissible';
import { useI18n } from '@/i18n';
import type { MeResponse } from '@/lib/types';
import { getLocationPermission, isCountryCode, requestLocationPermission, setManualCountry, syncLocation } from '@/services/location';
import { space } from '@/theme';

import { CountryPicker } from './CountryPicker';
import { PromptCard } from './PromptCard';
import { Button, Card, Txt } from './ui';

/** Country list that saves the choice to the account. `onSaved` runs after the server accepted it. */
function useManualCountry(onSaved?: () => void) {
  const { me, setMe } = useAuth();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const choose = async (code: string) => {
    if (!isCountryCode(code)) return;
    setFailed(false);
    setOpen(false);
    try {
      const r = await setManualCountry(code);
      setMe((m) => (m ? { ...m, country: r.country, city: undefined, countrySource: 'manual' } : m));
      onSaved?.();
    } catch {
      setFailed(true);
    }
  };
  return {
    failed,
    show: () => setOpen(true),
    picker: <CountryPicker visible={open} onClose={() => setOpen(false)} onSelect={choose} selected={me?.country} />,
  };
}

/** The server could not tell the country from the connection: choose it once, then the answer is sent. */
export function CountryNeeded({ onSaved }: { onSaved: () => void }) {
  const { d } = useI18n();
  const manual = useManualCountry(onSaved);
  return (
    <Card style={{ gap: space(3) }}>
      <Txt v="h3" accessibilityRole="alert">
        {d.flow.countryNeededTitle}
      </Txt>
      <Txt tone="text2">{d.flow.countryNeededBody}</Txt>
      <Button title={d.entry.pickerTitle} onPress={manual.show} />
      <Txt v="tiny" tone="text3">
        {d.entry.manualNote}
      </Txt>
      {manual.failed ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {d.entry.manualFailed}
        </Txt>
      ) : null}
      {manual.picker}
    </Card>
  );
}

const hasPlace = (m: MeResponse) => !!m.city || m.countrySource === 'gps';

/** After the reveal, for members whose city is unknown. Location is asked only when they tap. */
export function AddCityCard() {
  const { d } = useI18n();
  const { me, setMe } = useAuth();
  const toast = useToast();
  const [visible, dismiss] = useDismissible('city', 14);
  const [busy, setBusy] = useState(false);
  const manual = useManualCountry();
  if (!visible || !me || hasPlace(me)) return null;

  const add = async () => {
    setBusy(true);
    try {
      const before = await getLocationPermission();
      const status = before.status === 'granted' ? 'granted' : await requestLocationPermission();
      if (status !== 'granted') {
        if (!before.canAskAgain) await Linking.openSettings();
        return;
      }
      const r = await syncLocation(true);
      if (!r) return;
      setMe((m) => (m ? { ...m, country: r.country, city: r.city, countrySource: 'gps' } : m));
      toast(d.flow.cityDone);
    } catch {
      toast(d.today.locationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PromptCard
      icon="location-outline"
      title={d.flow.cityTitle}
      body={d.flow.cityBody}
      action={d.flow.cityCta}
      loading={busy}
      onAction={add}
      onDismiss={dismiss}>
      <Button kind="ghost" title={d.flow.countryManual} disabled={busy} onPress={manual.show} />
      {manual.failed ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {d.entry.manualFailed}
        </Txt>
      ) : null}
      {manual.picker}
    </PromptCard>
  );
}
