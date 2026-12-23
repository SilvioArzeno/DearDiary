/// <reference types="node" />
// Pure notification plan (src/notify/plan.ts). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planNotifications, minus, MAX_PLANNED, type Planned } from '../src/notify/plan.ts';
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
const S = { remindBefore: 30, morningSummary: '08:00', hideOnLockScreen: false };
const NOW = { today: '2026-12-23', time: '10:00' };
const when = (p: Planned) => `${p.date} ${p.time} ${p.kind}`;

test('timed item: a "before" at time minus the default and an "at" at the time', () => {
  const P = planNotifications([mk({ id: 'a', t: 'Dentista', d: '2026-12-23', h: '15:00' })], NOW, S);
  assert.deepEqual(P.map(when), ['2026-12-23 14:30 before', '2026-12-23 15:00 at']);
  assert.equal(P[0].key, 'a|2026-12-23|before');
  assert.equal(P[1].key, 'a|2026-12-23|at');
  assert.deepEqual(P[0].data, { itemId: 'a', day: '2026-12-23', kind: 'before' });
  assert.equal(P[0].title, 'Dentista');
  assert.equal(P[0].body, 'Hoy a las 3:00 p. m.');
  assert.equal(P[1].body, 'Ahora, a las 3:00 p. m.');
});

test('rem variants: 0 only at the time, -1 nothing, positive overrides the default', () => {
  const base = { t: 'X', d: '2026-12-24', h: '09:00' };
  assert.deepEqual(planNotifications([mk({ id: 'a', ...base, rem: 0 })], NOW, S).map(when), ['2026-12-24 09:00 at']);
  assert.deepEqual(planNotifications([mk({ id: 'a', ...base, rem: -1 })], NOW, S), []);
  assert.deepEqual(planNotifications([mk({ id: 'a', ...base, rem: 60 })], NOW, S).map(when), [
    '2026-12-24 08:00 before',
    '2026-12-24 09:00 at',
  ]);
  const day = planNotifications([mk({ id: 'a', ...base, rem: 1440 })], NOW, S);
  assert.deepEqual(day.map(when), ['2026-12-24 09:00 at'], 'the day-before reminder at 9:00 already passed at 10:00');
  const day2 = planNotifications([mk({ id: 'a', ...base, h: '18:00', rem: 1440 })], NOW, S);
  assert.deepEqual(day2.map(when), ['2026-12-23 18:00 before', '2026-12-24 18:00 at']);
  assert.equal(day2[0].body, 'Mañana a las 6:00 p. m.');
  const week = planNotifications([mk({ id: 'a', t: 'X', d: '2027-01-05', h: '18:00', rem: 3 * 1440 })], NOW, S);
  assert.equal(week[0].body, 'El martes 5 de enero a las 6:00 p. m.');
  // A different default from settings.
  assert.equal(planNotifications([mk({ id: 'a', ...base })], NOW, { ...S, remindBefore: 15 })[0].time, '08:45');
});

test('a "before" that is already past is skipped; the "at" stays until its minute', () => {
  const x = mk({ id: 'a', t: 'X', d: '2026-12-23', h: '15:00' });
  assert.deepEqual(planNotifications([x], { today: '2026-12-23', time: '14:45' }, S).map(when), ['2026-12-23 15:00 at']);
  assert.deepEqual(planNotifications([x], { today: '2026-12-23', time: '15:00' }, S), []);
  assert.deepEqual(planNotifications([x], { today: '2026-12-24', time: '08:00' }, S), [], 'past days are never planned');
});

test('series respect skipped dates (ex) and done dates (doneOn)', () => {
  const x = mk({
    id: 's',
    t: 'Pastilla',
    d: '2026-12-20',
    h: '09:00',
    rem: 0,
    rep: { every: 'day', n: 1 },
    ex: ['2026-12-24'],
    doneOn: ['2026-12-25'],
  });
  const P = planNotifications([x], { today: '2026-12-23', time: '08:00' }, S);
  assert.deepEqual(
    P.slice(0, 3).map((p) => p.data.day),
    ['2026-12-23', '2026-12-26', '2026-12-27'],
  );
  assert(P.every((p) => p.key === `s|${p.data.day}|at`));
});

