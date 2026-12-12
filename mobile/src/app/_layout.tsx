import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { ForceUpdate, Maintenance, ProfileError } from '@/components/Blocking';
import { Logo } from '@/components/Logo';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SessionEffects } from '@/components/SessionEffects';
import { ToastProvider } from '@/components/Toast';
import { AppConfigProvider, useAppConfig } from '@/hooks/AppConfig';
import { I18nProvider } from '@/i18n';
import { APP_VERSION } from '@/lib/config';
import { versionLt } from '@/lib/date';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { ready, user, guest, onboarded, meStatus, refreshMe, signOut } = useAuth();
  const config = useAppConfig();
  const loadingMe = !!user && (meStatus === 'idle' || meStatus === 'loading');
  const booting = !ready || loadingMe || (config.loading && !config.data);

  useEffect(() => {
    if (!booting) SplashScreen.hideAsync().catch(() => {});
  }, [booting]);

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
  if (user && meStatus === 'error') return <ProfileError onRetry={refreshMe} onSignOut={signOut} />;

  const hasProfile = !!user && meStatus === 'ready';
  const inApp = hasProfile || (!user && guest);
  const base = isDark ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border, primary: colors.primary } }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={!user && !guest && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!user && !guest}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={!!user && meStatus === 'missing'}>
          <Stack.Screen name="profile-setup" />
        </Stack.Protected>
        <Stack.Protected guard={hasProfile}>
          <Stack.Screen name="question/[id]" options={headerOpts(colors)} />
          <Stack.Screen name="settings" options={headerOpts(colors)} />
          <Stack.Screen name="discover" options={headerOpts(colors)} />
          <Stack.Screen name="edit-profile" options={headerOpts(colors)} />
          <Stack.Screen name="suggest" options={{ ...headerOpts(colors), presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
      {hasProfile ? <SessionEffects /> : null}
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
      <I18nProvider>
        <AuthProvider>
          <AppConfigProvider>
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </AppConfigProvider>
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
