// ISO 3166 numeric (world-atlas ids) -> alpha-2, for the countries present in countries-110m.
const RAW =
  '242FJ834TZ732EH124CA840US398KZ860UZ598PG360ID032AR152CL180CD706SO404KE729SD148TD332HT214DO643RU044BS238FK578NO304GL260TF626TL710ZA426LS484MX858UY076BR068BO604PE170CO591PA188CR558NI340HN222SV320GT084BZ862VE328GY740SR250FR218EC630PR388JM192CU716ZW072BW516NA686SN466ML478MR204BJ562NE566NG120CM768TG288GH384CI324GN624GW430LR694SL854BF140CF178CG266GA226GQ894ZM454MW508MZ748SZ024AO108BI376IL422LB450MG275PS270GM788TN012DZ400JO784AE634QA414KW368IQ512OM548VU116KH764TH418LA104MM704VN408KP410KR496MN356IN050BD064BT524NP586PK004AF762TJ417KG795TM364IR760SY051AM752SE112BY804UA616PL040AT348HU498MD642RO440LT428LV233EE276DE100BG300GR792TR008AL191HR756CH442LU056BE528NL620PT724ES372IE540NC090SB554NZ036AU144LK156CN158TW380IT208DK826GB352IS031AZ268GE608PH458MY096BN705SI246FI703SK203CZ232ER392JP600PY887YE682SA010AQ196CY504MA818EG434LY231ET262DJ800UG646RW070BA807MK688RS499ME780TT728SS';

export const NUMERIC_TO_ALPHA2: Record<string, string> = {};
for (let i = 0; i < RAW.length; i += 5) NUMERIC_TO_ALPHA2[RAW.slice(i, i + 3)] = RAW.slice(i + 3, i + 5);

/** Features without an ISO id in world-atlas. */
export const NAME_TO_ALPHA2: Record<string, string> = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' };

const OVERRIDES: Record<string, Record<string, string>> = {
  tr: { TR: 'Türkiye', XK: 'Kosova' },
  en: { TR: 'Türkiye', XK: 'Kosovo' },
};

const cache = new Map<string, Intl.DisplayNames | null>();
function displayNames(lang: string) {
  if (!cache.has(lang)) {
    try {
      cache.set(lang, new Intl.DisplayNames([lang], { type: 'region' }));
    } catch {
      cache.set(lang, null);
    }
  }
  return cache.get(lang) ?? null;
}

export function countryName(code: string | undefined, lang: string) {
  if (!code) return '';
  const cc = code.toUpperCase();
  const o = OVERRIDES[lang]?.[cc];
  if (o) return o;
  try {
    return displayNames(lang)?.of(cc) ?? cc;
  } catch {
    return cc;
  }
}

export function flag(code: string | undefined) {
  if (!code || code.length !== 2) return '🌐';
  const cc = code.toUpperCase();
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
