// Local notifications: permission, Android channels, the "Hecho" / "En 1 hora" actions,
// keeping the scheduled set equal to planNotifications(), and handling taps and actions.
// The plan itself is pure and lives in ./plan.ts.
//
// Import this module early (module scope of src/app/_layout.tsx): it defines the
// background tasks, which must exist before the OS starts the JS bundle headless.
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import { getCalendars } from 'expo-localization';
import { key } from '@core';
import * as store from '@/data/store';
import * as db from '@/data/db';
import { loadSettings, settings } from '@/data/settings';
import { DEFAULTS } from '@/config';
import { track } from '@/analytics';
import { NOTIFY_TEXT, planNotifications, type Kind, type Planned } from './plan';

export { NOTIFY_TEXT } from './plan';

const CATEGORY = 'item';
const SUMMARY_CATEGORY = 'summary';
const CHANNEL_REMINDERS = 'reminders';
const CHANNEL_SUMMARY = 'summary';
const ACTION_DONE = 'done';
const ACTION_SNOOZE = 'snooze';
const SNOOZE_PREFIX = 'snooze|';
const MAX_SNOOZES = 4; // iOS keeps 64 pending; the plan takes 60
const RESPONSE_TASK = 'miagenda-notification-response';
const REFRESH_TASK = 'miagenda-refresh';
const DEBOUNCE_MS = 800;
const HANDLED_KEY = 'notify.handled';

type Data = { itemId: string; day: string; kind: Kind };

// ---------- time helpers (local wall clock) ----------

const pad = (n: number) => String(n).padStart(2, '0');
export const nowLocal = () => {
  const d = new Date();
  return { today: key(d), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) };
};
const localDate = (date: string, time: string) =>
  new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), +time.slice(0, 2), +time.slice(3, 5), 0, 0);
export const timeZone = () => {
  try {
    return getCalendars()[0]?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
};

// Short stable hash, so a notification whose content, time or zone changed gets a new id.
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

// ---------- permissions ----------

// Asks for permission to show notifications. The caller shows the explaining sentence first.
export async function askNotificationPermission(): Promise<boolean> {
  let granted = false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    granted = cur.granted || cur.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!granted && cur.canAskAgain !== false) {
      // Channels must exist before the Android 13+ prompt, or it is not shown.
      await setupChannels();
      const r = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
      granted = r.granted || r.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    }
  } catch {
    granted = false;
  }
  track('permission_result', { type: 'notifications', granted });
  if (granted) scheduleRefresh(0);
  return granted;
}

export async function notificationsAllowed(): Promise<boolean> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false;
  }
}

// Android 12+: are reminders delivered at the exact minute? Without the permission the
// system still delivers them, but may delay them (inexact alarms). Always true on iOS.
export async function exactAlarmsAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}

// Opens the system screen to allow exact alarms (only needed when the app does not get
// USE_EXACT_ALARM, see docs/NOTIFY-CALENDAR.md). Resolves when she comes back.
export async function askExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  let granted = false;
  try {
    granted = (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    granted = await exactAlarmsAllowed();
  }
  track('permission_result', { type: 'exact_alarm', granted });
  // Alarms set while it was denied are inexact: set them again.
  if (granted) await refreshNotifications({ force: true });
  return granted;
}

// ---------- channels and categories ----------

let setupDone: Promise<void> | null = null;
function setupChannels() {
  setupDone ??= (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_REMINDERS, {
        name: NOTIFY_TEXT.channelReminders,
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        lightColor: '#cf1759',
      });
      await Notifications.setNotificationChannelAsync(CHANNEL_SUMMARY, {
        name: NOTIFY_TEXT.channelSummary,
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: 'default',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
    // Both actions work without opening the app (opensAppToForeground: false). On Android a
    // background task receives them (RESPONSE_TASK); on iOS the response listener runs
    // when the app is in memory, and getLastNotificationResponse() covers a cold start.
    const background = { opensAppToForeground: false };
    await Notifications.setNotificationCategoryAsync(
      CATEGORY,
      [
        { identifier: ACTION_DONE, buttonTitle: NOTIFY_TEXT.done, options: background },
        { identifier: ACTION_SNOOZE, buttonTitle: NOTIFY_TEXT.snooze, options: background },
      ],
      { previewPlaceholder: NOTIFY_TEXT.hiddenTitle, showTitle: false },
    );
    await Notifications.setNotificationCategoryAsync(SUMMARY_CATEGORY, [], {
      previewPlaceholder: NOTIFY_TEXT.summaryTitle,
    });
  })().catch((e) => {
    setupDone = null;
    throw e;
  });
  return setupDone;
}

