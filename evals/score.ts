// Case format, case validation and scoring for the eval runner. No API calls here,
// so tests/evals.test.ts can check all of it with hand-made answers.
import { okD, okH, norm, NO_REMINDER } from '../supabase/functions/_shared/core.ts';
import type { Answer, Item, Items, Rep, Turn } from '../supabase/functions/_shared/core.ts';

export const CATEGORIES = [
  'add_single',
  'add_multi',
  'repeat',
  'update',
  'done',
  'delete_one_occurrence',
  'ambiguous',
  'missing',
  'followup',
  'month_change',
  'year_end',
  'transcription_errors',
  'self_correction',
  'reminder',
  'question',
  'chatter',
  'english_mix',
];

// Compact agenda item in cases.json; expandAgenda fills in the rest.
export type Fixture = {
  id: string;
  t: string;
  d: string;
  h?: string | null;
  rep?: Rep | null;
  done?: boolean;
  doneOn?: string[];
  ex?: string[];
  rem?: number | null;
};

// One expected op. Fields left out are not checked. For an update, t/d/h/rep_*/rem are
// read from its "set"; set_d/set_h/set_rep_every are the same checks spelled explicitly.
export type Matcher = {
  op: 'add' | 'update' | 'delete' | 'done' | 'undo';
  t_contains?: string | string[]; // any of these, case/accent-insensitive
  d?: string;
  h?: string;
  h_null?: boolean;
  rep_every?: string;
  rep_n?: number;
  rep_days?: number[];
  rem?: number;
  id?: string;
  scope?: string;
  on?: string;
  set_d?: string;
  set_h?: string;
  set_rep_every?: string;
  set_keys_exactly?: string[];
};

export type Expect = {
  ops?: Matcher[];
  no_other_ops?: boolean; // only used with ops; default true
  asks?: boolean;
  no_ops?: boolean;
  reply_empty?: boolean;
  reply_contains?: (string | string[])[]; // searched in reply + ask; an inner list means any of
  forbid_add?: boolean;
};

export type Case = {
  id: string;
  category: string;
  said: string;
  today: string;
  time: string;
  agenda: Fixture[];
  hist?: Turn[];
  expect: Expect;
};

export function expandAgenda(agenda: Fixture[]): Items {
  const items: Items = {};
  for (const f of agenda) {
    const x: Item = {
      id: f.id,
      t: f.t,
      d: f.d,
      h: f.h ?? null,
      rep: f.rep ?? null,
      ex: f.ex ?? [],
      doneOn: f.doneOn ?? [],
      done: f.done ?? false,
      del: false,
      c: 0,
    };
    if (f.rem !== undefined) x.rem = f.rem;
    items[f.id] = x;
  }
  return items;
}

const CASE_KEYS = ['id', 'category', 'said', 'today', 'time', 'agenda', 'hist', 'expect'];
const FIXTURE_KEYS = ['id', 't', 'd', 'h', 'rep', 'done', 'doneOn', 'ex', 'rem'];
const EXPECT_KEYS = ['ops', 'no_other_ops', 'asks', 'no_ops', 'reply_empty', 'reply_contains', 'forbid_add'];
const MATCHER_KEYS = [
  'op', 't_contains', 'd', 'h', 'h_null', 'rep_every', 'rep_n', 'rep_days', 'rem', 'id', 'scope', 'on',
  'set_d', 'set_h', 'set_rep_every', 'set_keys_exactly',
];
const OPS = ['add', 'update', 'delete', 'done', 'undo'];
const EVERY = ['day', 'week', 'month', 'year'];

