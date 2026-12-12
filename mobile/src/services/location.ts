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

const CODES =
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW';

/** ISO 3166-1 alpha-2 codes (inhabited territories + XK) selectable as a manual country. */
export const COUNTRY_CODES: readonly string[] = CODES.split(' ');
const CODE_SET = new Set(COUNTRY_CODES);
export const isCountryCode = (c: unknown): c is string => typeof c === 'string' && CODE_SET.has(c);

/** Manually chosen country (no location permission needed). Validated client-side; the server re-validates. */
export async function setManualCountry(code: string): Promise<{ country: string; city: null; source: 'manual' }> {
  if (!isCountryCode(code)) throw new Error('INVALID_COUNTRY');
  return api<{ country: string; city: null; source: 'manual' }>('/v1/location/manual', { method: 'POST', body: { country: code } });
}