test('done, deleted and until-ended items produce nothing', () => {
  const P = planNotifications(
    [
      mk({ id: 'a', t: 'A', d: '2026-12-24', h: '09:00', done: true }),
      mk({ id: 'b', t: 'B', d: '2026-12-24', h: '09:00', del: true }),
      mk({ id: 'c', t: 'C', d: '2026-12-01', h: '09:00', rep: { every: 'day', n: 1, until: '2026-12-22' } }),
    ],
    NOW,
    S,
  );
  assert.deepEqual(P, []);
});

test('capped at 60, earliest first, sorted', () => {
  const x = mk({ id: 'd', t: 'Diario', d: '2026-12-01', h: '20:00', rep: { every: 'day', n: 1 } });
  const P = planNotifications([x], NOW, S);
  assert.equal(P.length, MAX_PLANNED);
  assert.equal(P[0].date + ' ' + P[0].time, '2026-12-23 19:30');
  assert.equal(P[59].date, '2027-01-21', '30 days × 2 notifications');
  const sorted = [...P].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  assert.deepEqual(P, sorted);
  // An earlier one-off in the middle pushes the last daily one out.
  const Q = planNotifications([x, mk({ id: 'o', t: 'Una vez', d: '2027-01-10', h: '07:00', rem: 0 })], NOW, S);
  assert.equal(Q.length, 60);
  assert(Q.some((p) => p.data.itemId === 'o'));
  assert.equal(Q[59].key, 'd|2027-01-21|before');
  // A smaller limit (room for snoozes).
  assert.equal(planNotifications([x], NOW, S, 56).length, 56);
});

test('looks far ahead when the agenda is sparse', () => {
  const P = planNotifications(
    [
      mk({ id: 'y', t: 'Cumpleaños', d: '2027-11-30', h: '10:00', rem: 0 }),
      mk({ id: 'm', t: 'Pago', d: '2026-12-31', h: '11:00', rem: 0, rep: { every: 'month', n: 1, last: true } }),
    ],
    NOW,
    S,
  );
  assert(P.some((p) => p.data.itemId === 'y' && p.date === '2027-11-30'));
  assert.deepEqual(
    P.filter((p) => p.data.itemId === 'm').slice(0, 4).map((p) => p.date),
    ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'],
  );
});

test('hideOnLockScreen: generic title and body, never the item text', () => {
  const H = { ...S, hideOnLockScreen: true };
  const P = planNotifications(
    [
      mk({ id: 'a', t: 'Cita secreta', d: '2026-12-23', h: '15:00' }),
      mk({ id: 'b', t: 'Banco', d: '2026-12-24' }),
      mk({ id: 'c', t: 'Médico', d: '2026-12-25', h: '00:10' }),
    ],
    NOW,
    H,
  );
  for (const p of P) assert(!/secreta|Banco|Médico/.test(p.title + p.body), p.key);
  const by = Object.fromEntries(P.map((p) => [p.key, p]));
  assert.equal(by['a|2026-12-23|at'].body, 'Tienes algo a las 3:00 p. m.');
  assert.equal(by['a|2026-12-23|before'].title, 'Recordatorio');
  assert.equal(by['c|2026-12-25|before'].body, 'Tienes algo mañana a las 12:10 a. m.');
  assert.equal(by['summary|2026-12-24'].body, 'Tienes 1 pendiente para hoy.');
});

