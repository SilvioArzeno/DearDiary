/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planChange, sameSecret, userOf } from '../supabase/functions/_shared/billing.ts';

const U = '6f1c2a40-1111-4222-8333-444455556666';
const now = 1_800_000_000_000;

test('purchase and renewal grant pro until expiry', () => {
  const c = planChange({ type: 'INITIAL_PURCHASE', app_user_id: U, entitlement_ids: ['pro'], expiration_at_ms: now + 86400_000, event_timestamp_ms: now }, now);
  assert.deepEqual(c, { user: U, plan: 'pro', expires: new Date(now + 86400_000).toISOString(), at: now });
  assert.equal(planChange({ type: 'RENEWAL', app_user_id: U, expiration_at_ms: now + 1 }, now)?.plan, 'pro');
});

test('cancellation keeps access until the period ends; expiration removes it', () => {
  assert.equal(planChange({ type: 'CANCELLATION', app_user_id: U, expiration_at_ms: now + 1000 }, now)?.plan, 'pro');
  assert.equal(planChange({ type: 'CANCELLATION', app_user_id: U, expiration_at_ms: now - 1000 }, now)?.plan, 'free');
  assert.equal(planChange({ type: 'EXPIRATION', app_user_id: U }, now)?.plan, 'free');
});

test('ignored: other entitlements, unknown types, anonymous ids', () => {
  assert.equal(planChange({ type: 'RENEWAL', app_user_id: U, entitlement_ids: ['other'] }, now), null);
  assert.equal(planChange({ type: 'TEST', app_user_id: U }, now), null);
  assert.equal(planChange({ type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc' }, now), null);
  assert.equal(userOf({ app_user_id: '$RCAnonymousID:abc', aliases: ['x', U] }), U);
});

test('secret comparison', () => {
  assert(sameSecret('abc123', 'abc123'));
  assert(!sameSecret('abc123', 'abc124'));
  assert(!sameSecret('', ''));
  assert(!sameSecret('abc', 'abcd'));
});
