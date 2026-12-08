import { useColorScheme } from 'react-native';

import { dark, light } from './tokens';

export * from './tokens';

export function useTheme() {
  const scheme = useColorScheme();
  const isDark = scheme !== 'light';
  return { colors: isDark ? dark : light, isDark };
}
