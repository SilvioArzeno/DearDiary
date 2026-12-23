// Wiring shared by the Deno Edge Functions: the service-role client, PostHog capture,
// and small response helpers. Deno-only (npm: imports); not imported by tests.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

export const env = (k: string) => Deno.env.get(k) ?? '';

// Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY into every function.
export const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function userFromToken(token: string) {
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : { id: data.user.id };
}

// PostHog capture over HTTP. Without POSTHOG_API_KEY it does nothing.
export async function capture(event: string, distinctId: string, properties: Record<string, unknown>) {
  const key = env('POSTHOG_API_KEY');
  if (!key) return;
  const host = env('POSTHOG_HOST') || 'https://us.i.posthog.com';
  await fetch(`${host}/i/v0/e/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ api_key: key, event, distinct_id: distinctId, properties: { ...properties, $process_person_profile: distinctId !== 'server' } }),
    signal: AbortSignal.timeout(3000),
  });
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
