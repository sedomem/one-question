import * as WebBrowser from 'expo-web-browser';
import { Fragment } from 'react';

import { useI18n } from '@/i18n';
import { LEGAL } from '@/lib/config';

import { Txt } from './ui';

/** 13+ and terms sentence; `{terms}` and `{privacy}` in the text become links. */
export function LegalConsent({ text }: { text: string }) {
  const { d } = useI18n();
  const links: Record<string, [string, string]> = {
    '{terms}': [d.setup.terms, LEGAL.terms],
    '{privacy}': [d.setup.privacy, LEGAL.privacy],
  };
  return (
    <Txt v="small" tone="text3" style={{ textAlign: 'center' }}>
      {text.split(/(\{terms\}|\{privacy\})/).map((part, i) => {
        const link = links[part];
        return link ? (
          <Txt key={i} v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(link[1])}>
            {link[0]}
          </Txt>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </Txt>
  );
}
