import * as SplashScreen from 'expo-splash-screen';
import { Component, type ReactNode } from 'react';

import { deviceLang, dictFor } from '@/i18n';
import { reportError } from '@/services/errors';

import { FullScreen } from './Blocking';
import { Logo } from './Logo';
import { StateView } from './ui';

/** Last resort for render errors. Sits above every provider, so it reads the strings without useI18n. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(e: unknown) {
    reportError(e);
    // A crash while starting would otherwise leave the splash screen over this one.
    SplashScreen.hideAsync().catch(() => {});
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { flow, common } = dictFor(deviceLang());
    return (
      <FullScreen>
        <StateView icon={<Logo size={72} />} title={flow.crashTitle} body={flow.crashBody} action={common.retry} onAction={() => this.setState({ failed: false })} />
      </FullScreen>
    );
  }
}
