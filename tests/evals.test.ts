/// <reference types="node" />
// Checks evals/cases.json and the eval scorer without calling the API. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { okD, norm, applyOps, readAnswer } from '../supabase/functions/_shared/core.ts';
import type { Answer } from '../supabase/functions/_shared/core.ts';
import { CATEGORIES, expandAgenda, score, validateCases, wrongDates, type Case } from '../evals/score.ts';

const cases = JSON.parse(readFileSync(new URL('../evals/cases.json', import.meta.url), 'utf8')) as Case[];
const byId = (id: string) => {
  const c = cases.find((x) => x.id === id);
  assert(c, `case ${id} missing`);
  return c;
};
const ans = (o: Partial<Answer>): Answer => readAnswer({ reply: 'Listo.', ask: null, voz: false, show: null, ops: [], ...o });

test('cases.json is valid', () => {
  assert.deepEqual(validateCases(cases), []);
  assert(cases.length >= 80, `only ${cases.length} cases`);
  for (const cat of CATEGORIES) assert(cases.some((c) => c.category === cat), `no case in ${cat}`);
});

test('cases use real dates and every expected id is in the agenda', () => {
  for (const c of cases) {
    assert(okD(c.today), c.id);
    const ids = new Set(c.agenda.map((x) => x.id));
    for (const x of c.agenda) assert(okD(x.d), `${c.id} ${x.id}`);
    for (const m of c.expect.ops || []) {
      if (m.id) assert(ids.has(m.id), `${c.id}: ${m.id}`);
      for (const d of [m.d, m.on, m.set_d]) if (d !== undefined) assert(okD(d), `${c.id}: ${d}`);
    }
    for (const h of c.hist || []) for (const id of h.ids || []) assert(ids.has(id), `${c.id}: hist ${id}`);
  }
  const todays = new Set(cases.map((c) => c.today));
  for (const d of ['2026-12-31', '2028-02-27', '2028-02-29']) assert(todays.has(d), `no case on ${d}`);
});

test('the product spec rows are present in their categories', () => {
  const rows: [string, string][] = [
    ['Marca pago apartamento Punta Cana como hecho', 'done'],
    ['Ya pagué lo de Punta Cana', 'done'],
    ['Cambia pago apartamento Punta Cana al 28', 'update'],
    ['Mark pago Punta Cana as done', 'english_mix'],
    ['Ponlo todos los meses', 'followup'],
    ['Quita solo el de este viernes', 'delete_one_occurrence'],
    ['26 dentista a las tres, 27 ir al banco y comprar pan, 28 misa', 'add_multi'],
    ['Transferencia Pepito hoy a las 3 de la tarde', 'add_single'],
  ];
  for (const [said, cat] of rows) {
    const c = cases.find((x) => norm(x.said) === norm(said));
    assert(c, `missing row "${said}"`);
    assert.equal(c.category, cat, said);
  }
  assert.deepEqual(
    byId('update-punta-cana-al-28').expect.ops?.[0],
    { op: 'update', id: 'pc', set_d: '2026-12-28', set_keys_exactly: ['d'] },
  );
  assert.equal(byId('add_multi-26-27-28-spec').expect.ops?.length, 4);
  // A name matching two items: ask, touch nothing, mention the dates.
  const two = byId('ambiguous-dos-doctores-spec');
  assert.equal(two.agenda.filter((x) => norm(x.t).includes('doctor')).length, 2);
  assert(two.expect.asks && two.expect.no_ops && two.expect.reply_contains?.length);
  // A change to something that does not exist: ask, never add.
  const gone = byId('missing-podologo-no-existe-spec');
  assert(gone.expect.asks && gone.expect.forbid_add);
  assert(!gone.agenda.some((x) => norm(x.t).includes('podolog')));
});

