// The Supabase client. Only public values reach the app (URL and anon key). Without them
// the app runs local-only: the agenda works, sign-in and understanding say so.
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// SecureStore values should stay small, and a session can be larger: split it in parts.
const PART = 1800;
const opts = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const secure: SupportedStorage = {
  async getItem(key) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`, opts));
    if (!n) return null;
    let out = '';
    for (let i = 0; i < n; i++) out += (await SecureStore.getItemAsync(`${key}.${i}`, opts)) ?? '';
    return out;
  },
  async setItem(key, value) {
    const old = Number(await SecureStore.getItemAsync(`${key}.n`, opts)) || 0;
    const n = Math.ceil(value.length / PART);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PART, (i + 1) * PART), opts);
    await SecureStore.setItemAsync(`${key}.n`, String(n), opts);
    for (let i = n; i < old; i++) await SecureStore.deleteItemAsync(`${key}.${i}`, opts);
  },
  async removeItem(key) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`, opts)) || 0;
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`, opts);
    await SecureStore.deleteItemAsync(`${key}.n`, opts);
  },
};

export const supabase =
  URL && ANON
    ? createClient(URL, ANON, {
        auth: {
          storage: Platform.OS === 'web' ? undefined : secure,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

// Refresh the session only while the app is in the foreground.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
