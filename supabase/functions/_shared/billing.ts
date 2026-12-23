// RevenueCat webhook event -> plan change. Pure, tested in tests/billing.test.ts.
export const ENTITLEMENT = 'pro';

export type RcEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  entitlement_ids?: string[] | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number;
};
export type PlanChange = { user: string; plan: 'free' | 'pro'; expires: string | null; at: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Events that grant or keep access until expiration_at_ms.
const GRANT = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_EXTENDED', 'TEMPORARY_ENTITLEMENT_GRANT', 'CANCELLATION', 'BILLING_ISSUE']);
// CANCELLATION and BILLING_ISSUE keep access until the period ends; EXPIRATION removes it.
const REVOKE = new Set(['EXPIRATION']);

// The app logs in to RevenueCat with the Supabase user id, so one of these is it.
export function userOf(e: RcEvent): string | null {
  for (const id of [e.app_user_id, e.original_app_user_id, ...(e.aliases || [])]) if (id && UUID.test(id)) return id;
  return null;
}

export function planChange(e: RcEvent, now = Date.now()): PlanChange | null {
  const user = userOf(e);
  if (!user || !e.type) return null;
  if (e.entitlement_ids && !e.entitlement_ids.includes(ENTITLEMENT)) return null;
  const at = e.event_timestamp_ms || now;
  if (REVOKE.has(e.type)) return { user, plan: 'free', expires: null, at };
  if (!GRANT.has(e.type)) return null;
  const exp = e.expiration_at_ms ?? null;
  if (exp !== null && exp <= now) return { user, plan: 'free', expires: null, at };
  return { user, plan: 'pro', expires: exp === null ? null : new Date(exp).toISOString(), at };
}

// Constant-time comparison for the webhook's shared secret.
export function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
