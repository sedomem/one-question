import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { api } from '@/lib/api';
import { utcDate } from '@/lib/date';

const K_SENT = 'oq:locSent';

export type LocPermission = 'granted' | 'denied' | 'undetermined';

export async function getLocationPermission(): Promise<{ status: LocPermission; canAskAgain: boolean }> {
  const r = await Location.getForegroundPermissionsAsync();
  return { status: r.status as LocPermission, canAskAgain: r.canAskAgain };
}

export async function requestLocationPermission(): Promise<LocPermission> {
  const r = await Location.requestForegroundPermissionsAsync();
  return r.status as LocPermission;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Sends coarse coordinates at most once per UTC day (or when forced). Returns the resolved place. */
export async function syncLocation(force = false): Promise<{ country: string; city: string } | null> {
  const today = utcDate();
  if (!force && (await AsyncStorage.getItem(K_SENT).catch(() => null)) === today) return null;
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  let pos = await Location.getLastKnownPositionAsync({ maxAge: 6 * 3600 * 1000 }).catch(() => null);
  if (!pos) pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const res = await api<{ country: string; city: string }>('/v1/location', {
    method: 'POST',
    body: { lat: round2(pos.coords.latitude), lon: round2(pos.coords.longitude) },
  });
  await AsyncStorage.setItem(K_SENT, today).catch(() => {});
  return res;
}

export const clearLocationCache = () => AsyncStorage.removeItem(K_SENT).catch(() => {});
