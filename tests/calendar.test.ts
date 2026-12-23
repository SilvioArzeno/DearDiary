/// <reference types="node" />
// Pure phone-calendar plan (src/calendar/plan.ts). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  diffEvents,
  parseMarker,
  planEvents,
  plusMinutes,
  reconcile,
  type Desired,
  type Found,
  type Row,
} from '../src/calendar/plan.ts';
import type { Item } from '../supabase/functions/_shared/core.ts';

const mk = (o: Partial<Item> & { id: string; t: string; d: string }): Item => ({
  h: null,
  rep: null,
  ex: [],
  doneOn: [],
  done: false,
  del: false,
  c: 0,
  rem: null,
  ...o,
});
const T = '2026-12-23';

// Applies a diff the way src/calendar/index.ts does, with fake event ids.
let n = 0;
function apply(rows: Row[], d: ReturnType<typeof diffEvents>): Row[] {
  const m = new Map(rows.map((r) => [`${r.item}|${r.day}`, r]));
  for (const c of d.create) m.set(c.key, { item: c.item, day: c.day, event: 'e' + n++, sig: c.sig });
  for (const u of d.update) m.set(u.want.key, { ...u.row, sig: u.want.sig });
  for (const r of d.remove) m.delete(`${r.item}|${r.day}`);
  return [...m.values()];
}

test('only timed, not deleted, not done occurrences; one event per date', () => {
  const E = planEvents(
    [
      mk({ id: 'a', t: 'Dentista', d: '2026-12-26', h: '15:00' }),
      mk({ id: 'b', t: 'Banco', d: '2026-12-26' }),
      mk({ id: 'c', t: 'Borrado', d: '2026-12-26', h: '10:00', del: true }),
      mk({ id: 'd', t: 'Hecho', d: '2026-12-26', h: '10:00', done: true }),
      mk({ id: 'e', t: 'Pasado', d: '2026-12-01', h: '10:00' }),
      mk({
        id: 's',
        t: 'Misa',
        d: '2026-12-20',
        h: '08:00',
        rep: { every: 'week', n: 1, days: [0] },
        ex: ['2026-12-27'],
        doneOn: ['2027-01-03'],
      }),
    ],
    T,
  );
  const a = E.find((e) => e.item === 'a')!;
  assert.equal(a.key, 'a|2026-12-26');
  assert.deepEqual(a.start, { date: '2026-12-26', time: '15:00' });
  assert.deepEqual(a.end, { date: '2026-12-26', time: '16:00' });
  assert.equal(a.title, 'Dentista');
  assert.deepEqual(parseMarker(a.notes), { item: 'a', day: '2026-12-26' });
  assert(!E.some((e) => ['b', 'c', 'd', 'e'].includes(e.item)));
  const misa = E.filter((e) => e.item === 's').map((e) => e.day);
  assert.deepEqual(misa.slice(0, 3), ['2027-01-10', '2027-01-17', '2027-01-24']);
});

test('90-day window from today, end may cross midnight and month or year end', () => {
  const E = planEvents([mk({ id: 'x', t: 'X', d: '2026-12-01', h: '23:30', rep: { every: 'day', n: 1 } })], T);
  assert.equal(E.length, 90);
  assert.equal(E[0].day, T);
  assert.equal(E[89].day, '2027-03-22');
  assert.deepEqual(E.find((e) => e.day === '2026-12-31')!.end, { date: '2027-01-01', time: '00:30' });
  assert.deepEqual(plusMinutes('2028-02-28', '23:30', 60), { date: '2028-02-29', time: '00:30' });
  assert.deepEqual(plusMinutes('2027-02-28', '23:30', 60), { date: '2027-03-01', time: '00:30' });
  assert.equal(planEvents([mk({ id: 'x', t: 'X', d: T, h: '09:00', rep: { every: 'day', n: 1 } })], T, 7).length, 7);
});

test('sig changes when the title, date or time changes', () => {
  const s = (o: Partial<Item>) => planEvents([mk({ id: 'a', t: 'A', d: '2026-12-26', h: '15:00', ...o })], T)[0].sig;
  const base = s({});
  assert.equal(s({}), base);
  assert.notEqual(s({ t: 'B' }), base);
  assert.notEqual(s({ h: '15:30' }), base);
  assert.equal(s({ rem: 5 }), base, 'reminder settings do not touch the event');
});

