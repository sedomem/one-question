import { statIncrements, type AnswerDims } from './util';

/** ISO-3166-1 alpha-2 officially assigned codes (249). Used to validate manually chosen countries. */
const CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW';
export const COUNTRY_CODES: ReadonlySet<string> = new Set(CODES.split(' '));

/** Uppercased code if it is a valid ISO-3166 alpha-2 code, else null. */
export function normalizeCountry(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const c = v.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && COUNTRY_CODES.has(c) ? c : null;
}

export type CountrySource = 'gps' | 'manual' | 'ip';
/** Manually chosen countries are not location-verified: excluded from country/city stats buckets. */
export const countsForGeo = (source: unknown): boolean => source !== 'manual';

/** Stats field paths to increment/decrement for one answer: manual country → no byCountry/byCity, country from IP → no byCity. */
export function answerStatPaths(a: AnswerDims, countrySource?: unknown): string[] {
  const paths = statIncrements(a);
  if (countrySource === 'ip') return paths.filter((p) => !p.startsWith('byCity.'));
  return countsForGeo(countrySource) ? paths : paths.filter((p) => !p.startsWith('byCountry.') && !p.startsWith('byCity.'));
}