// ---------- scheduling ----------

type Request = { id: string; content: Notifications.NotificationContentInput; when: Date; channel: string };

function toRequest(p: Planned, zone: string): Request {
  const summary = p.kind === 'summary';
  const content: Notifications.NotificationContentInput = {
    title: p.title,
    body: p.body,
    data: { ...p.data },
    sound: 'default',
    categoryIdentifier: summary ? SUMMARY_CATEGORY : CATEGORY,
    threadIdentifier: summary ? 'summary' : p.data.day,
    color: '#cf1759',
  };
  const id = p.key + '#' + hash([p.date, p.time, p.title, p.body, content.categoryIdentifier, zone].join('\u0001'));
  return { id, content, when: localDate(p.date, p.time), channel: summary ? CHANNEL_SUMMARY : CHANNEL_REMINDERS };
}

const schedule = (r: Request) =>
  Notifications.scheduleNotificationAsync({
    identifier: r.id,
    content: r.content,
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.when, channelId: r.channel },
  });

let running: Promise<void> | null = null;
let again = false;

// Makes the scheduled notifications equal to the plan. Identifiers carry a hash of what is
// shown, when, and the time zone, so only what changed is cancelled and scheduled again.
// `force` cancels and schedules everything (after exact alarms are allowed).
export async function refreshNotifications(opts: { force?: boolean } = {}): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await refreshOnce(!!opts.force);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function refreshOnce(force: boolean) {
  if (Platform.OS === 'web') return;
  if (!(await notificationsAllowed())) return;
  await setupChannels();
  const st = settings();
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const snoozes = pending.filter((n) => n.identifier.startsWith(SNOOZE_PREFIX));
  const ours = pending.filter((n) => !n.identifier.startsWith(SNOOZE_PREFIX));
  const zone = timeZone();
  const plan = planNotifications(
    store.items(),
    nowLocal(),
    { remindBefore: st.remindBefore, morningSummary: st.morningSummary, hideOnLockScreen: st.hideOnLockScreen },
    DEFAULTS.maxPendingNotifications - Math.min(snoozes.length, MAX_SNOOZES),
  );
  const want = new Map(plan.map((p) => toRequest(p, zone)).map((r) => [r.id, r]));
  const now = Date.now();
  for (const n of ours)
    if (force || !want.has(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  const have = new Set(force ? [] : ours.map((n) => n.identifier));
  for (const r of want.values()) {
    if (have.has(r.id) || r.when.getTime() <= now) continue;
    try {
      await schedule(r);
    } catch {
      // One bad request must not stop the rest.
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function scheduleRefresh(ms = DEBOUNCE_MS) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    refreshNotifications().catch(() => {});
  }, ms);
}

// ---------- responses (tap, "Hecho", "En 1 hora") ----------

const openListeners = new Set<(day: string) => void>();
let pendingDay: string | null = null;

// The main screen subscribes to show the day of a tapped notification. A tap that arrived
// before anyone listened (cold start) is delivered on subscribe.
export function onOpenDay(f: (day: string) => void) {
  openListeners.add(f);
  if (pendingDay) {
    const d = pendingDay;
    pendingDay = null;
    f(d);
  }
  return () => {
    openListeners.delete(f);
  };
}

function openDay(day: string) {
  if (openListeners.size) openListeners.forEach((f) => f(day));
  else pendingDay = day;
}

const readData = (n: Notifications.Notification): Data | null => {
  const d = n.request.content.data as Partial<Data> | null | undefined;
  if (!d || typeof d.day !== 'string' || typeof d.kind !== 'string') return null;
  return { itemId: typeof d.itemId === 'string' ? d.itemId : '', day: d.day, kind: d.kind as Kind };
};

// The same response can arrive twice (background task and listener, or listener and
// getLastNotificationResponse on the next start). Remember the last ones handled.
let handled: string[] | null = null;
async function firstTime(id: string) {
  if (!handled) {
    try {
      handled = JSON.parse((await db.getKV(HANDLED_KEY)) || '[]') as string[];
    } catch {
      handled = [];
    }
  }
  if (handled.includes(id)) return false;
  handled = [...handled, id].slice(-50);
  await db.setKV(HANDLED_KEY, JSON.stringify(handled)).catch(() => {});
  return true;
}

async function ensureLoaded() {
  if (!store.getState().ready) {
    await loadSettings();
    await store.load();
  }
}

export async function handleResponse(r: Notifications.NotificationResponse): Promise<void> {
  const n = r.notification;
  const data = readData(n);
  if (!data) return;
  const id = `${n.request.identifier}|${r.actionIdentifier}|${n.date}`;
  if (!(await firstTime(id))) return;
  if (r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    track('notification_opened', { kind: data.kind });
    openDay(data.day);
    return;
  }
  if (r.actionIdentifier === ACTION_DONE && data.itemId) {
    track('notification_action', { action: 'done' });
    await ensureLoaded();
    await store.run([{ op: 'done', id: data.itemId, on: data.day, done: true }], 'notification', nowLocal().today);
    await Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {});
    await refreshNotifications().catch(() => {});
    return;
  }
  if (r.actionIdentifier === ACTION_SNOOZE) {
    track('notification_action', { action: 'snooze' });
    await snooze(n, data);
    await Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {});
  }
}

