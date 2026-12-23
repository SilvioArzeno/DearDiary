// Calls the `understand` server function. The app never builds the prompt: it sends
// what she said, her local date and time, the recent conversation and the relevant items.
import { readAnswer, type Answer, type Item, type Turn } from '@core';
import { APP, DEFAULTS } from '@/config';
import { fakeUnderstand } from './fake';

export type UnderstandRequest = {
  said: string;
  today: string; // YYYY-MM-DD, her local date
  time: string; // HH:MM, her local time
  tz: string; // IANA zone, for usage_daily's local date
  items: Item[];
  hist: Turn[];
};

export type FailCode =
  | 'offline'
  | 'timeout'
  | 'limit'
  | 'burst'
  | 'paused'
  | 'consent'
  | 'signin'
  | 'upgrade'
  | 'notConfigured'
  | 'generic';

export type UnderstandResult = { ok: true; answer: Answer; ms: number } | { ok: false; code: FailCode; ms: number };

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
// Development and end-to-end builds only; production builds never set EXPO_PUBLIC_E2E.
const FAKE = (__DEV__ || process.env.EXPO_PUBLIC_E2E === '1') && process.env.EXPO_PUBLIC_FAKE_AI === '1';

// Set by the auth module once it exists; returns the signed-in user's access token.
let tokenProvider: () => Promise<string | null> = async () => null;
export const setTokenProvider = (f: () => Promise<string | null>) => (tokenProvider = f);

const SERVER_CODES: Record<string, FailCode> = {
  limit_reached: 'limit',
  burst: 'burst',
  paused: 'paused',
  consent_required: 'consent',
  unauthorized: 'signin',
  upgrade_required: 'upgrade',
};

export async function understand(req: UnderstandRequest): Promise<UnderstandResult> {
  const t0 = Date.now();
  const ms = () => Date.now() - t0;
  if (FAKE) {
    try {
      return { ok: true, answer: await fakeUnderstand(req), ms: ms() };
    } catch {
      return { ok: false, code: 'generic', ms: ms() };
    }
  }
  if (!URL_BASE || !ANON) return { ok: false, code: 'notConfigured', ms: ms() };
  const token = await tokenProvider();
  if (!token) return { ok: false, code: 'signin', ms: ms() };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), DEFAULTS.understandTimeoutMs + 5_000);
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/understand`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        apikey: ANON,
        'x-app-version': APP.version,
      },
      body: JSON.stringify(req),
      signal: ctl.signal,
    });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) return { ok: false, code: SERVER_CODES[j.code as string] ?? (j.code === 'timeout' ? 'timeout' : 'generic'), ms: ms() };
    return { ok: true, answer: readAnswer(j), ms: ms() };
  } catch (e) {
    return { ok: false, code: (e as Error)?.name === 'AbortError' ? 'timeout' : 'offline', ms: ms() };
  } finally {
    clearTimeout(timer);
  }
}
