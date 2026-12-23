// RevenueCat: subscriptions with the "pro" entitlement. Behind the paywall_enabled flag.
// Without a RevenueCat public key for this platform, billing is off and nothing is locked.
// The server decides limits from profiles.plan, which only the RevenueCat webhook sets.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import Purchases, { PURCHASES_ERROR_CODE, type PurchasesPackage } from 'react-native-purchases';

export const ENTITLEMENT = 'pro';
const KEY = Platform.select({ ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY });
export const billingConfigured = !!KEY;

let pro = false;
let configured = false;
const listeners = new Set<() => void>();
const setPro = (v: boolean) => {
  if (v === pro) return;
  pro = v;
  listeners.forEach((f) => f());
};
export function usePro() {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => pro,
  );
}

// Called with the Supabase user id on sign-in (the webhook maps events back to it), null on sign-out.
export async function billingUser(userId: string | null) {
  if (!KEY) return;
  try {
    if (!configured && userId) {
      Purchases.configure({ apiKey: KEY, appUserID: userId });
      configured = true;
      Purchases.addCustomerInfoUpdateListener((c) => setPro(!!c.entitlements.active[ENTITLEMENT]));
    } else if (configured && userId) await Purchases.logIn(userId);
    else if (configured && !userId) {
      await Purchases.logOut().catch(() => {});
      setPro(false);
      return;
    }
    if (configured) setPro(!!(await Purchases.getCustomerInfo()).entitlements.active[ENTITLEMENT]);
  } catch {
    // Billing problems never block the agenda.
  }
}

export type Plan = { pkg: PurchasesPackage; period: 'monthly' | 'yearly'; price: string };

export async function plans(): Promise<Plan[]> {
  if (!configured) return [];
  const o = await Purchases.getOfferings();
  const out: Plan[] = [];
  for (const pkg of o.current?.availablePackages || []) {
    if (pkg.packageType === 'MONTHLY') out.push({ pkg, period: 'monthly', price: pkg.product.priceString });
    if (pkg.packageType === 'ANNUAL') out.push({ pkg, period: 'yearly', price: pkg.product.priceString });
  }
  return out;
}

export async function buy(p: Plan): Promise<'ok' | 'cancelled' | 'failed'> {
  try {
    const r = await Purchases.purchasePackage(p.pkg);
    const ok = !!r.customerInfo.entitlements.active[ENTITLEMENT];
    setPro(ok);
    return ok ? 'ok' : 'failed';
  } catch (e) {
    const err = e as { code?: string; userCancelled?: boolean };
    return err.userCancelled || err.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR ? 'cancelled' : 'failed';
  }
}

export async function restore(): Promise<boolean> {
  if (!configured) return false;
  const c = await Purchases.restorePurchases();
  const ok = !!c.entitlements.active[ENTITLEMENT];
  setPro(ok);
  return ok;
}

export async function manage() {
  if (configured) await Purchases.showManageSubscriptions().catch(() => {});
}
