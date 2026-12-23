/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepRemote, rowToItem, itemToRow } from '../src/data/merge.ts';
import type { Item } from '../supabase/functions/_shared/core.ts';

const item = (u: number, t = 'x'): Item => ({ id: 'a', t, d: '2026-12-26', h: null, rep: null, ex: [], doneOn: [], done: false, del: false, c: 0, u });

test('server row wins unless a newer local change is waiting to be pushed', () => {
  assert(keepRemote(undefined, item(1), false));
  assert(keepRemote(item(5), item(1), false), 'not dirty: server is the resolved winner');
  assert(!keepRemote(item(5), item(1), true), 'dirty and newer: keep mine');
  assert(!keepRemote(item(5), item(5), true));
  assert(keepRemote(item(5), item(6), true), 'another phone changed it later');
});

test('row conversion round-trips and rejects junk', () => {
  const x = { ...item(7, 'Dentista'), del: true };
  const row = itemToRow(x);
  assert.equal(row.deleted, true);
  const json = JSON.parse(JSON.stringify(row.data));
  assert(!('id' in json) && !('u' in json));
  const back = rowToItem({ id: 'a', data: json, u: 7, deleted: true, updated_at: '' });
  assert.deepEqual(back, x);
  assert.equal(rowToItem({ id: 'b', data: null, u: 1, deleted: false, updated_at: '' }), null);
  assert.equal(rowToItem({ id: 'b', data: { t: 1 }, u: 1, deleted: false, updated_at: '' }), null);
});
