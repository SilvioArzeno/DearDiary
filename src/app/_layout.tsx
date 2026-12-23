import { useEffect } from 'react';
import { AppState } from 'react-native';
import { track } from '@/analytics';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { YesevaOne_400Regular } from '@expo-google-fonts/yeseva-one';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold } from '@expo-google-fonts/figtree';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { color } from '@/theme';
import * as store from '@/data/store';
import { useAgenda } from '@/data/store';
import { seedIfEmpty } from '@/dev/seed';
import { loadSettings, settings, useSettings } from '@/data/settings';
import { startSync } from '@/data/sync';
import { configured, initAuth, onSignOut, useAuth } from '@/auth';
// Module scope on purpose: defines the background notification tasks before a headless start.
import { cancelAllNotifications, startNotifications } from '@/notify';
import { removeAppCalendar, startCalendar } from '@/calendar';
import { applyAnalyticsChoice, identify } from '@/analytics/posthog';
import { startItemAnalytics } from '@/analytics/items';
import { billingUser } from '@/billing';

SplashScreen.preventAutoHideAsync().catch(() => {});
const started = Date.now();

onSignOut(async () => {
  identify(null);
  await cancelAllNotifications();
  if (settings().calendar) await removeAppCalendar();
});

export default function Layout() {
  const [fonts] = useFonts({ YesevaOne_400Regular, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold });
  const ready = useAgenda((x) => x.ready);
  const authReady = useAuth((a) => a.ready);
  const signedIn = useAuth((a) => !!a.session);
  const userId = useAuth((a) => a.session?.user.id ?? null);
  // End-to-end test builds start on the agenda (docs/TESTING.md).
  const onboarded = useSettings().onboarded || process.env.EXPO_PUBLIC_E2E === '1';

  useEffect(() => {
    let stops: (() => void)[] = [];
    loadSettings()
      .then(applyAnalyticsChoice)
      .then(store.load)
      .then(initAuth)
      .then(() => (configured ? undefined : seedIfEmpty()))
      .then(() => {
        stops = [startNotifications(), startCalendar(), startItemAnalytics()];
      });
    return () => stops.forEach((f) => f());
  }, []);

  useEffect(() => {
    if (userId) identify(userId);
    billingUser(userId);
  }, [userId]);

  // Sync runs only while someone is signed in.
  useEffect(() => (signedIn ? startSync() : undefined), [signedIn]);

  useEffect(() => {
    if (!fonts || !ready || !authReady) return;
    SplashScreen.hideAsync().catch(() => {});
    track('app_opened', { cold: true, ms_to_agenda: Date.now() - started });
    const sub = AppState.addEventListener('change', (a) => a === 'active' && track('app_opened', { cold: false }));
    return () => sub.remove();
  }, [fonts, ready, authReady]);
  if (!fonts || !ready || !authReady) return null;

  // Without a server (local-only copy) the agenda is open to everyone on this phone.
  const inside = signedIn || !configured;
  return (
    <SafeAreaProvider>
      {/* Light theme only: the white design is kept even when the phone is in dark mode. */}
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.background } }}>
        <Stack.Protected guard={!inside}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={inside && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={inside && onboarded}>
          <Stack.Screen name="index" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="consent" options={{ presentation: 'modal' }} />
          <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
