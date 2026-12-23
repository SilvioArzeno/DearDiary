// PostHog: product analytics, error tracking and feature flags.
// Off without EXPO_PUBLIC_POSTHOG_KEY, and whenever she turns analytics off.
// Never sends item titles, transcripts, prompts, replies, names or emails: events go
// through the allowlist in events.ts, then through scrub() as a last check.
// No GeoIP (no city or country), no touch or screen autocapture, no session replay.
import { useSyncExternalStore } from 'react';
import PostHog from 'posthog-react-native';
import { APP } from '@/config';
import { settings } from '@/data/settings';
import { setSink } from './index';
import { scrub } from './scrub';

const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

export const posthog = KEY
  ? new PostHog(KEY, {
      host: HOST,
      disableGeoip: true,
      personProfiles: 'identified_only',
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
      defaultOptIn: false, // nothing is sent until startAnalytics() checks her choice
      errorTracking: { autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: false } },
      before_send: (e) => scrub(e),
    })
  : null;

// Feature flags we read. Unknown or unreachable means the default.
const FLAG_DEFAULTS = { paywall_enabled: false };
type Flag = keyof typeof FLAG_DEFAULTS;
const flagListeners = new Set<() => void>();
export const flag = (k: Flag): boolean => (posthog?.isFeatureEnabled(k) ?? FLAG_DEFAULTS[k]) === true;
export function useFlag(k: Flag) {
  return useSyncExternalStore(
    (f) => (flagListeners.add(f), () => flagListeners.delete(f)),
    () => flag(k),
  );
}
posthog?.onFeatureFlags(() => flagListeners.forEach((f) => f()));

// Apply her current choice. Called at start and whenever the setting changes.
export async function applyAnalyticsChoice() {
  if (!posthog) return;
  if (settings().analytics) {
    await posthog.optIn();
    posthog.register({ app_version: APP.version });
    setSink((name, props) => posthog.capture(name, props));
  } else {
    setSink(null);
    await posthog.optOut();
  }
}

// Identified by the Supabase user id only: no email, no name.
export function identify(userId: string | null) {
  if (!posthog) return;
  if (userId) posthog.identify(userId);
  else posthog.reset();
}
