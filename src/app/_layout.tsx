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
import { loadSettings } from '@/data/settings';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  const [fonts] = useFonts({ YesevaOne_400Regular, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold });
  const ready = useAgenda((x) => x.ready);
  useEffect(() => {
    loadSettings().then(store.load).then(seedIfEmpty);
  }, []);
  useEffect(() => {
    if (fonts && ready) SplashScreen.hideAsync().catch(() => {});
  }, [fonts, ready]);
  if (!fonts || !ready) return null;
  return (
    <SafeAreaProvider>
      {/* Light theme only: the white design is kept even when the phone is in dark mode. */}
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.background } }} />
    </SafeAreaProvider>
  );
}
