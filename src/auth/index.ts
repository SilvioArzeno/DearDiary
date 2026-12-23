// Who is signed in, and every account action: Apple, Google, email with a 6-digit code,
// AI consent, sign-out and account deletion.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { setTokenProvider } from '@/ai/understand';
import * as db from '@/data/db';
import * as store from '@/data/store';
import { loadSettings, setSettings } from '@/data/settings';
import { track } from '@/analytics';
import { applyAnalyticsChoice } from '@/analytics/posthog';

export const CONSENT_VERSION = '1';
export const configured = !!supabase;

export type AuthError = 'cancelled' | 'offline' | 'badLogin' | 'badEmail' | 'weakPassword' | 'badCode' | 'exists' | 'notConfirmed' | 'tooMany' | 'generic';
export type AuthState = { ready: boolean; session: Session | null; consent: boolean };

let state: AuthState = { ready: !supabase, session: null, consent: false };
const listeners = new Set<() => void>();
const set = (p: Partial<AuthState>) => {
  state = { ...state, ...p };
  listeners.forEach((f) => f());
};
export const auth = () => state;
export function useAuth<T>(pick: (s: AuthState) => T): T {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => pick(state),
  );
}

// Things other modules must undo when she leaves (notifications, calendar).
const signOutHooks = new Set<() => Promise<void> | void>();
export const onSignOut = (f: () => Promise<void> | void) => (signOutHooks.add(f), () => signOutHooks.delete(f));

setTokenProvider(async () => {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
});

// A different person signing in on this phone must not see the last person's agenda.
async function adopt(session: Session) {
  const owner = await db.getKV('owner');
  if (owner && owner !== session.user.id) {
    await store.reset(); // also clears settings and the sync cursor
    await loadSettings();
  }
  await db.setKV('owner', session.user.id);
  await refreshProfile();
}

export async function refreshProfile() {
  const id = state.session?.user.id;
  if (!supabase || !id) return;
  const { data } = await supabase.from('profiles').select('ai_consent_at, ai_consent_version, analytics').eq('id', id).maybeSingle();
  if (!data) return;
  const consent = !!data.ai_consent_at && data.ai_consent_version === CONSENT_VERSION;
  set({ consent });
  await setSettings({ analytics: data.analytics });
  await applyAnalyticsChoice();
}

export async function initAuth() {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  set({ session: data.session });
  if (data.session) await adopt(data.session).catch(() => {});
  set({ ready: true });
  supabase.auth.onAuthStateChange((event, session) => {
    const before = state.session?.user.id;
    set({ session });
    if (session && session.user.id !== before) adopt(session).catch(() => {});
    if (event === 'SIGNED_OUT') set({ consent: false });
  });
}

function mapError(e: unknown): AuthError {
  const err = e as { code?: string; name?: string; status?: number; message?: string };
  if (err?.name === 'AuthRetryableFetchError' || /network|fetch/i.test(err?.message || '')) return 'offline';
  switch (err?.code) {
    case 'invalid_credentials':
      return 'badLogin';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'badEmail';
    case 'weak_password':
      return 'weakPassword';
    case 'otp_expired':
    case 'otp_disabled':
      return 'badCode';
    case 'user_already_exists':
    case 'email_exists':
      return 'exists';
    case 'email_not_confirmed':
      return 'notConfirmed';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'tooMany';
  }
  return 'generic';
}
type Result = { ok: true } | { ok: false; error: AuthError };
const fail = (e: unknown): Result => ({ ok: false, error: mapError(e) });

export async function signInWithApple(): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const Apple = await import('expo-apple-authentication');
  try {
    const raw = Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
    const cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!cred.identityToken) return { ok: false, error: 'generic' };
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
    if (error) return fail(error);
    // Apple gives the name only the first time; it is the only name we keep.
    const name = cred.fullName ? Apple.formatFullName(cred.fullName).trim() : '';
    if (name) await supabase.from('profiles').update({ name }).eq('id', data.user.id);
    // Kept server-side only to revoke Apple's access if she deletes her account.
    if (cred.authorizationCode) supabase.functions.invoke('apple-token', { body: { code: cred.authorizationCode } }).catch(() => {});
    track('sign_in', { method: 'apple' });
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return { ok: false, error: 'cancelled' };
    return fail(e);
  }
}

export async function signInWithGoogle(): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = await import('@react-native-google-signin/google-signin');
  try {
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await GoogleSignin.signIn();
    if (!isSuccessResponse(r)) return { ok: false, error: 'cancelled' };
    if (!r.data.idToken) return { ok: false, error: 'generic' };
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: r.data.idToken });
    if (error) return fail(error);
    track('sign_in', { method: 'google' });
    return { ok: true };
  } catch (e) {
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return { ok: false, error: 'cancelled' };
    return fail(e);
  }
}

// Sign-up sends a 6-digit code (the email template must show {{ .Token }}).
export async function signUpWithEmail(email: string, password: string): Promise<Result | { ok: true; needsCode: true }> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) return fail(error);
  // An existing confirmed address comes back with no identities and no session.
  if (data.user && !data.user.identities?.length) return { ok: false, error: 'exists' };
  if (!data.session) return { ok: true, needsCode: true };
  track('sign_up', { method: 'email' });
  return { ok: true };
}

export async function verifyEmailCode(email: string, code: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\D/g, ''), type: 'email' });
  if (error) return fail(error);
  track('sign_up', { method: 'email' });
  return { ok: true };
}

export async function resendCode(email: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
  return error ? fail(error) : { ok: true };
}

export async function signInWithEmail(email: string, password: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return fail(error);
  track('sign_in', { method: 'email' });
  return { ok: true };
}

export async function resetPassword(email: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  return error ? fail(error) : { ok: true };
}

export async function setConsent(given: boolean): Promise<Result> {
  const id = state.session?.user.id;
  if (!supabase || !id) return { ok: false, error: 'generic' };
  const { error } = await supabase
    .from('profiles')
    .update(given ? { ai_consent_at: new Date().toISOString(), ai_consent_version: CONSENT_VERSION } : { ai_consent_at: null, ai_consent_version: null })
    .eq('id', id);
  if (error) return fail(error);
  set({ consent: given });
  track('ai_consent', { accepted: given });
  return { ok: true };
}

async function clearLocal() {
  for (const f of signOutHooks) await Promise.resolve(f()).catch(() => {});
  await store.reset(); // clears items, settings, calendar map and sync cursor
  await loadSettings();
  await db.setKV('owner', null);
  await db.setKV('sync.cursor', null);
}

export async function signOut() {
  await clearLocal();
  if (Platform.OS !== 'web') {
    const g = await import('@react-native-google-signin/google-signin').catch(() => null);
    await g?.GoogleSignin.signOut().catch(() => {});
  }
  await supabase?.auth.signOut().catch(() => {});
}

export async function deleteAccount(): Promise<Result> {
  if (!supabase) return { ok: false, error: 'generic' };
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) return fail(error);
  track('account_deleted', {});
  await clearLocal();
  await setSettings({ onboarded: false });
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  return { ok: true };
}

// Her analytics choice is kept on the phone and in her profile.
export async function setAnalyticsChoice(on: boolean) {
  await setSettings({ analytics: on });
  await applyAnalyticsChoice();
  const id = state.session?.user.id;
  if (supabase && id) await supabase.from('profiles').update({ analytics: on }).eq('id', id);
}
