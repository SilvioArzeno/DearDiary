import { useEffect } from 'react';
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
import { loadSettings, settings } from '@/data/settings';
import { startSync } from '@/data/sync';
import { configured, initAuth, onSignOut, useAuth } from '@/auth';
// Module scope on purpose: defines the background notification tasks before a headless start.
import { cancelAllNotifications, startNotifications } from '@/notify';
import { removeAppCalendar, startCalendar } from '@/calendar';

SplashScreen.preventAutoHideAsync().catch(() => {});

onSignOut(async () => {
  await cancelAllNotifications();
  if (settings().calendar) await removeAppCalendar();
});

export default function Layout() {
  const [fonts] = useFonts({ YesevaOne_400Regular, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold });
  const ready = useAgenda((x) => x.ready);
  const authReady = useAuth((a) => a.ready);
  const signedIn = useAuth((a) => !!a.session);

  useEffect(() => {
    let stops: (() => void)[] = [];
    loadSettings()
      .then(store.load)
      .then(initAuth)
      .then(() => (configured ? undefined : seedIfEmpty()))
      .then(() => {
        stops = [startNotifications(), startCalendar()];
      });
    return () => stops.forEach((f) => f());
  }, []);

  // Sync runs only while someone is signed in.
  useEffect(() => (signedIn ? startSync() : undefined), [signedIn]);

  useEffect(() => {
    if (fonts && ready && authReady) SplashScreen.hideAsync().catch(() => {});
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
        <Stack.Protected guard={inside}>
          <Stack.Screen name="index" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="consent" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
