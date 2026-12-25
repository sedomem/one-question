import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ApiError } from '@/lib/api';
import type { Lang, Localized } from '@/lib/types';

import { type Dict, en } from './en';
import { tr } from './tr';

const dicts: Record<Lang, Dict> = { tr, en };
/** Non-React access to a language's strings (e.g. native notification channel names). */
export const dictFor = (l: Lang): Dict => dicts[l] ?? en;
const KEY = 'oq:lang';

export function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return code === 'tr' ? 'tr' : 'en';
}

type Vars = Record<string, string | number>;
const num = (v: unknown) => Number(String(v ?? '').replace(/[^\d.-]/g, ''));
/** `{n}` inserts a var; `{n|one|other}` picks the singular form when the var equals 1. */
const fill = (s: string, vars?: Vars) =>
  vars
    ? s
        .replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, k, one, other) => (num(vars[k]) === 1 ? one : other))
        .replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
    : s;

interface I18n {
  lang: Lang;
  d: Dict;
  setLang: (l: Lang) => void;
  f: (s: string, vars?: Vars) => string;
  upper: (s: string) => string;
  loc: (v?: Localized | null) => string;
  errorText: (e: unknown) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang());

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => (v === 'tr' || v === 'en') && setLangState(v))
      .catch(() => {});
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    AsyncStorage.setItem(KEY, l).catch(() => {});
  }, []);

  const value = useMemo<I18n>(() => {
    const d = dicts[lang];
    return {
      lang,
      d,
      setLang,
      f: fill,
      upper: (s) => s.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US'),
      loc: (v) => (v ? v[lang] || v.en || v.tr || '' : ''),
      errorText: (e) => {
        if (e instanceof ApiError) {
          if (e.code === 'NETWORK') return d.common.networkError;
          const known = (d.errors as Record<string, string>)[e.code] ?? (d.flow.errors as Record<string, string>)[e.code];
          return known ?? d.common.error;
        }
        return d.common.error;
      },
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}
