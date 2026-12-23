// One-way copy of timed items into a dedicated "Mi Agenda" calendar on the phone.
// The app only ever writes to that calendar: it never reads or changes her other calendars
// (getCalendars() is used only to find ours by name after a reinstall).
// What to write is decided by the pure ./plan.ts; this file applies it.
import { AppState, Platform } from 'react-native';
import {
  CalendarAccessLevel,
  EntityTypes,
  ExpoCalendar,
  ExpoCalendarEvent,
  createCalendar,
  getCalendarPermissions,
  getCalendars,
  getSourcesSync,
  requestCalendarPermissions,
} from 'expo-calendar';
import { addDays, key } from '@core';
import * as store from '@/data/store';
import * as db from '@/data/db';
import { settings } from '@/data/settings';
import { DEFAULTS } from '@/config';
import { track } from '@/analytics';
import { getCalendars as getLocaleCalendars } from 'expo-localization';
import { CALENDAR_TEXT, diffEvents, planEvents, reconcile, type Desired, type Found, type Row } from './plan';

export { CALENDAR_TEXT } from './plan';

const KV_ID = 'calendar.id';
const COLOR = '#cf1759';
const DEBOUNCE_MS = 1500;
const FULL_EVERY_MS = 6 * 60 * 60 * 1000;
const PRUNE_DAYS = 60; // map rows for past events are forgotten after this; the events stay

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: { date: string; time: string }) =>
  new Date(+d.date.slice(0, 4), +d.date.slice(5, 7) - 1, +d.date.slice(8, 10), +d.time.slice(0, 2), +d.time.slice(3, 5));