test('morning summary only on days with pending untimed items', () => {
  const P = planNotifications(
    [
      mk({ id: 'a', t: 'Banco', d: '2026-12-24', c: 1 }),
      mk({ id: 'b', t: 'Pan', d: '2026-12-24', c: 2 }),
      mk({ id: 'c', t: 'Hecho ya', d: '2026-12-25', done: true }),
      mk({ id: 'd', t: 'Hoy', d: '2026-12-23' }), // 08:00 already passed today
      mk({ id: 'e', t: 'Misa', d: '2026-12-27', h: '09:00', rem: -1 }),
      mk({ id: 'f', t: 'Riego', d: '2026-12-26', rep: { every: 'week', n: 1, days: [6] }, doneOn: ['2027-01-02'] }),
    ],
    NOW,
    S,
  );
  const sums = P.filter((p) => p.kind === 'summary');
  assert.deepEqual(sums.slice(0, 3).map((p) => p.data.day), ['2026-12-24', '2026-12-26', '2027-01-09']);
  assert.equal(sums[0].time, '08:00');
  assert.equal(sums[0].key, 'summary|2026-12-24');
  assert.equal(sums[0].title, 'Para hoy');
  assert.equal(sums[0].body, 'Tienes 2 pendientes: Banco y Pan.');
  assert.equal(sums[0].data.itemId, '');
  assert(!P.some((p) => p.data.itemId === 'e'));
});

test('summary lists at most five names', () => {
  const L = 'A B C D E F G'.split(' ').map((t, i) => mk({ id: t, t, d: '2026-12-24', c: i }));
  const [p] = planNotifications(L, NOW, { ...S, morningSummary: '07:30' });
  assert.equal(p.time, '07:30');
  assert.equal(p.body, 'Tienes 7 pendientes: A, B, C, D, E y 2 más.');
});

test('month end, year end and Feb 29', () => {
  assert.deepEqual(minus('2027-03-01', '00:15', 30), { date: '2027-02-28', time: '23:45' });
  assert.deepEqual(minus('2028-03-01', '00:15', 30), { date: '2028-02-29', time: '23:45' });
  assert.deepEqual(minus('2027-01-01', '00:10', 30), { date: '2026-12-31', time: '23:40' });
  assert.deepEqual(minus('2027-01-02', '08:00', 3 * 1440), { date: '2026-12-30', time: '08:00' });
  const P = planNotifications([mk({ id: 'n', t: 'Año nuevo', d: '2027-01-01', h: '00:10' })], NOW, S);
  assert.deepEqual(P.map(when), ['2026-12-31 23:40 before', '2027-01-01 00:10 at']);
  // Yearly on Feb 29: only in leap years (core falls back to Feb 28 in other years).
  const f = mk({ id: 'f', t: 'Bisiesto', d: '2028-02-29', h: '10:00', rem: 0, rep: { every: 'year', n: 1 } });
  const Q = planNotifications([f], { today: '2028-02-27', time: '12:00' }, S);
  assert.deepEqual(Q.slice(0, 2).map((p) => p.date), ['2028-02-29', '2029-02-28']);
});

test('wall-clock times are kept across a DST change (no UTC conversion)', () => {
  // US DST starts 2027-03-14; a 09:00 daily item is 09:00 on both sides.
  const x = mk({ id: 'w', t: 'X', d: '2027-03-12', h: '09:00', rem: 0, rep: { every: 'day', n: 1 } });
  const P = planNotifications([x], { today: '2027-03-12', time: '08:00' }, S);
  assert.deepEqual(P.slice(0, 4).map((p) => p.date + ' ' + p.time), [
    '2027-03-12 09:00',
    '2027-03-13 09:00',
    '2027-03-14 09:00',
    '2027-03-15 09:00',
  ]);
});

test('morning summary can be turned off', () => {
  const items = [{ id: 'u', t: 'Pan', d: '2026-12-24', h: null, rep: null, ex: [], doneOn: [], done: false, del: false, c: 0 }];
  const on = planNotifications(items, { today: '2026-12-23', time: '10:00' }, { remindBefore: 30, morningSummary: '08:00', hideOnLockScreen: false });
  const off = planNotifications(items, { today: '2026-12-23', time: '10:00' }, { remindBefore: 30, morningSummary: '', hideOnLockScreen: false });
  assert.equal(on.length, 1);
  assert.equal(off.length, 0);
});
