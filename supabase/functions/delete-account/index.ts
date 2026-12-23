// POST /functions/v1/delete-account — deletes everything about her: revokes the Apple
// token, asks PostHog and RevenueCat to delete their copies, then deletes the auth user
// (profiles, items, usage and apple_tokens go with it through ON DELETE CASCADE).
// A store subscription is not cancelled here; the app tells her how before she confirms.
import { revoke } from '../_shared/apple.ts';
import { admin, env, json, userFromToken } from '../_shared/server.ts';

async function tryStep(name: string, f: () => Promise<unknown>) {
  try {
    await f();
  } catch {
    console.log(`delete-account: ${name} failed`);
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { code: 'method' });
  const user = await userFromToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!user) return json(401, { code: 'unauthorized' });

  await tryStep('apple', async () => {
    const { data } = await admin.from('apple_tokens').select('refresh_token').eq('user_id', user.id).maybeSingle();
    if (data?.refresh_token) await revoke(data.refresh_token);
  });
  await tryStep('revenuecat', async () => {
    const key = env('REVENUECAT_SECRET_KEY');
    if (key)
      await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      });
  });
  await tryStep('posthog', async () => {
    const key = env('POSTHOG_PERSONAL_API_KEY'),
      project = env('POSTHOG_PROJECT_ID');
    if (!key || !project) return;
    const host = env('POSTHOG_HOST') || 'https://us.i.posthog.com';
    const api = host.replace('.i.posthog.com', '.posthog.com');
    const h = { authorization: `Bearer ${key}` };
    const r = await fetch(`${api}/api/projects/${project}/persons/?distinct_id=${encodeURIComponent(user.id)}`, { headers: h, signal: AbortSignal.timeout(10_000) });
    const id = ((await r.json()) as { results?: { id: string }[] }).results?.[0]?.id;
    if (id) await fetch(`${api}/api/projects/${project}/persons/${id}/?delete_events=true`, { method: 'DELETE', headers: h, signal: AbortSignal.timeout(10_000) });
  });

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.log(`delete-account: deleteUser failed ${error.status ?? ''}`);
    return json(500, { code: 'server' });
  }
  return json(200, { ok: true });
});
