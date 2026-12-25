import * as Linking from 'expo-linking';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { ForceUpdate, Maintenance, ProfileError } from '@/components/Blocking';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Logo } from '@/components/Logo';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SessionEffects } from '@/components/SessionEffects';
import { ToastProvider } from '@/components/Toast';
import { AppConfigProvider, useAppConfig } from '@/hooks/AppConfig';
import { I18nProvider } from '@/i18n';
import { access } from '@/lib/access';
import { APP_VERSION } from '@/lib/config';
import { versionLt } from '@/lib/date';
import { installErrorHandler, setErrorScreen } from '@/services/errors';
import { startEvents, track } from '@/services/events';
import { usePushTaps } from '@/services/push';
import { useTheme } from '@/theme';

installErrorHandler();
SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { ready, user, guest, isAnonymous, isMember, onboarded, meStatus, refreshMe, signOut } = useAuth();
  const segments = useSegments();
  const config = useAppConfig();
  const loadingMe = !!user && (meStatus === 'idle' || meStatus === 'loading');
  const booting = !ready || loadingMe || (config.loading && !config.data);

  const { inApp, onboarding, signIn, profileSetup, home } = access({ user: !!user, isAnonymous, isMember, guest, onboarded, meStatus });

  useEffect(() => {
    if (!booting) SplashScreen.hideAsync().catch(() => {});
  }, [booting]);
  useEffect(() => startEvents(), []);
  useEffect(() => setErrorScreen(segments.join('/')), [segments]);
  useEffect(() => {
    // Listened to directly: a hook would not report the same widget link again on a later day.
    const opened = (url: string | null) => {
      if (url && /[?&]src=widget\b/.test(url)) track('widget_open');
    };
    opened(Linking.getLinkingURL());
    const sub = Linking.addEventListener('url', (e) => opened(e.url));
    return () => sub.remove();
  }, []);
  usePushTaps(!booting && inApp);

  if (booting) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Logo size={96} />
      </View>
    );
  }
  const cfg = config.data;
  if (cfg?.minVersion && versionLt(APP_VERSION, cfg.minVersion)) return <ForceUpdate />;
  if (cfg?.maintenance) return <Maintenance onRetry={config.reload} />;
  if (user && meStatus === 'error') return <ProfileError onRetry={refreshMe} onSignOut={isAnonymous ? undefined : signOut} />;

  const base = isDark ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border, primary: colors.primary } }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={inApp} redirectTo={home}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={onboarding} redirectTo={home}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signIn} redirectTo={home}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={profileSetup} redirectTo={home}>
          <Stack.Screen name="profile-setup" />
        </Stack.Protected>
        <Stack.Protected guard={inApp} redirectTo={home}>
          <Stack.Screen name="question/[id]" options={headerOpts(colors)} />
          <Stack.Screen name="settings" options={headerOpts(colors)} />
          <Stack.Screen name="discover" options={headerOpts(colors)} />
        </Stack.Protected>
        <Stack.Protected guard={isMember} redirectTo={home}>
          <Stack.Screen name="edit-profile" options={headerOpts(colors)} />
          <Stack.Screen name="suggest" options={{ ...headerOpts(colors), presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
      {user && inApp ? <SessionEffects /> : null}
      <OfflineBanner />
    </ThemeProvider>
  );
}

const headerOpts = (c: ReturnType<typeof useTheme>['colors']) => ({
  headerShown: true,
  headerStyle: { backgroundColor: c.bg },
  headerTintColor: c.text,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal' as const,
});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <I18nProvider>
          <AuthProvider>
            <AppConfigProvider>
              <ToastProvider>
                <RootNavigator />
              </ToastProvider>
            </AppConfigProvider>
          </AuthProvider>
        </I18nProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
