/// <reference types="node" />
// Port of reference/core.test.js plus new cases. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../supabase/functions/_shared/core.ts';
import type { Item, Items } from '../supabase/functions/_shared/core.ts';

const T = '2026-12-22';
const fresh = () => {
  const I: Items = {};
  const run = (...ops: unknown[]) => {
    const r = C.applyOps(I, ops, T);
    r.after.forEach((x) => (I[x.id] = x));
    return r;
  };
  return { I, run };
};
const on = (x: Item, n = 400, from = T) => {
  const o: string[] = [];
  let d = C.fromKey(from);
  for (let i = 0; i < n; i++, d = C.plus(d, 1)) if (C.hits(x, C.key(d))) o.push(C.key(d));
  return o;
};

test('prototype suite (Appendix B)', () => {
  const { I, run } = fresh();
  let r = run(
    { op: 'add', t: 'Dentista', d: '2026-12-26', h: '15:00' },
    { op: 'add', t: 'Banco', d: '2026-12-27', h: null },
    { op: 'add', t: 'Año nuevo', d: '2027-01-01' },
  );
  assert.equal(r.log.length, 3);
  const den = r.log[0].x.id;
  run({ op: 'update', id: den, scope: 'all', set: { rep: { every: 'month' } } });
  assert.deepEqual(on(I[den]).slice(0, 3), ['2026-12-26', '2027-01-26', '2027-02-26']);
  run({ op: 'delete', id: den, scope: 'one', on: '2027-01-26' });
  assert(!on(I[den]).includes('2027-01-26'));
  r = run({ op: 'update', id: den, scope: 'one', on: '2027-02-26', set: { h: '10:00', d: '2027-02-27' } });
  assert.equal(r.log[0].x.d, '2027-02-27');
  assert(!on(I[den]).includes('2027-02-26'));
  run({ op: 'delete', id: den, scope: 'following', on: '2027-04-26' });
  assert.deepEqual(on(I[den]), ['2026-12-26', '2027-03-26']);
  const add = (d: string, rep: unknown) => run({ op: 'add', t: 'x', d, rep }).log[0].x;
  assert.deepEqual(on(add('2026-12-31', { every: 'month' })).slice(0, 3), ['2026-12-31', '2027-01-31', '2027-02-28']);
  assert.deepEqual(on(add('2026-12-28', { every: 'week', n: 2, days: [1] })).slice(0, 3), [
    '2026-12-28',
    '2027-01-11',
    '2027-01-25',
  ]);
  assert.deepEqual(on(add('2026-12-25', { every: 'month', nth: -1, wd: 5 })).slice(0, 2), ['2026-12-25', '2027-01-29']);
  assert.deepEqual(on(add('2027-01-12', { every: 'month', nth: 2, wd: 2 })).slice(0, 2), ['2027-01-12', '2027-02-09']);
  const s = add('2026-12-28', { every: 'week', days: [1] });
  r = run({ op: 'delete', id: s.id });
  assert.equal(r.bad, 1, 'deleting a series without scope is rejected');
  r = run({ op: 'done', id: s.id, on: '2027-01-04' });
  assert.deepEqual(I[s.id].doneOn, ['2027-01-04']);
  assert.equal(run({ op: 'add', t: 'mal', d: '2026-02-30' }, { op: 'delete', id: 'noexiste', scope: 'all' }).bad, 2);
  r = run({ op: 'add', t: 'Pago apartamento Punta Cana', d: '2026-12-24', h: '10:00' });
  const pc = r.log[0].x.id;
  r = run({ op: 'add', t: 'pago apartamento punta cana', d: '2026-12-24', h: '10:00' });
  assert.equal(r.log[0].k, 'Ya estaba');
  assert.equal(r.after.length, 0);
  run({ op: 'update', id: pc, scope: 'all', set: { d: '2026-12-28' } });
  assert.equal(I[pc].d, '2026-12-28');
  assert.equal(I[pc].h, '10:00');
  run({ op: 'done', id: pc, on: '2026-12-28' });
  assert.equal(I[pc].done, true);
  r = run({ op: 'add', t: 'Atrasado', d: '2026-11-02' });
  const ctx = C.buildContext(C.selectRelevant(I, 'x', T), [], 'x', T, '20:33');
  assert(ctx.split('MÁS ADELANTE')[0].includes('2026-11-02: [' + r.log[0].x.id));
  const p = C.buildContext(Object.values(I), [{ u: 'a', a: 'b', ids: [den] }], 'hola', T, '20:33');
  assert(p.includes('2026-12-26 sábado: [' + den + '] 15:00'));
  assert(p.includes('2026-12-22 martes (HOY)'));
  assert(p.includes('AHORA: martes 22 de diciembre de 2026 (2026-12-22), 20:33'));
  assert.equal(C.readJSON('```json\n{"reply":"ok","ops":[]}\n```').reply, 'ok');
  assert.throws(() => C.readJSON('nada'));
});

