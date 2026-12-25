import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import { Sheet } from '@/components/Sheet';
import { Button, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { LEGAL } from '@/lib/config';
import { space } from '@/theme';

const K = 'oq:aiConsent';
export const clearAiConsent = () => AsyncStorage.removeItem(K).catch(() => {});

/**
 * Asks once per device before text the user wrote goes to an AI provider.
 * `await ensure()` before sending (false = do not send) and render `dialog` in the screen.
 */
export function useAiConsent(): { ensure: () => Promise<boolean>; dialog: ReactNode } {
  const { d } = useI18n();
  const [open, setOpen] = useState(false);
  const answer = useRef<((ok: boolean) => void) | null>(null);

  const finish = useCallback((ok: boolean) => {
    setOpen(false);
    answer.current?.(ok);
    answer.current = null;
  }, []);
  // Leaving the screen counts as "no", so no caller waits forever.
  useEffect(() => () => answer.current?.(false), []);

  const ensure = useCallback(async () => {
    if ((await AsyncStorage.getItem(K).catch(() => null)) === '1') return true;
    answer.current?.(false);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setOpen(true);
    });
  }, []);

  const dialog = (
    <Sheet visible={open} onClose={() => finish(false)} title={d.flow.aiTitle}>
      <Txt tone="text2" style={{ marginBottom: space(3) }}>
        {d.flow.aiBody}
      </Txt>
      <Txt v="small" tone="primary" accessibilityRole="link" style={{ marginBottom: space(4) }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>
        {d.setup.privacy}
      </Txt>
      <Button
        title={d.flow.aiAccept}
        onPress={() => {
          AsyncStorage.setItem(K, '1').catch(() => {});
          finish(true);
        }}
      />
      <Button kind="ghost" title={d.common.cancel} onPress={() => finish(false)} />
    </Sheet>
  );
  return { ensure, dialog };
}
