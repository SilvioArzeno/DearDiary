/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, clean } from '../src/analytics/events.ts';

test('unknown events are dropped', () => {
  assert.equal(clean('item_title_typed', { t: 'Dentista' }), null);
});

test('unknown properties are dropped', () => {
  assert.deepEqual(clean('item_added', { source: 'voice', has_time: true, t: 'Dentista', title: 'x', text: 'y' }), {
    source: 'voice',
    has_time: true,
  });
});

test('values of the wrong kind or outside the category list are dropped', () => {
  assert.deepEqual(clean('voice_failed', { reason: 'Dentista a las 3' }), {});
  assert.deepEqual(clean('voice_sent', { seconds: '12', words: NaN, restarts: 2 }), { restarts: 2 });
  assert.deepEqual(clean('ai_consent', { accepted: 'yes' }), {});
});

test('no property in the allowlist can hold free text', () => {
  for (const [name, spec] of Object.entries(EVENTS))
    for (const [prop, kind] of Object.entries(spec as Record<string, unknown>))
      assert(kind === 'number' || kind === 'boolean' || Array.isArray(kind), `${name}.${prop} must be a number, boolean or fixed list`);
});