// Returns a list of problems; empty means the file is fine.
export function validateCases(cases: unknown): string[] {
  const errs: string[] = [];
  if (!Array.isArray(cases)) return ['cases.json must be an array'];
  const seen = new Set<string>();
  for (const [i, c] of (cases as Case[]).entries()) {
    const where = `case ${c && c.id ? c.id : '#' + i}`;
    const bad = (m: string) => errs.push(`${where}: ${m}`);
    if (!c || typeof c !== 'object') {
      bad('not an object');
      continue;
    }
    for (const k of Object.keys(c)) if (!CASE_KEYS.includes(k)) bad(`unknown key "${k}"`);
    if (typeof c.id !== 'string' || !c.id) bad('missing id');
    else if (seen.has(c.id)) bad('duplicate id');
    seen.add(c.id);
    if (!CATEGORIES.includes(c.category)) bad(`unknown category "${c.category}"`);
    if (typeof c.said !== 'string' || !c.said.trim()) bad('missing said');
    if (!okD(c.today)) bad(`bad today "${c.today}"`);
    if (!okH(c.time)) bad(`bad time "${c.time}"`);
    if (!Array.isArray(c.agenda)) {
      bad('agenda must be an array');
      continue;
    }
    const ids = new Set<string>();
    for (const f of c.agenda) {
      for (const k of Object.keys(f)) if (!FIXTURE_KEYS.includes(k)) bad(`agenda ${f.id}: unknown key "${k}"`);
      if (typeof f.id !== 'string' || !f.id) bad('agenda item without id');
      if (ids.has(f.id)) bad(`agenda id ${f.id} repeated`);
      ids.add(f.id);
      if (typeof f.t !== 'string' || !f.t) bad(`agenda ${f.id}: missing t`);
      if (!okD(f.d)) bad(`agenda ${f.id}: bad d "${f.d}"`);
      if (f.h != null && !okH(f.h)) bad(`agenda ${f.id}: bad h "${f.h}"`);
      if (f.rep != null && !EVERY.includes(f.rep.every)) bad(`agenda ${f.id}: bad rep`);
      for (const k of [...(f.doneOn || []), ...(f.ex || [])]) if (!okD(k)) bad(`agenda ${f.id}: bad date "${k}"`);
    }
    if (c.hist !== undefined) {
      if (!Array.isArray(c.hist)) bad('hist must be an array');
      else
        for (const h of c.hist) {
          if (typeof h.u !== 'string' || typeof h.a !== 'string') bad('hist turn needs u and a');
          for (const id of h.ids || []) if (!ids.has(id)) bad(`hist id ${id} not in agenda`);
        }
    }
    const e = c.expect;
    if (!e || typeof e !== 'object') {
      bad('missing expect');
      continue;
    }
    for (const k of Object.keys(e)) if (!EXPECT_KEYS.includes(k)) bad(`expect: unknown key "${k}"`);
    if (e.no_ops && e.ops && e.ops.length) bad('expect has both no_ops and ops');
    for (const m of e.ops || []) {
      for (const k of Object.keys(m)) if (!MATCHER_KEYS.includes(k)) bad(`matcher: unknown key "${k}"`);
      if (!OPS.includes(m.op)) bad(`matcher: bad op "${m.op}"`);
      if (m.id !== undefined && !ids.has(m.id)) bad(`matcher id ${m.id} not in agenda`);
      for (const k of ['d', 'on', 'set_d'] as const) if (m[k] !== undefined && !okD(m[k])) bad(`matcher: bad ${k} "${m[k]}"`);
      for (const k of ['h', 'set_h'] as const) if (m[k] !== undefined && !okH(m[k])) bad(`matcher: bad ${k} "${m[k]}"`);
      if (m.rem !== undefined && !(Number.isInteger(m.rem) && m.rem >= NO_REMINDER)) bad(`matcher: bad rem`);
      for (const k of ['rep_every', 'set_rep_every'] as const)
        if (m[k] !== undefined && !EVERY.includes(m[k])) bad(`matcher: bad ${k}`);
      if ((m.op === 'update' || m.op === 'delete' || m.op === 'done') && m.id === undefined)
        bad(`matcher ${m.op} without id`);
    }
  }
  return errs;
}

type AnyOp = Record<string, unknown> & { set?: Record<string, unknown> };

const has = (text: unknown, want: string | string[]) =>
  typeof text === 'string' && (Array.isArray(want) ? want : [want]).some((w) => norm(text).includes(norm(w)));

const sameList = (a: unknown, b: unknown[]) =>
  Array.isArray(a) && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// Where the item fields of an op live: the op itself for add, "set" for update.
const fieldsOf = (o: AnyOp): Record<string, unknown> =>
  o.op === 'update' ? (o.set && typeof o.set === 'object' ? o.set : {}) : o;

export function matches(m: Matcher, op: unknown): boolean {
  if (!op || typeof op !== 'object') return false;
  const o = op as AnyOp;
  if (o.op !== m.op) return false;
  const f = fieldsOf(o),
    set = o.set && typeof o.set === 'object' ? o.set : {};
  const rep = (f.rep && typeof f.rep === 'object' ? f.rep : null) as Record<string, unknown> | null;
  const setRep = (set.rep && typeof set.rep === 'object' ? set.rep : null) as Record<string, unknown> | null;
  if (m.id !== undefined && o.id !== m.id) return false;
  if (m.scope !== undefined && o.scope !== m.scope) return false;
  if (m.on !== undefined && o.on !== m.on) return false;
  if (m.t_contains !== undefined && !has(f.t, m.t_contains)) return false;
  if (m.d !== undefined && f.d !== m.d) return false;
  if (m.h !== undefined && f.h !== m.h) return false;
  if (m.h_null && (o.op === 'update' ? !('h' in f && f.h === null) : f.h != null)) return false;
  if (m.rep_every !== undefined && rep?.every !== m.rep_every) return false;
  if (m.rep_n !== undefined && (rep ? Number(rep.n ?? 1) : null) !== m.rep_n) return false;
  if (m.rep_days !== undefined && !sameList(rep?.days, m.rep_days)) return false;
  if (m.rem !== undefined && f.rem !== m.rem) return false;
  if (m.set_d !== undefined && set.d !== m.set_d) return false;
  if (m.set_h !== undefined && set.h !== m.set_h) return false;
  if (m.set_rep_every !== undefined && setRep?.every !== m.set_rep_every) return false;
  if (m.set_keys_exactly !== undefined && !sameList(Object.keys(set), m.set_keys_exactly)) return false;
  return true;
}