test('input items are never mutated', () => {
  const { I, run } = fresh();
  const id = run({ op: 'add', t: 'A', d: '2026-12-24' }).log[0].x.id;
  const snap = JSON.stringify(I);
  C.applyOps(I, [{ op: 'done', id }, { op: 'update', id, scope: 'all', set: { t: 'B' } }], T);
  assert.equal(JSON.stringify(I), snap);
});

test('undo snapshot: before holds a deleted marker for new items and the old value for changed ones', () => {
  const { I, run } = fresh();
  const r1 = run({ op: 'add', t: 'A', d: '2026-12-24' });
  assert.equal(r1.before[0].del, true);
  const id = r1.log[0].x.id;
  const r2 = run({ op: 'update', id, scope: 'all', set: { h: '09:00' } });
  assert.equal(r2.before[0].h, null);
  assert.equal(I[id].h, '09:00');
});

test('dates: month ends, Feb 29, year end', () => {
  const { I, run } = fresh();
  const m = run({ op: 'add', t: 'Fin', d: '2027-01-31', rep: { every: 'month' } }).log[0].x;
  assert.deepEqual(on(m, 500).slice(0, 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(on(m, 1500).filter((k) => k.startsWith('2028-02')), ['2028-02-29']);
  const y = run({ op: 'add', t: 'Cumple', d: '2028-02-29', rep: { every: 'year' } }).log[0].x;
  assert.deepEqual(on(y, 2000, '2028-01-01').slice(0, 3), ['2028-02-29', '2029-02-28', '2030-02-28']);
  const last = run({ op: 'add', t: 'Último', d: '2027-02-01', rep: { every: 'month', last: true } }).log[0].x;
  assert.equal(I[last.id].d, '2027-02-28', 'a last-day series starts on its first hit');
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(C.okD('2027-02-29'), false);
  assert.equal(C.okD('2028-02-29'), true);
  assert.equal(C.okH('24:00'), false);
  assert.equal(C.hora('15:05'), '3:05 p. m.');
  assert.equal(C.hora('00:30'), '12:30 a. m.');
  assert.equal(C.hora('12:00'), '12:00 p. m.');
});

test('daily series across a DST change keeps every day', () => {
  // gap() uses UTC so a 23- or 25-hour day never shifts the count, whatever the runtime zone.
  const { run } = fresh();
  const x = run({ op: 'add', t: 'Pastilla', d: '2027-03-10', rep: { every: 'day', n: 2 } }).log[0].x;
  assert.deepEqual(on(x, 10, '2027-03-10'), ['2027-03-10', '2027-03-12', '2027-03-14', '2027-03-16', '2027-03-18']);
});

test('series: done on one date, delete one, move one', () => {
  const { I, run } = fresh();
  const x = run({ op: 'add', t: 'Misa', d: '2026-12-27', h: '08:00', rep: { every: 'week', days: [0] } }).log[0].x;
  run({ op: 'done', id: x.id, on: '2027-01-03' });
  assert.equal(C.isDone(I[x.id], '2027-01-03'), true);
  assert.equal(C.isDone(I[x.id], '2027-01-10'), false);
  run({ op: 'done', id: x.id, on: '2027-01-03', done: false });
  assert.deepEqual(I[x.id].doneOn, []);
  const bad = run({ op: 'delete', id: x.id, scope: 'one', on: '2027-01-04' });
  assert.equal(bad.bad, 1, 'scope one on a date the series does not hit is rejected');
  const r = run({ op: 'update', id: x.id, scope: 'one', on: '2027-01-10', set: { h: '10:00' } });
  assert.equal(r.log[0].x.h, '10:00');
  assert.equal(r.log[0].x.rep, null);
  assert(I[x.id].ex.includes('2027-01-10'));
  run({ op: 'update', id: x.id, scope: 'all', set: { d: '2026-12-29' } });
  assert.deepEqual(I[x.id].rep?.days, [2], 'moving a one-day weekly series moves its weekday');
});

test('"ponlo todos los meses" keeps time and title; removing rep resets done', () => {
  const { I, run } = fresh();
  const id = run({ op: 'add', t: 'Pago luz', d: '2026-12-28', h: '09:00' }).log[0].x.id;
  run({ op: 'update', id, scope: 'all', set: { rep: { every: 'month' } } });
  assert.equal(I[id].h, '09:00');
  assert.equal(C.repText(I[id]), 'cada mes, el día 28');
  run({ op: 'update', id, scope: 'all', set: { rep: null } });
  assert.equal(I[id].rep, null);
});

test('reminder field', () => {
  const { I, run } = fresh();
  const id = run({ op: 'add', t: 'Transferencia Pepito', d: T, h: '15:00', rem: 60 }).log[0].x.id;
  assert.equal(I[id].rem, 60);
  run({ op: 'update', id, scope: 'all', set: { rem: C.NO_REMINDER } });
  assert.equal(I[id].rem, -1);
  assert.equal(run({ op: 'update', id, scope: 'all', set: { rem: -5 } }).bad, 1);
  assert.equal(run({ op: 'add', t: 'x', d: T, rem: 'mucho' }).bad, 1);
  const r = run({ op: 'update', id, scope: 'all', set: { h: '16:00' } });
  assert.equal(I[id].rem, -1, 'an update that does not mention rem keeps it');
  assert.deepEqual(r.log[0].fields, ['h']);
});

test('rejects garbage ops', () => {
  const { run } = fresh();
  const r = run(null, 5, 'x', { op: 'explode' }, { op: 'add' }, { op: 'add', t: ' ', d: T }, { op: 'add', t: 'a', d: T, h: '3pm' });
  assert.equal(r.bad, 4, 'non-objects are skipped silently, like the prototype');
  assert.equal(r.after.length, 0);
  assert.equal(C.applyOps({}, 'not an array', T).bad, 0);
  assert.equal(C.applyOps({}, Array(500).fill({ op: 'add', t: 'a', d: T }), T).log.length, 150, 'caps at 150 ops');
});

test('cleanRep normalises', () => {
  assert.equal(C.cleanRep({ every: 'hour' }, T), null);
  assert.deepEqual(C.cleanRep({ every: 'week', days: [3, 3, 9, 1.5, 1] }, T), { every: 'week', n: 1, days: [1, 3] });
  assert.deepEqual(C.cleanRep({ every: 'week' }, T), { every: 'week', n: 1, days: [2] });
  assert.deepEqual(C.cleanRep({ every: 'day', n: 1000 }, T), { every: 'day', n: 99 });
  assert.deepEqual(C.cleanRep({ every: 'month', nth: 7, wd: 1 }, T), { every: 'month', n: 1 });
});

test('repText', () => {
  const mk = (d: string, rep: C.Rep): Item => ({ id: 'a', t: 'x', d, h: null, rep, ex: [], doneOn: [], done: false, del: false, c: 0 });
  assert.equal(C.repText(mk(T, { every: 'week', n: 1, days: [1, 3, 6] })), 'los lunes, miércoles y sábados');
  assert.equal(C.repText(mk(T, { every: 'week', n: 2, days: [5] })), 'los viernes, cada 2 semanas');
  assert.equal(C.repText(mk(T, { every: 'month', n: 1, nth: -1, wd: 5 })), 'cada mes, el último viernes');
  assert.equal(C.repText(mk(T, { every: 'day', n: 1, until: '2027-01-05' })), 'todos los días hasta el martes 5 de enero');
});

test('selectRelevant: window, overdue, series, matching later items, cap', () => {
  const { I, run } = fresh();
  run(
    { op: 'add', t: 'Cerca', d: '2027-01-10' },
    { op: 'add', t: 'Viaje Punta Cana', d: '2027-06-01' },
    { op: 'add', t: 'Lejos', d: '2027-07-01' },
    { op: 'add', t: 'Viejo hecho', d: '2026-10-01' },
    { op: 'add', t: 'Serie', d: '2026-01-01', rep: { every: 'year' } },
  );
  const old = Object.values(I).find((x) => x.t === 'Viejo hecho')!;
  run({ op: 'done', id: old.id });
  const names = C.selectRelevant(I, 'cambia lo de punta cana', T).map((x) => x.t).sort();
  assert.deepEqual(names, ['Cerca', 'Serie', 'Viaje Punta Cana']);
  const many: Items = {};
  for (let i = 0; i < 600; i++) {
    const x = C.applyOps({}, [{ op: 'add', t: 'p' + i, d: T }], T).after[0];
    many[x.id] = x;
  }
  assert.equal(C.selectRelevant(many, '', T).length, C.LIMITS.items);
});

test('readJSON / readAnswer', () => {
  assert.equal(C.readJSON('{"ask":"null","ops":"x","show":"2026-02-30","voz":"true"}').ask, '');
  const a = C.readJSON('Claro: {"reply":" Listo. ","ask":"¿A qué hora?","voz":true,"show":"2026-12-24","ops":[{"op":"undo"}]} fin');
  assert.deepEqual(a, { reply: 'Listo.', ask: '¿A qué hora?', voz: true, show: '2026-12-24', ops: [{ op: 'undo' }] });
  assert.throws(() => C.readJSON('{"reply": '), { code: 'json' });
});

test('fastPath: only exact forms', () => {
  assert.deepEqual(C.fastPath('Deshacer.', T), { kind: 'undo' });
  assert.deepEqual(C.fastPath('¿Qué tengo hoy?', T), { kind: 'list', from: T, to: T, voz: false });
  assert.deepEqual(C.fastPath('que tengo mañana', T), { kind: 'list', from: '2026-12-23', to: '2026-12-23', voz: false });
  assert.deepEqual(C.fastPath('¿Qué tengo esta semana?', T), { kind: 'list', from: T, to: '2026-12-27', voz: false });
  assert.deepEqual(C.fastPath('Léeme lo de mañana', T), { kind: 'list', from: '2026-12-23', to: '2026-12-23', voz: true });
  assert.equal(C.fastPath('qué tengo hoy y anota pan', T), null);
  assert.equal(C.fastPath('deshacer lo del dentista', T), null);
  assert.equal(C.fastPath('qué tengo el viernes', T), null);
});

test('listReply', () => {
  const { I, run } = fresh();
  run({ op: 'add', t: 'Dentista', d: T, h: '15:00' }, { op: 'add', t: 'Banco', d: T }, { op: 'add', t: 'Pan', d: T });
  assert.equal(C.listReply(I, T, T, T), 'Hoy: Dentista a las 3:00 p. m., Banco y Pan.');
  assert.equal(C.listReply(I, '2026-12-23', '2026-12-23', T), 'Ese día no tienes nada.');
});

test('occurrences', () => {
  const { run } = fresh();
  const x = run({ op: 'add', t: 'x', d: '2026-12-20', rep: { every: 'week', days: [1, 4] } }).log[0].x;
  assert.deepEqual(C.occurrences(x, T, '2027-01-01'), ['2026-12-24', '2026-12-28', '2026-12-31']);
});

test('norm drops accents', () => {
  assert.equal(C.norm('Mañana Á É'), 'manana a e');
});
