// Which events should exist in the phone's "Mi Agenda" calendar, and how to get there
// from what was written before. PURE: no React Native or Expo imports, so Node tests it
// directly (tests/calendar.test.ts). src/calendar/index.ts applies the result.
//
// One event per (item, date): a series becomes one event per occurrence for the next
// `daysAhead` days, never a native recurring event, so "only this day" changes, skipped
// dates and done dates map one to one. Dates and times are local wall-clock strings.
//
// Decisions:
// - Only timed items get events. Items without a time stay in the app (morning summary).
// - A done occurrence has no event: the phone calendar shows what is still pending.
//   Marking it pending again brings the event back.
// - Events on days before `today` are history: they are never removed or rewritten, even if
//   the item later changes, so diffEvents leaves rows older than `keepFrom` alone.
import { addDays, isDone, occurrences, type Item } from '../../supabase/functions/_shared/core.ts';

// Spanish texts. To be moved into src/strings.ts (see docs/NOTIFY-CALENDAR.md).
export const CALENDAR_TEXT = {
  calendarName: 'Mi Agenda',
  notes: 'Creado por Mi Agenda. Los cambios se hacen en la app.',
};

export const EVENT_MINUTES = 60;
export const DAYS_AHEAD = 90;
export const MARKER = 'miagenda:';

export type Desired = {
  key: string; // `${item}|${day}`
  item: string;
  day: string; // occurrence date
  title: string;
  start: { date: string; time: string }; // local
  end: { date: string; time: string }; // local, may be the next day
  notes: string;
  sig: string;
};
export type Row = { item: string; day: string; event: string; sig: string };
export type Diff = { create: Desired[]; update: { want: Desired; row: Row }[]; remove: Row[] };

const pad = (n: number) => String(n).padStart(2, '0');
export const rowKey = (r: { item: string; day: string }) => `${r.item}|${r.day}`;

export function plusMinutes(day: string, time: string, m: number) {
  const t = +time.slice(0, 2) * 60 + +time.slice(3, 5) + m,
    d = Math.floor(t / 1440),
    r = t - d * 1440;
  return { date: addDays(day, d), time: pad(Math.floor(r / 60)) + ':' + pad(r % 60) };
}

export const marker = (item: string, day: string) => `${MARKER}${item}|${day}`;

// "miagenda:<itemId>|<day>" anywhere in the event notes, or null.
export function parseMarker(notes: string | null | undefined): { item: string; day: string } | null {
  const m = /miagenda:([A-Za-z0-9_-]+)\|(\d{4}-\d\d-\d\d)/.exec(notes || '');
  return m ? { item: m[1], day: m[2] } : null;
}

// Changes whenever anything written to the event changes.
export const signature = (title: string, day: string, time: string, minutes: number, notes: string) =>
  JSON.stringify([title, day, time, minutes, notes]);

export function planEvents(
  items: Item[] | Record<string, Item>,
  today: string,
  daysAhead = DAYS_AHEAD,
  minutes = EVENT_MINUTES,
): Desired[] {
  const L = Array.isArray(items) ? items : Object.values(items),
    to = addDays(today, daysAhead - 1),
    out: Desired[] = [];
  for (const x of L) {
    if (x.del || !x.h) continue;
    for (const day of occurrences(x, today, to)) {
      if (isDone(x, day)) continue;
      const notes = `${CALENDAR_TEXT.notes}\n${marker(x.id, day)}`;
      out.push({
        key: `${x.id}|${day}`,
        item: x.id,
        day,
        title: x.t,
        start: { date: day, time: x.h },
        end: plusMinutes(day, x.h, minutes),
        notes,
        sig: signature(x.t, day, x.h, minutes, notes),
      });
    }
  }
  return out.sort((a, b) => (a.day + a.start.time).localeCompare(b.day + b.start.time) || a.key.localeCompare(b.key));
}

// What to create, rewrite and remove. Rows for days before `keepFrom` (normally today)
// are past events and are left alone.
export function diffEvents(desired: Desired[], rows: Row[], keepFrom = ''): Diff {
  const have = new Map(rows.map((r) => [rowKey(r), r]));
  const want = new Set(desired.map((d) => d.key));
  const create: Desired[] = [],
    update: Diff['update'] = [];
  for (const d of desired) {
    const r = have.get(d.key);
    if (!r) create.push(d);
    else if (r.sig !== d.sig) update.push({ want: d, row: r });
  }
  const remove = rows.filter((r) => !want.has(rowKey(r)) && r.day >= keepFrom);
  return { create, update, remove };
}

export type Found = { id: string; notes: string | null | undefined; created: number; title: string; start: string };
export type Reconciled = { rows: Row[]; deleteEvents: string[] };

// Rebuilds the item+date → event map from the events found in our own calendar (after a
// reinstall, a new sign-in, or a second phone writing to the same synced calendar).
// - Events with our marker are adopted for their key; when two carry the same key, the
//   oldest is kept (every phone sees the same creation date, so they agree) and the rest
//   are deleted.
// - Events with our marker for a key that is no longer wanted are deleted, unless they
//   are on a day before `keepFrom` (history).
// - Events without our marker were not written by the app; they are left alone.
// - Existing rows whose event was not found (deleted by her in the calendar app) are
//   dropped so the next diff writes the event again.
// `found` must cover the whole window [keepFrom, end of plan]. Rows outside it are kept.
export function reconcile(
  desired: Desired[],
  rows: Row[],
  found: Found[],
  window: { from: string; to: string },
): Reconciled {
  const want = new Map(desired.map((d) => [d.key, d]));
  const groups = new Map<string, Found[]>();
  const deleteEvents: string[] = [];
  for (const f of found) {
    const m = parseMarker(f.notes);
    if (!m) continue;
    const k = rowKey(m);
    if (!want.has(k) && m.day >= window.from) {
      deleteEvents.push(f.id);
      continue;
    }
    const g = groups.get(k);
    if (g) g.push(f);
    else groups.set(k, [f]);
  }
  const byKey = new Map(rows.map((r) => [rowKey(r), r]));
  const out = new Map<string, Row>();
  // Rows outside the scanned window stay as they are.
  for (const r of rows) if (r.day < window.from || r.day > window.to) out.set(rowKey(r), r);
  for (const [k, g] of groups) {
    const cur = byKey.get(k);
    g.sort((a, b) => a.created - b.created || (cur && a.id === cur.event ? -1 : cur && b.id === cur.event ? 1 : a.id.localeCompare(b.id)));
    const keep = g[0];
    for (const f of g.slice(1)) deleteEvents.push(f.id);
    const w = want.get(k);
    const [item, day] = k.split('|');
    // If the event already shows what the app wants, nothing to rewrite; otherwise an empty
    // signature forces the next diff to rewrite it (the app is the source of truth).
    const sig = w && keep.title === w.title && keep.start === `${w.start.date} ${w.start.time}` ? w.sig : '';
    out.set(k, { item, day, event: keep.id, sig });
  }
  return { rows: [...out.values()], deleteEvents };
}