test('fixtures expand to full items that applyOps accepts', () => {
  const c = byId('update-punta-cana-al-28');
  const items = expandAgenda(c.agenda);
  assert.deepEqual(items.pc, {
    id: 'pc', t: 'Pago apartamento Punta Cana', d: '2026-12-26', h: '10:00', rep: null,
    ex: [], doneOn: [], done: false, del: false, c: 0,
  });
  const r = applyOps(items, [{ op: 'update', id: 'pc', scope: 'all', set: { d: '2026-12-28' } }], c.today);
  assert.equal(r.bad, 0);
  assert.equal(r.after[0].d, '2026-12-28');
  assert.equal(r.after[0].h, '10:00');
});

test('score: correct answers pass', () => {
  let s = score(byId('update-punta-cana-al-28'), ans({ ops: [{ op: 'update', id: 'pc', scope: 'all', set: { d: '2026-12-28' } }] }));
  assert.deepEqual(s, { pass: true, fails: [], wrongDates: [] });
  // Unordered, loose text, accents ignored.
  s = score(
    byId('add_multi-26-27-28-spec'),
    ans({
      ops: [
        { op: 'add', t: 'Misa', d: '2026-12-28', h: null },
        { op: 'add', t: 'Comprar pan', d: '2026-12-27', h: null },
        { op: 'add', t: 'Ir al Banco', d: '2026-12-27', h: null },
        { op: 'add', t: 'Dentista', d: '2026-12-26', h: '15:00' },
      ],
    }),
  );
  assert(s.pass, s.fails.join('; '));
  s = score(byId('chatter-novela'), ans({ reply: '' }));
  assert(s.pass);
  s = score(byId('ambiguous-dos-doctores-spec'), ans({ reply: '', ask: '¿La del doctor Peña el lunes 28 o la del doctor Ramírez el martes 5 de enero?' }));
  assert(s.pass, s.fails.join('; '));
  s = score(byId('reminder-misa-sin-aviso'), ans({ ops: [{ op: 'update', id: 'mis', scope: 'all', set: { rem: -1 } }] }));
  assert(s.pass, s.fails.join('; '));
  s = score(byId('english_mix-every-monday-ingles'), ans({ ops: [{ op: 'add', t: 'Clases de inglés', d: '2027-08-16', h: '18:00', rep: { every: 'week', n: 1, days: [1] } }] }));
  assert(s.pass, s.fails.join('; '));
});

test('score: each kind of failure is reported', () => {
  const upd = byId('update-punta-cana-al-28');
  // Changing the time too breaks "keeps other fields".
  let s = score(upd, ans({ ops: [{ op: 'update', id: 'pc', scope: 'all', set: { d: '2026-12-28', h: null } }] }));
  assert(!s.pass);
  // Creating a new item instead of updating.
  s = score(upd, ans({ ops: [{ op: 'add', t: 'Pago apartamento Punta Cana', d: '2026-12-28', h: '10:00' }] }));
  assert(s.fails.some((f) => f.startsWith('missing op')));
  assert(s.fails.includes('added an item it must not add'));
  // Extra ops.
  s = score(byId('done-ya-pague-punta-cana'), ans({ ops: [{ op: 'done', id: 'pc' }, { op: 'done', id: 'luz' }] }));
  assert(s.fails.some((f) => f.startsWith('extra ops')));
  // Chatter answered.
  s = score(byId('chatter-novela'), ans({ reply: '¿Qué novela?' }));
  assert(s.fails.some((f) => f.startsWith('reply should be empty')));
  // Should have asked.
  s = score(byId('ambiguous-dentista-sin-dia'), ans({}));
  assert(s.fails.includes('should have asked'));
  // Asked without the dates.
  s = score(byId('ambiguous-dos-doctores-spec'), ans({ reply: '', ask: '¿Cuál doctor?' }));
  assert.equal(s.fails.filter((f) => f.startsWith('reply/ask lacks')).length, 2);
  // Rejected ops.
  s = score(byId('done-ya-pague-punta-cana'), ans({ ops: [{ op: 'done', id: 'pc' }] }), 1);
  assert(s.fails.includes('1 op(s) rejected by applyOps'));
  // Wrong repetition.
  s = score(byId('repeat-podologa-quincenal'), ans({ ops: [{ op: 'add', t: 'Podóloga', d: '2027-03-09', h: null, rep: { every: 'week', n: 1, days: [2] } }] }));
  assert(!s.pass);
  // Wrong reminder.
  s = score(byId('reminder-una-hora-antes'), ans({ ops: [{ op: 'add', t: 'Dentista', d: '2026-12-24', h: '15:00', rem: 30 }] }));
  assert(!s.pass);
  assert.deepEqual(s.wrongDates, []);
});