// Shows the same notification again in 60 minutes. One snooze per item and day: a second
// "En 1 hora" replaces the first. Snoozes are not part of the plan and survive refreshes.
async function snooze(n: Notifications.Notification, data: Data) {
  await setupChannels();
  const c = n.request.content;
  const id = `${SNOOZE_PREFIX}${data.itemId || 'summary'}|${data.day}`;
  const pending = (await Notifications.getAllScheduledNotificationsAsync())
    .filter((x) => x.identifier.startsWith(SNOOZE_PREFIX) && x.identifier !== id)
    .map((x) => x.identifier);
  for (const old of pending.slice(0, Math.max(0, pending.length - (MAX_SNOOZES - 1))))
    await Notifications.cancelScheduledNotificationAsync(old);
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: c.title,
      body: c.body,
      data: { ...data },
      sound: 'default',
      categoryIdentifier: data.kind === 'summary' ? SUMMARY_CATEGORY : CATEGORY,
      color: '#cf1759',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + 60 * 60 * 1000),
      channelId: data.kind === 'summary' ? CHANNEL_SUMMARY : CHANNEL_REMINDERS,
    },
  });
}

// ---------- background tasks ----------

// Android: action buttons pressed while the app is in the background or not running.
if (Platform.OS !== 'web') TaskManager.defineTask<Notifications.NotificationTaskPayload>(RESPONSE_TASK, async ({ data }) => {
  try {
    if (data && typeof data === 'object' && 'actionIdentifier' in data) await handleResponse(data);
  } catch {
    // nothing to report from the background
  }
  return Notifications.BackgroundNotificationTaskResult.NoData;
});

// Optional: refreshes the plan now and then so the 60-notification window keeps moving
// forward even if she does not open the app for weeks. Never relied on.
if (Platform.OS !== 'web') TaskManager.defineTask(REFRESH_TASK, async () => {
  try {
    await ensureLoaded();
    await refreshNotifications();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// ---------- start ----------

let started = false;

// Call once after settings and the store are loaded. Subscribes to agenda changes, the app
// coming to the foreground, and time zone changes; handles a tap that launched the app.
export function startNotifications(): () => void {
  if (started || Platform.OS === 'web') return () => {};
  started = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  setupChannels().catch(() => {});
  Notifications.registerTaskAsync(RESPONSE_TASK).catch(() => {});
  BackgroundTask.registerTaskAsync(REFRESH_TASK, { minimumInterval: 12 * 60 }).catch(() => {});

  const subs: { remove: () => void }[] = [];
  subs.push(Notifications.addNotificationResponseReceivedListener((r) => void handleResponse(r).catch(() => {})));
  const last = Notifications.getLastNotificationResponse();
  if (last)
    void handleResponse(last)
      .catch(() => {})
      .finally(() => Notifications.clearLastNotificationResponse());

  const offStore = store.onChange(() => scheduleRefresh());
  let zone = timeZone();
  let day = nowLocal().today;
  subs.push(
    AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      const z = timeZone(),
        d = nowLocal().today;
      // A new zone moves every wall-clock time; a new day moves the window.
      const changed = z !== zone || d !== day;
      zone = z;
      day = d;
      scheduleRefresh(changed ? 0 : DEBOUNCE_MS);
    }),
  );
  scheduleRefresh(0);
  return () => {
    offStore();
    subs.forEach((s) => s.remove());
    if (timer) clearTimeout(timer);
    started = false;
  };
}

// For the settings screen: after changing remindBefore, morningSummary or hideOnLockScreen.
export const settingsChanged = () => scheduleRefresh(0);

// On sign-out or account deletion nothing of hers stays scheduled on the phone.
export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}