const toDate = (v: string | Date | undefined | null) => (v == null ? null : v instanceof Date ? v : new Date(v));
const timeZone = () => {
  try {
    return getLocaleCalendars()[0]?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
};
const stamp = (d: Date) => key(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());

// ---------- permission ----------

// Full calendar access, not write-only: the app creates its own calendar and must update and
// delete the events it wrote there, which iOS 17+ write-only access does not allow
// (it cannot create calendars nor read back events). See docs/NOTIFY-CALENDAR.md.
export async function askCalendarPermission(): Promise<boolean> {
  let granted = false;
  try {
    const cur = await getCalendarPermissions();
    granted = cur.granted;
    if (!granted && cur.canAskAgain !== false) granted = (await requestCalendarPermissions()).granted;
  } catch {
    granted = false;
  }
  track('permission_result', { type: 'calendar', granted });
  return granted;
}

async function allowed() {
  try {
    return (await getCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

// ---------- our calendar ----------

const isOurs = (c: ExpoCalendar) =>
  c.title === CALENDAR_TEXT.calendarName &&
  c.allowsModifications &&
  (Platform.OS !== 'android' || c.source?.isLocalAccount === true || c.source?.type === 'LOCAL');

async function create(): Promise<ExpoCalendar> {
  const base = {
    title: CALENDAR_TEXT.calendarName,
    name: CALENDAR_TEXT.calendarName,
    color: COLOR,
    entityType: EntityTypes.EVENT,
  };
  if (Platform.OS === 'android')
    return createCalendar({
      ...base,
      source: { isLocalAccount: true, name: CALENDAR_TEXT.calendarName, type: 'LOCAL' },
      ownerAccount: CALENDAR_TEXT.calendarName,
      accessLevel: CalendarAccessLevel.OWNER,
      timeZone: timeZone() || undefined,
      isVisible: true,
      isSynced: true,
    });
  // iOS: in the source of the default calendar (usually iCloud, so it shows on her iPad
  // too); if that source does not accept new calendars, on the phone itself.
  try {
    return await createCalendar(base);
  } catch (e) {
    const local = getSourcesSync().find((s) => s.type === 'local');
    if (!local?.id) throw e;
    return createCalendar({ ...base, sourceId: local.id });
  }
}

// Gets the calendar the app writes to. `rebuild` is true when the stored map cannot be
// trusted: first run after install or sign-in (the kv id is gone), or the calendar changed.
async function ensureCalendar(): Promise<{ cal: ExpoCalendar; rebuild: boolean }> {
  const saved = await db.getKV(KV_ID);
  if (saved) {
    try {
      const c = await ExpoCalendar.get(saved);
      if (c?.allowsModifications) return { cal: c, rebuild: false };
    } catch {
      // deleted by her, or another phone's id: look again below
    }
  }
  const found = (await getCalendars(EntityTypes.EVENT)).filter(isOurs);
  const cal = found[0] ?? (await create());
  await db.setKV(KV_ID, cal.id);
  return { cal, rebuild: true };
}

async function ourCalendarIfAny(): Promise<ExpoCalendar | null> {
  const saved = await db.getKV(KV_ID);
  if (saved) {
    try {
      return await ExpoCalendar.get(saved);
    } catch {
      // fall through
    }
  }
  return (await getCalendars(EntityTypes.EVENT)).find(isOurs) ?? null;
}

// ---------- writing events ----------

const details = (d: Desired, zone: string) => ({
  title: d.title,
  startDate: localDate(d.start),
  endDate: localDate(d.end),
  notes: d.notes,
  allDay: false,
  ...(zone ? { timeZone: zone } : {}),
});

async function writeNew(cal: ExpoCalendar, d: Desired, zone: string) {
  // No alarms: reminders come from the app's own notifications.
  const ev = await cal.createEvent({ ...details(d, zone), alarms: [] });
  await db.calPut({ item: d.item, day: d.day, event: ev.id, sig: d.sig });
}

// Our event by id, or null if it is gone or (never expected) not in our calendar.
async function ourEvent(cal: ExpoCalendar, id: string): Promise<ExpoCalendarEvent | null> {
  try {
    const ev = await ExpoCalendarEvent.get(id);
    return ev && ev.calendarId === cal.id ? ev : null;
  } catch {
    return null;
  }
}

let running: Promise<void> | null = null;
let again: { full: boolean } | null = null;
let lastFull = 0;

// Brings the "Mi Agenda" calendar in line with the agenda. Safe to call often: unchanged
// events are not touched. `full` also scans our calendar to adopt events written before a
// reinstall or by another phone, remove duplicates, and notice events she deleted.
export async function syncCalendar(opts: { full?: boolean } = {}): Promise<void> {
  if (running) {
    again = { full: !!opts.full || !!again?.full };
    return running;
  }
  running = (async () => {
    let full = !!opts.full;
    try {
      for (;;) {
        await syncOnce(full);
        if (!again) break;
        full = again.full;
        again = null;
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce(full: boolean) {
  if (Platform.OS === 'web' || !settings().calendar || !(await allowed())) return;
  const { cal, rebuild } = await ensureCalendar();
  const today = key(new Date()),
    days = DEFAULTS.calendarDaysAhead,
    zone = timeZone();
  const desired = planEvents(store.items(), today, days, DEFAULTS.eventMinutes);
  let rows: Row[] = await db.calRows();
  let count = 0;

  if (rebuild) {
    // The old map points at another calendar (or nothing): start from what is in this one.
    for (const r of rows) await db.calDelete(r.item, r.day);
    rows = [];
  }
  if (rebuild || full) {
    const from = addDays(today, -1),
      to = addDays(today, days + 1);
    const events = await cal.listEvents(localDate({ date: from, time: '00:00' }), localDate({ date: to, time: '23:59' }));
    const found: Found[] = events.map((e) => {
      const s = toDate(e.startDate),
        c = toDate(e.creationDate);
      return {
        id: e.id,
        notes: e.notes,
        title: e.title,
        start: s ? stamp(s) : '',
        created: c && !isNaN(c.getTime()) ? c.getTime() : Number.MAX_SAFE_INTEGER,
      };
    });
    const rec = reconcile(desired, rows, found, { from: today, to: addDays(today, days) });
    for (const id of rec.deleteEvents) {
      const ev = await ourEvent(cal, id);
      if (ev) {
        await ev.delete().catch(() => {});
        count++;
      }
    }
    const keep = new Set(rec.rows.map((r) => r.item + '|' + r.day));
    for (const r of rows) if (!keep.has(r.item + '|' + r.day)) await db.calDelete(r.item, r.day);
    for (const r of rec.rows) await db.calPut(r);
    rows = rec.rows;
    lastFull = Date.now();
  }

  const diff = diffEvents(desired, rows, today);
  for (const d of diff.create) {
    try {
      await writeNew(cal, d, zone);
      count++;
    } catch {
      // try again on the next sync
    }
  }
  for (const { want, row } of diff.update) {
    try {
      const ev = await ourEvent(cal, row.event);
      if (ev) {
        await ev.update(details(want, zone));
        await db.calPut({ item: want.item, day: want.day, event: ev.id, sig: want.sig });
      } else {
        // She deleted it in the calendar app: write it again.
        await writeNew(cal, want, zone);
      }
      count++;
    } catch {
      // try again on the next sync
    }
  }
  for (const r of diff.remove) {
    const ev = await ourEvent(cal, r.event);
    if (ev) await ev.delete().catch(() => {});
    await db.calDelete(r.item, r.day);
    count++;
  }
  // Forget the map for old past events (the events themselves stay as history).
  const cutoff = addDays(today, -PRUNE_DAYS);
  for (const r of rows) if (r.day < cutoff) await db.calDelete(r.item, r.day);

  if (count) track('calendar_event_synced', { count });
}

// When she turns the setting off: deletes the "Mi Agenda" calendar (and with it every event
// the app wrote) and forgets the map. Her other calendars are not touched.
export async function removeAppCalendar(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (await allowed()) {
    try {
      const cal = await ourCalendarIfAny();
      if (cal && isOurs(cal)) await cal.delete();
    } catch {
      // already gone
    }
  }
  for (const r of await db.calRows()) await db.calDelete(r.item, r.day);
  await db.setKV(KV_ID, null);
}

// ---------- start ----------

let timer: ReturnType<typeof setTimeout> | null = null;
function later(full = false, ms = DEBOUNCE_MS) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    syncCalendar({ full }).catch(() => {});
  }, ms);
}

// Call once after settings and the store are loaded. Keeps the calendar in step with every
// change (debounced) and moves the 90-day window forward when the app is opened.
export function startCalendar(): () => void {
  if (Platform.OS === 'web') return () => {};
  const off = store.onChange(() => later());
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') later(Date.now() - lastFull > FULL_EVERY_MS, 300);
  });
  later(true, 0);
  return () => {
    off();
    sub.remove();
    if (timer) clearTimeout(timer);
  };
}

// For the settings screen: after the switch is turned on (and permission granted).
export const calendarTurnedOn = () => syncCalendar({ full: true });