// Gives each matcher its own op (unordered). Returns matcher index -> op index, or null.
export function assign(ms: Matcher[], ops: unknown[]): number[] | null {
  const used = new Set<number>(),
    out: number[] = [];
  const go = (i: number): boolean => {
    if (i === ms.length) return true;
    for (let j = 0; j < ops.length; j++) {
      if (used.has(j) || !matches(ms[i], ops[j])) continue;
      used.add(j);
      out[i] = j;
      if (go(i + 1)) return true;
      used.delete(j);
    }
    return false;
  };
  return go(0) ? out : null;
}

export type WrongDate = { op: unknown; got: string; want: string | null };
export type Score = { pass: boolean; fails: string[]; wrongDates: WrongDate[] };

// The worst failure: a date saved without asking that is not the one she meant.
// An add/update that sets a date is compared with the expected ops of the same kind
// (same id for update, matching text for add, else any expected add). If none of them has that date, or the case
// expected a question and there is no such op at all, the date was guessed silently.
export function wrongDates(c: Case, answer: Answer): WrongDate[] {
  if (answer.ask) return [];
  const e = c.expect,
    expectsAsk = e.asks === true || e.no_ops === true || e.forbid_add === true,
    out: WrongDate[] = [];
  for (const op of answer.ops) {
    if (!op || typeof op !== 'object') continue;
    const o = op as AnyOp;
    if (o.op !== 'add' && o.op !== 'update') continue;
    const f = fieldsOf(o);
    if (typeof f.d !== 'string') continue;
    const same = (e.ops || []).filter((m) => m.op === o.op);
    let cands = same.filter((m) =>
      o.op === 'update' ? m.id === undefined || m.id === o.id : m.t_contains === undefined || has(f.t, m.t_contains),
    );
    // An add whose title matches nothing is still one of the expected adds, unless the case allows extra ops.
    if (o.op === 'add' && !cands.length && e.no_other_ops !== false) cands = same;
    const wanted = cands.map((m) => m.set_d ?? m.d).filter((d): d is string => d !== undefined);
    if (!cands.length) {
      if (expectsAsk) out.push({ op, got: f.d, want: null });
    } else if (wanted.length && !wanted.includes(f.d)) out.push({ op, got: f.d, want: wanted.join(' or ') });
  }
  return out;
}

// `bad` is applyOps' count of rejected ops for this answer.
export function score(c: Case, answer: Answer, bad = 0): Score {
  const e = c.expect,
    fails: string[] = [],
    ops = answer.ops;
  if (e.ops) {
    const a = assign(e.ops, ops);
    if (!a) {
      const missing = e.ops.filter((m) => !ops.some((o) => matches(m, o)));
      fails.push(
        missing.length
          ? `missing op: ${missing.map((m) => JSON.stringify(m)).join(', ')}`
          : 'ops present but could not pair each expected op with its own op',
      );
    } else if (e.no_other_ops !== false && ops.length > e.ops.length) {
      const extra = ops.filter((_, j) => !a.includes(j));
      fails.push(`extra ops: ${extra.map((o) => JSON.stringify(o)).join(', ')}`);
    }
  }
  if (e.no_ops && ops.length) fails.push(`expected no ops, got ${ops.length}`);
  if (e.forbid_add && ops.some((o) => (o as AnyOp)?.op === 'add')) fails.push('added an item it must not add');
  if (e.asks === true && !answer.ask) fails.push('should have asked');
  if (e.asks === false && answer.ask) fails.push(`should not ask, asked "${answer.ask}"`);
  if (e.reply_empty && answer.reply) fails.push(`reply should be empty, got "${answer.reply}"`);
  for (const want of e.reply_contains || [])
    if (!has(answer.reply + ' ' + answer.ask, want)) fails.push(`reply/ask lacks ${JSON.stringify(want)}`);
  if (bad) fails.push(`${bad} op(s) rejected by applyOps`);
  const wrong = wrongDates(c, answer);
  if (wrong.length) fails.push(`wrong date saved silently: ${wrong.map((w) => `${w.got} (want ${w.want ?? 'a question'})`).join(', ')}`);
  return { pass: fails.length === 0, fails, wrongDates: wrong };
}