test('score: wrong dates saved silently', () => {
  // Add on the wrong day without asking.
  const multi = byId('add_multi-26-27-28-spec');
  const ops = [
    { op: 'add', t: 'Dentista', d: '2026-12-26', h: '15:00' },
    { op: 'add', t: 'Banco', d: '2026-12-27', h: null },
    { op: 'add', t: 'Pan', d: '2026-12-27', h: null },
    { op: 'add', t: 'Misa', d: '2026-12-27', h: null },
  ];
  let s = score(multi, ans({ ops }));
  assert.equal(s.wrongDates.length, 1);
  assert.equal(s.wrongDates[0].got, '2026-12-27');
  assert.equal(s.wrongDates[0].want, '2026-12-28');
  // Same mistake but she was asked: a failure, not a silent one.
  s = score(multi, ans({ ops, ask: '¿La misa es el 27 o el 28?' }));
  assert(!s.pass);
  assert.deepEqual(s.wrongDates, []);
  // An add whose title matches nothing still counts as one of the expected adds.
  s = score(byId('add_single-colmado-manana'), ans({ ops: [{ op: 'add', t: 'Diligencia', d: '2026-12-25', h: null }] }));
  assert.equal(s.wrongDates.length, 1);
  // Update to the wrong day.
  s = score(byId('update-punta-cana-al-28'), ans({ ops: [{ op: 'update', id: 'pc', scope: 'all', set: { d: '2027-01-28' } }] }));
  assert.deepEqual(
    s.wrongDates.map((w) => [w.got, w.want]),
    [['2027-01-28', '2026-12-28']],
  );
  // A guess where it should have asked: an add for an unclear day, an update of an unclear series.
  s = score(byId('ambiguous-pan-claro-abogado-dudoso'), ans({
    ops: [
      { op: 'add', t: 'Comprar pan', d: '2027-01-16', h: null },
      { op: 'add', t: 'Cita del abogado', d: '2027-01-19', h: null },
    ],
  }));
  assert.equal(s.wrongDates.length, 1);
  assert.equal(s.wrongDates[0].got, '2027-01-19');
  s = score(byId('ambiguous-serie-cambialo-al-28'), ans({ ops: [{ op: 'update', id: 'tar', scope: 'all', set: { d: '2026-12-28' } }] }));
  assert.equal(s.wrongDates.length, 1);
  assert.equal(s.wrongDates[0].want, null);
  // Creating something that does not exist.
  s = score(byId('missing-podologo-no-existe-spec'), ans({ ops: [{ op: 'add', t: 'Podólogo', d: '2026-12-24', h: null }] }));
  assert.equal(s.wrongDates.length, 1);
  // Done/delete and time-only updates are not date saves.
  assert.deepEqual(wrongDates(byId('update-dentista-a-las-cuatro'), ans({ ops: [{ op: 'update', id: 'den', scope: 'all', set: { h: '17:00' } }] })), []);
  assert.deepEqual(wrongDates(byId('done-ya-pague-punta-cana'), ans({ ops: [{ op: 'done', id: 'luz' }] })), []);
  // Extra adds are allowed (and not judged by date) when the case says no_other_ops: false.
  s = score(byId('year_end-regalos-reyes'), ans({
    ops: [
      { op: 'add', t: 'Comprar regalitos de los nietos', d: '2027-01-05', h: null },
      { op: 'add', t: 'Día de Reyes', d: '2027-01-06', h: null },
    ],
  }));
  assert(s.pass, s.fails.join('; '));
});
