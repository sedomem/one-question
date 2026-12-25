/** EEA + UK + Switzerland: anonymous counts need an active choice there. */
const OPT_IN = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR EL HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB UK CH AX GF GP MQ RE YT MF GI GG JE IM'.split(' '),
);

/** Default of the usage counts switch. An unknown region counts as one that needs an active choice. */
export const defaultUsage = (region: string | null | undefined) => !!region && !OPT_IN.has(region.toUpperCase());

/** null = a new install that has not passed the welcome screen: nothing may be recorded or sent. */
export function initialUsage(stored: string | null, isNew: boolean, region: string | null | undefined): boolean | null {
  if (stored === '1') return true;
  if (stored === '0') return false;
  return isNew ? null : defaultUsage(region);
}
