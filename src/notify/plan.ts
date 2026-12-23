// Which local notifications should be pending right now. PURE: no React Native or Expo
// imports, so Node tests it directly (tests/notify.test.ts). The native side
// (src/notify/index.ts) turns each Planned into a scheduled notification.
//
// All dates and times are local wall-clock strings ("YYYY-MM-DD", "HH:MM"). Nothing is
// converted to UTC here: the native layer builds a local Date from them, so a reminder at
// 9:00 stays at 9:00 across DST changes, month ends and year ends.
import { NO_REMINDER, addDays, hora, isDone, largo, occurrences, type Item } from '../../supabase/functions/_shared/core.ts';

// Spanish texts. To be moved into src/strings.ts (see docs/NOTIFY-CALENDAR.md).
export const NOTIFY_TEXT = {
  appTitle: 'Mi Agenda',
  hiddenTitle: 'Recordatorio',
  summaryTitle: 'Para hoy',
  at: (h: string) => `Ahora, a las ${hora(h)}`,
  todayAt: (h: string) => `Hoy a las ${hora(h)}`,
  tomorrowAt: (h: string) => `Mañana a las ${hora(h)}`,
  dayAt: (day: string, h: string) => `El ${largo(day)} a las ${hora(h)}`,
  hiddenAt: (h: string) => `Tienes algo a las ${hora(h)}`,
  hiddenTomorrowAt: (h: string) => `Tienes algo mañana a las ${hora(h)}`,
  hiddenDayAt: (day: string, h: string) => `Tienes algo el ${largo(day)} a las ${hora(h)}`,
  summary: (n: number, list: string) => `Tienes ${n} ${n === 1 ? 'pendiente' : 'pendientes'}: ${list}.`,
  summaryHidden: (n: number) => `Tienes ${n} ${n === 1 ? 'pendiente' : 'pendientes'} para hoy.`,
  andMore: (n: number) => `y ${n} más`,
  done: 'Hecho',
  snooze: 'En 1 hora',
  channelReminders: 'Avisos',
  channelSummary: 'Resumen de la mañana',
};

export type Kind = 'before' | 'at' | 'summary';
export type NowLocal = { today: string; time: string };
export type NotifySettings = { remindBefore: number; morningSummary: string; hideOnLockScreen: boolean };
export type Planned = {
  key: string; // stable: `${itemId}|${day}|${kind}`, or `summary|${day}`
  kind: Kind;
  date: string; // local fire date YYYY-MM-DD
  time: string; // local fire time HH:MM
  title: string;
  body: string;
  data: { itemId: string; day: string; kind: Kind };
};

export const MAX_PLANNED = 60;
export const SEARCH_DAYS = 400;
const CHUNK = 31;
const SUMMARY_LIST = 5; // titles named in the summary before "y N más"

const pad = (n: number) => String(n).padStart(2, '0');
const mins = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);

// Moves a local date+time back by `m` minutes (wall clock; m may span several days).
export function minus(day: string, time: string, m: number): { date: string; time: string } {
  const t = mins(time) - m,
    back = Math.floor(t / 1440),
    r = t - back * 1440;
  return { date: addDays(day, back), time: pad(Math.floor(r / 60)) + ':' + pad(r % 60) };
}

const stamp = (date: string, time: string) => date + ' ' + time;
const order: Record<Kind, number> = { summary: 0, before: 1, at: 2 };
const byTime = (a: Planned, b: Planned) =>
  stamp(a.date, a.time).localeCompare(stamp(b.date, b.time)) || order[a.kind] - order[b.kind] || a.key.localeCompare(b.key);

const joinList = (L: string[]) => L.join(', ').replace(/, ([^,]*)$/, ' y $1');

// The "before" body names the occurrence day relative to the day the notification fires.
function beforeBody(day: string, h: string, fireDate: string, hide: boolean): string {
  if (day === fireDate) return hide ? NOTIFY_TEXT.hiddenAt(h) : NOTIFY_TEXT.todayAt(h);
  if (day === addDays(fireDate, 1)) return hide ? NOTIFY_TEXT.hiddenTomorrowAt(h) : NOTIFY_TEXT.tomorrowAt(h);
  return hide ? NOTIFY_TEXT.hiddenDayAt(day, h) : NOTIFY_TEXT.dayAt(day, h);
}

export function planNotifications(
  items: Item[] | Record<string, Item>,
  now: NowLocal,
  settings: NotifySettings,
  max = MAX_PLANNED,
): Planned[] {
  const L = (Array.isArray(items) ? items : Object.values(items)).filter((x) => !x.del);
  const nowStamp = stamp(now.today, now.time),
    hide = settings.hideOnLockScreen,
    def = Math.max(0, Math.trunc(settings.remindBefore) || 0);
  const lead = (x: Item) => (x.rem == null ? def : x.rem);
  // How many days before an occurrence its earliest notification can fire.
  const leadDays = Math.ceil(Math.max(def, ...L.filter((x) => x.h).map((x) => Math.max(0, lead(x)))) / 1440);
  const out: Planned[] = [];
  const push = (p: Planned) => {
    if (stamp(p.date, p.time) > nowStamp) out.push(p);
  };
  const last = addDays(now.today, SEARCH_DAYS);
  for (let from = now.today; from <= last; from = addDays(from, CHUNK)) {
    let to = addDays(from, CHUNK - 1);
    if (to > last) to = last;
    const untimed = new Map<string, Item[]>();
    for (const x of L) {
      const rem = lead(x);
      if (x.h && rem === NO_REMINDER) continue;
      for (const day of occurrences(x, from, to)) {
        if (isDone(x, day)) continue;
        if (!x.h) {
          const a = untimed.get(day);
          if (a) a.push(x);
          else untimed.set(day, [x]);
          continue;
        }
        const h = x.h;
        const data = (kind: Kind) => ({ itemId: x.id, day, kind });
        if (rem > 0) {
          const f = minus(day, h, rem);
          push({
            key: `${x.id}|${day}|before`,
            kind: 'before',
            date: f.date,
            time: f.time,
            title: hide ? NOTIFY_TEXT.hiddenTitle : x.t,
            body: beforeBody(day, h, f.date, hide),
            data: data('before'),
          });
        }
        push({
          key: `${x.id}|${day}|at`,
          kind: 'at',
          date: day,
          time: h,
          title: hide ? NOTIFY_TEXT.hiddenTitle : x.t,
          body: hide ? NOTIFY_TEXT.hiddenAt(h) : NOTIFY_TEXT.at(h),
          data: data('at'),
        });
      }
    }
    for (const [day, list] of untimed) {
      list.sort((a, b) => a.c - b.c || a.id.localeCompare(b.id));
      const names = list.slice(0, SUMMARY_LIST).map((x) => x.t);
      const shown =
        list.length > SUMMARY_LIST
          ? names.join(', ') + ' ' + NOTIFY_TEXT.andMore(list.length - SUMMARY_LIST)
          : joinList(names);
      push({
        key: `summary|${day}`,
        kind: 'summary',
        date: day,
        time: settings.morningSummary,
        title: NOTIFY_TEXT.summaryTitle,
        body: hide ? NOTIFY_TEXT.summaryHidden(list.length) : NOTIFY_TEXT.summary(list.length, shown),
        data: { itemId: '', day, kind: 'summary' },
      });
    }
    // Anything from a later chunk fires on or after (to + 1 - leadDays). Once `max`
    // notifications fire before that, later chunks cannot change the first `max`.
    const bound = addDays(to, 1 - leadDays);
    if (out.filter((p) => p.date < bound).length >= max) break;
  }
  return out.sort(byTime).slice(0, max);
}
