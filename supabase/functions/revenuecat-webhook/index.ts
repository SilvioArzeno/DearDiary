// POST /functions/v1/revenuecat-webhook — RevenueCat sends subscription events here.
// Set the same value as REVENUECAT_WEBHOOK_AUTH in RevenueCat's "Authorization header" field.
// Deploy with --no-verify-jwt (RevenueCat has no Supabase token).
import { planChange, sameSecret, type RcEvent } from '../_shared/billing.ts';
import { admin, env, json } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { code: 'method' });
  const secret = env('REVENUECAT_WEBHOOK_AUTH');
  if (!secret) return json(503, { code: 'not_configured' });
  if (!sameSecret((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), secret)) return json(401, { code: 'unauthorized' });

  let e: RcEvent;
  try {
    e = ((await req.json()) as { event?: RcEvent }).event || {};
  } catch {
    return json(400, { code: 'bad_input' });
  }
  if (!e.id) return json(400, { code: 'bad_input' });
  // Deliveries can repeat: handle each event id once.
  const { error: dup } = await admin.from('webhook_events').insert({ id: e.id });
  if (dup) return json(200, { ok: true, duplicate: true });

  const c = planChange(e);
  if (c) {
    const { error } = await admin.rpc('apply_plan', { p_user: c.user, p_plan: c.plan, p_expires: c.expires, p_event_at: c.at });
    if (error) {
      await admin.from('webhook_events').delete().eq('id', e.id); // let RevenueCat retry
      console.log(`revenuecat-webhook: apply_plan failed ${error.code}`);
      return json(500, { code: 'server' });
    }
  }
  return json(200, { ok: true });
});
