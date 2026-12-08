import { createContext, type ReactNode, useContext } from 'react';

import type { AppConfig } from '@/lib/types';

import { fetchConfig } from './data';
import { type AsyncState, useAsync } from './useAsync';

const Ctx = createContext<AsyncState<AppConfig> | null>(null);

export function AppConfigProvider({ children }: { children: ReactNode }) {
  const state = useAsync(fetchConfig, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useAppConfig() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppConfig outside provider');
  return v;
}