test('diffEvents: create, then idempotent, update, remove', () => {
  let items = [mk({ id: 'a', t: 'A', d: '2026-12-26', h: '15:00' }), mk({ id: 'b', t: 'B', d: '2026-12-27', h: '09:00' })];
  let want = planEvents(items, T);
  let d = diffEvents(want, [], T);
  assert.equal(d.create.length, 2);
  assert.equal(d.update.length + d.remove.length, 0);
  let rows = apply([], d);

  d = diffEvents(planEvents(items, T), rows, T);
  assert.deepEqual(d, { create: [], update: [], remove: [] }, 'nothing to do the second time');

  items = [{ ...items[0], t: 'A nuevo' }, items[1]];
  d = diffEvents(planEvents(items, T), rows, T);
  assert.equal(d.update.length, 1);
  assert.equal(d.update[0].want.title, 'A nuevo');
  assert.equal(d.update[0].row.event, rows.find((r) => r.item === 'a')!.event, 'same event is rewritten');
  rows = apply(rows, d);

  // Moving to another date is a remove plus a create (the key is item+date).
  items = [{ ...items[0], d: '2026-12-28' }, { ...items[1], del: true }];
  d = diffEvents(planEvents(items, T), rows, T);
  assert.deepEqual(d.create.map((c) => c.key), ['a|2026-12-28']);
  assert.deepEqual(d.remove.map((r) => r.item + '|' + r.day).sort(), ['a|2026-12-26', 'b|2026-12-27']);
  rows = apply(rows, d);
  assert.deepEqual(diffEvents(planEvents(items, T), rows, T), { create: [], update: [], remove: [] });

  // Done occurrence: its event goes away; pending again: it comes back.
  items = [{ ...items[0], done: true }];
  d = diffEvents(planEvents(items, T), rows, T);
  assert.equal(d.remove.length, 1);
  rows = apply(rows, d);
  d = diffEvents(planEvents([{ ...items[0], done: false }], T), rows, T);
  assert.equal(d.create.length, 1);
});

test('diffEvents leaves past events alone', () => {
  const rows: Row[] = [{ item: 'old', day: '2026-12-20', event: 'e1', sig: 'x' }];
  assert.deepEqual(diffEvents([], rows, T).remove, []);
  assert.equal(diffEvents([], rows).remove.length, 1, 'without keepFrom everything not wanted goes');
});

test('parseMarker', () => {
  assert.deepEqual(parseMarker('Creado por Mi Agenda.\nmiagenda:abc123|2027-01-05'), { item: 'abc123', day: '2027-01-05' });
  assert.equal(parseMarker('Cumpleaños de Ana'), null);
  assert.equal(parseMarker(null), null);
});

test('reconcile: reinstall adopts events by marker, removes duplicates and unwanted ones', () => {
  const want = planEvents(
    [mk({ id: 'a', t: 'A', d: '2026-12-26', h: '15:00' }), mk({ id: 'b', t: 'B', d: '2026-12-27', h: '09:00' })],
    T,
  );
  const ev = (id: string, d: Desired | { item: string; day: string }, created: number, title = 'A', start = ''): Found => ({
    id,
    notes: `miagenda:${d.item}|${d.day}`,
    created,
    title,
    start,
  });
  const found: Found[] = [
    ev('e1', want[0], 100, 'A', '2026-12-26 15:00'),
    ev('e2', want[0], 50, 'A', '2026-12-26 15:00'), // older copy written by the other phone
    ev('e3', want[1], 70, 'B viejo', '2026-12-27 09:00'),
    ev('e4', { item: 'gone', day: '2026-12-29' }, 10),
    { id: 'mine', notes: 'Algo que ella escribió', created: 1, title: 'Suyo', start: '2026-12-26 10:00' },
  ];
  const r = reconcile(want, [], found, { from: T, to: '2027-03-22' });
  assert.deepEqual(r.deleteEvents.sort(), ['e1', 'e4']);
  const by = Object.fromEntries(r.rows.map((x) => [x.item, x]));
  assert.equal(by.a.event, 'e2');
  assert.equal(by.a.sig, want[0].sig, 'already right: no rewrite');
  assert.equal(by.b.event, 'e3');
  assert.equal(by.b.sig, '', 'title differs: forces a rewrite');
  // After reconciling, the diff only rewrites b and creates nothing.
  const d = diffEvents(want, r.rows, T);
  assert.equal(d.create.length, 0);
  assert.deepEqual(d.update.map((u) => u.want.item), ['b']);
});

test('reconcile: events she deleted are written again; rows outside the window stay', () => {
  const want = planEvents([mk({ id: 'a', t: 'A', d: '2026-12-26', h: '15:00' })], T);
  const rows: Row[] = [
    { item: 'a', day: '2026-12-26', event: 'deleted-by-her', sig: want[0].sig },
    { item: 'p', day: '2026-12-01', event: 'past', sig: 's' },
  ];
  const r = reconcile(want, rows, [], { from: T, to: '2027-03-22' });
  assert.deepEqual(r.rows, [rows[1]]);
  assert.deepEqual(diffEvents(want, r.rows, T).create.map((c) => c.key), ['a|2026-12-26']);
  // Idempotent: reconciling the result again changes nothing.
  const again = reconcile(want, r.rows, [], { from: T, to: '2027-03-22' });
  assert.deepEqual(again, { rows: r.rows, deleteEvents: [] });
});

test('reconcile with the current map keeps the mapped event on equal creation dates', () => {
  const want = planEvents([mk({ id: 'a', t: 'A', d: '2026-12-26', h: '15:00' })], T);
  const rows: Row[] = [{ item: 'a', day: '2026-12-26', event: 'z', sig: want[0].sig }];
  const f = (id: string): Found => ({ id, notes: want[0].notes, created: 5, title: 'A', start: '2026-12-26 15:00' });
  const r = reconcile(want, rows, [f('a1'), f('z')], { from: T, to: '2027-03-22' });
  assert.deepEqual(r.deleteEvents, ['a1']);
  assert.equal(r.rows[0].event, 'z');
});
