# Notifications and phone calendar

What was built for PLAN steps 5 and 6, and what has to be applied by hand (config, strings, wiring).

## Files

| File | What it is |
| --- | --- |
| `src/notify/plan.ts` | Pure. `planNotifications(items, {today, time}, {remindBefore, morningSummary, hideOnLockScreen}, max = 60)` returns the next ≤ 60 notifications sorted by time. Tested in `tests/notify.test.ts`. |
| `src/notify/index.ts` | Native. Permission, Android channels, iOS/Android category with actions, scheduling, tap/action handling, background tasks. |
| `src/calendar/plan.ts` | Pure. `planEvents`, `diffEvents`, `reconcile`, `parseMarker`. Tested in `tests/calendar.test.ts`. |
| `src/calendar/index.ts` | Native. Permission, the "Mi Agenda" calendar, `syncCalendar`, `removeAppCalendar`, `startCalendar`. |

## Notification rules (plan.ts)

- Timed occurrence: a **before** notification at `time − (rem ?? remindBefore)` when that is > 0 and still in the future, plus an **at** notification at the time. `rem === 0`: only **at**. `rem === -1`: nothing. A `rem` of a day or more fires on an earlier date; the body then says "Mañana a las…" or "El martes 5 de enero a las…".
- Skipped: deleted items, `ex` dates, done occurrences (`doneOn` for series, `done` for one-offs), anything whose fire time is not after now.
- Untimed items: one **summary** per day at `morningSummary`, only for days with at least one pending untimed item. It lists up to five titles ("Tienes 7 pendientes: A, B, C, D, E y 2 más.").
- `hideOnLockScreen`: title "Recordatorio", body "Tienes algo a las 3:00 p. m." / "Tienes 2 pendientes para hoy.". The item text appears nowhere. (Android channels also use `lockscreenVisibility: PRIVATE`.)
- Window: scanned in 31-day chunks from today until the first 60 are certain, at most 400 days ahead.
- Keys: `${itemId}|${day}|before`, `${itemId}|${day}|at`, `summary|${day}`. `data` is `{itemId, day, kind}` (`itemId` is `''` for summaries).
- Dates and times are local wall-clock strings; the native side builds `new Date(y, m, d, hh, mm)`. A 9:00 reminder stays 9:00 across DST. A time that does not exist on a spring-forward day (e.g. 2:30) is moved forward by the JS `Date` constructor (to 3:30).

## Native notifications (index.ts)

- **Refresh** (`refreshNotifications()`): plans with the current store and settings, then makes the OS's pending list equal to the plan. Each identifier is `key#hash(date, time, title, body, category, time zone)`, so only notifications that changed are cancelled and scheduled again (same result as cancel-all + reschedule, with fewer native calls). Calls are serialized; a call during a run causes one more run.
- **When**: `startNotifications()` subscribes to `store.onChange` (800 ms debounce, which covers local edits and sync merges), runs on start, and on every `AppState` → `active` (immediately if the day or the time zone from `expo-localization` `getCalendars()[0].timeZone` changed). Also `settingsChanged()` for the settings screen, and an optional `expo-background-task` task (`miagenda-refresh`, about every 12 h) that keeps the 60-notification window moving if she doesn't open the app. Nothing depends on it.
- **Channels (Android)**: `reminders` (HIGH, "Avisos") and `summary` (DEFAULT, "Resumen de la mañana"). They are created before the Android 13 permission prompt.
- **Category** `item` with actions `done` ("Hecho") and `snooze` ("En 1 hora"), both `opensAppToForeground: false`. The summary uses category `summary` with no actions.
  - Android: when the app is in the background or not running, a `expo-notifications` background task (`miagenda-notification-response`, defined at module scope, registered with `Notifications.registerTaskAsync`) receives the action. In the foreground the response listener does it.
  - iOS: the response listener handles the action while the app is in memory. Per the docs, if the app was killed, listeners are not called for a non-foreground action. `startNotifications()` also handles `getLastNotificationResponse()` at start (de-duplicated through kv `notify.handled`). **Verify on an iPhone** (see below). If it is unreliable, the fallback is `opensAppToForeground: true` for "Hecho" only.
- **Tap**: `track('notification_opened', {kind})`, then `onOpenDay(cb)` listeners get the day. A tap that cold-starts the app is kept until the first listener subscribes.
- **"Hecho"**: `store.run([{op:'done', id, on: day, done: true}], 'notification', today)` (loads settings and store first when the app starts headless), dismisses the notification, refreshes. Tracks `notification_action {action:'done'}`.
- **"En 1 hora"**: schedules a copy 60 minutes later with id `snooze|<itemId>|<day>` (a second snooze replaces the first; at most 4 pending). Snoozes are not in the plan; refresh never cancels them and plans `60 − snoozes` so iOS's 64 limit holds. Tracks `notification_action {action:'snooze'}`.
- **Permission**: `askNotificationPermission()` returns `granted` and tracks `permission_result {type:'notifications'}`. The caller shows the explaining sentence first and stores `notificationsAsked`.

### Android exact alarms

Checked in the installed `expo-notifications` 58.1.12 native code (`ExpoSchedulingDelegate.setupAlarm`): a date trigger uses `AlarmManager.setExactAndAllowWhileIdle()` when `canScheduleExactAlarms()` is true, and falls back to the inexact `setAndAllowWhileIdle()` when it is false. So without the permission reminders still arrive, possibly minutes late; nothing crashes.

- Android 12 (API 31–32): `SCHEDULE_EXACT_ALARM` is granted at install but can be revoked.
- Android 13+ (API 33+): `USE_EXACT_ALARM` is granted without a prompt and cannot be revoked. Google Play only accepts it for apps whose core function is an alarm clock, timer or **calendar** (Play "exact alarm" policy, declared in the Play Console permission form). A voice agenda whose main job is reminding her of appointments fits "calendar app".
- Android 14+: `SCHEDULE_EXACT_ALARM` is denied by default for new installs.

Choice: declare **both**. `USE_EXACT_ALARM` covers API 33+; `SCHEDULE_EXACT_ALARM` covers API 31–32 and is what `requestExactAlarmPermissionsAsync()` needs. If Play rejects `USE_EXACT_ALARM`, remove it: the app then uses the fallback below.

Fallback (implemented): `exactAlarmsAllowed()` and `askExactAlarms()` (opens the system screen, tracks `permission_result {type:'exact_alarm'}`, and re-schedules everything with `force` once granted, because alarms set while denied stay inexact). If `exactAlarmsAllowed()` is false, the settings screen can show a line such as "Para que los avisos lleguen a la hora exacta, permite «Alarmas y recordatorios»" with a button that calls `askExactAlarms()`. Without it, reminders are inexact but still delivered.

`delivery: 'alarmClock'` is not used: it shows an alarm icon in the status bar until each notification fires.

## Phone calendar

- **Permission: full access, not write-only.** `requestCalendarPermissions()` with `writeOnly` false. The docs for `expo-calendar` 58 say write-only access (iOS 17+) "does not grant permission to create, update, or delete calendars" and cannot read events back (`listEvents`, `getCalendars` need full access). We must create our own calendar, then update and delete the events we wrote, so full access is required. The iOS text is `PERMISSIONS.calendar`, which already says the app only uses its own calendar.
- **Our calendar**: title/name "Mi Agenda", color `#cf1759`. Android: a local account (`isLocalAccount: true`, type `LOCAL`), owner access. iOS: created in the default calendar's source (usually iCloud), or in the local source if that fails. Its id is kept in kv `calendar.id`. The app writes only there and only reads its metadata from `getCalendars()` to find it by name. Every update or delete first checks the event's `calendarId` is ours.
- **Events**: one per item and date (series: one per occurrence for 90 days, no native recurrence), title = item text, start = local date+time, 60 minutes, time zone from `expo-localization`, `alarms: []` (no calendar alerts, the app notifies), notes "Creado por Mi Agenda. Los cambios se hacen en la app.\nmiagenda:<itemId>|<day>".
- **Decisions**: untimed items get no event. A **done occurrence removes its event** (the calendar shows what is pending; marking it pending again writes it back). Events on days before today are history: never rewritten or removed. Map rows older than 60 days are forgotten (events stay).
- **Sync** (`syncCalendar({full})`): `planEvents` → `diffEvents(desired, calRows(), today)` → create / update / remove, with `calPut` / `calDelete`. `sig` is the JSON of title, date, time, length and notes, so unchanged events are never rewritten. An event she deleted in the calendar app is written again (update finds nothing → create). Tracks `calendar_event_synced {count}` when something changed.
- **No duplicates** (reinstall, new sign-in, two phones): when kv `calendar.id` is missing or does not open (after install, or after sign-out, which wipes kv and `cal`), the app looks for an existing "Mi Agenda" calendar and reuses it. In that case and on each "full" sync (start, and app open if the last full one was more than 6 h ago), it lists our calendar's events for today−1…today+91 and runs `reconcile`: events with our marker are adopted for their `item|day`; if two carry the same key (two iPhones writing to the same iCloud calendar, or a crash between create and `calPut`) the oldest by creation date is kept and the others are deleted, so both phones choose the same one; marked events no longer wanted are deleted; rows whose event is gone are dropped and recreated. **Events without our marker are left alone** (unlike "delete unmatched": the app never wrote them, so they must be hers, added to that calendar by hand).
- `startCalendar()`: debounced sync (1.5 s) on `store.onChange`, a full sync at start, and a sync on every app open, which also moves the 90-day window.
- `removeAppCalendar()`: deletes the "Mi Agenda" calendar (only if it matches our name and is modifiable), clears `cal` rows and kv `calendar.id`. Call it when she turns the setting off.

## app.config.ts changes

Add to `plugins` (after `'expo-localization'`):

```ts
[
  'expo-notifications',
  {
    color: '#cf1759',
    // icon: './assets/images/notification-icon.png', // 96×96 white on transparent, if you add one
    enableRemoteNotifications: false, // local notifications only: no APNs entitlement
  },
],
[
  'expo-calendar',
  {
    calendarPermission: PERMISSIONS.calendar, // NSCalendarsUsageDescription + NSCalendarsFullAccessUsageDescription
    remindersPermission: PERMISSIONS.calendar, // the plugin always writes NSRemindersUsageDescription; reminders are never requested
  },
],
'expo-task-manager',
'expo-background-task', // iOS: adds UIBackgroundModes "processing" and the BGTask identifier
```

Add Android permissions (the calendar plugin adds `READ_CALENDAR` / `WRITE_CALENDAR`, the notifications library adds `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`):

```ts
android: {
  // ...
  permissions: ['android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.USE_EXACT_ALARM'],
},
```

For the Play Console: fill the exact alarm declaration ("calendar" category) for `USE_EXACT_ALARM`.

## Strings to move into `src/strings.ts`

Currently in `NOTIFY_TEXT` (`src/notify/plan.ts`) and `CALENDAR_TEXT` (`src/calendar/plan.ts`). `plan.ts` must stay importable by Node, so either keep these objects there and re-export them from `strings.ts`, or move them and have `strings.ts` stay free of React Native imports (it is now).

```ts
// Notifications
notifAppTitle: 'Mi Agenda',
notifHiddenTitle: 'Recordatorio',
notifSummaryTitle: 'Para hoy',
notifAt: (h: string) => `Ahora, a las ${hora(h)}`,
notifTodayAt: (h: string) => `Hoy a las ${hora(h)}`,
notifTomorrowAt: (h: string) => `Mañana a las ${hora(h)}`,
notifDayAt: (day: string, h: string) => `El ${largo(day)} a las ${hora(h)}`,
notifHiddenAt: (h: string) => `Tienes algo a las ${hora(h)}`,
notifHiddenTomorrowAt: (h: string) => `Tienes algo mañana a las ${hora(h)}`,
notifHiddenDayAt: (day: string, h: string) => `Tienes algo el ${largo(day)} a las ${hora(h)}`,
notifSummary: (n: number, list: string) => `Tienes ${n} ${n === 1 ? 'pendiente' : 'pendientes'}: ${list}.`,
notifSummaryHidden: (n: number) => `Tienes ${n} ${n === 1 ? 'pendiente' : 'pendientes'} para hoy.`,
notifAndMore: (n: number) => `y ${n} más`,
notifDone: 'Hecho',
notifSnooze: 'En 1 hora',
channelReminders: 'Avisos',
channelSummary: 'Resumen de la mañana',
// Phone calendar
calendarName: 'Mi Agenda',
calendarNotes: 'Creado por Mi Agenda. Los cambios se hacen en la app.',
// Suggested for the settings screen (not used by these modules)
exactAlarmHint: 'Para que los avisos lleguen a la hora exacta, permite «Alarmas y recordatorios».',
exactAlarmButton: 'Permitir',
```

Tests assert these exact texts; update `tests/notify.test.ts` if you change them.

## Wiring

`src/app/_layout.tsx`:

```ts
import { startNotifications } from '@/notify';   // module scope: defines the background tasks
import { startCalendar } from '@/calendar';

useEffect(() => {
  let stops: (() => void)[] = [];
  loadSettings()
    .then(store.load)
    .then(seedIfEmpty)
    .then(() => {
      stops = [startNotifications(), startCalendar()];
    });
  return () => stops.forEach((f) => f());
}, []);
```

The `@/notify` import must stay at module scope of a file loaded on every start (the layout is), so `TaskManager.defineTask` runs before a headless start.

`src/app/index.tsx` (open the day of a tapped notification):

```ts
import { onOpenDay } from '@/notify';

useEffect(
  () =>
    onOpenDay((k) => {
      setCur(k);
      setMonth(false);
    }),
  [],
);
```

Onboarding / settings:

- Notifications step: show the explaining sentence, then `const ok = await askNotificationPermission(); await setSettings({ notificationsAsked: true });`.
- Settings, after changing `remindBefore`, `morningSummary` or `hideOnLockScreen`: `settingsChanged()` from `@/notify`.
- Calendar switch on: `if (await askCalendarPermission()) { await setSettings({ calendar: true, calendarAsked: true }); calendarTurnedOn(); } else setSettings({ calendarAsked: true })`. Off: `await setSettings({ calendar: false }); await removeAppCalendar();`.
- Android only, optional: if `!(await exactAlarmsAllowed())`, show the exact-alarm line and call `askExactAlarms()`.
- Sync (`src/data/sync`): nothing to add; `store.mergeRemote` fires `onChange`, which refreshes both.
- Sign out: `db.wipe()` clears kv and `cal`. Also call `Notifications.cancelAllScheduledNotificationsAsync()` and, if `settings().calendar`, `removeAppCalendar()` before the wipe so nothing of hers stays on the phone.

## Needs a real phone

- Notifications fire at the right local time, on both Android (exact and with exact alarms denied) and iOS; the summary at `morningSummary`.
- "Hecho" and "En 1 hora" from the lock screen and the shade with the app in the background **and killed**, on both platforms (iOS killed state is the open question above). Check the item shows as done on next open and the "at" notification is gone after "Hecho" on a "before".
- Tap on a notification with the app killed opens the right day.
- Time zone change (Settings → Date & Time) followed by opening the app moves the notifications.
- DST: a reminder on the change day.
- Reboot: scheduled notifications survive (Android restores them via `RECEIVE_BOOT_COMPLETED`).
- iOS: the 64-pending limit with many items plus snoozes.
- Hide on lock screen: nothing private on the lock screen (Android channel `PRIVATE` + generic texts).
- Calendar: the "Mi Agenda" calendar appears in Google Calendar / Samsung Calendar / iOS Calendar with color `#cf1759`; events have no alerts; editing an item updates its event; deleting an event by hand brings it back on the next sync; reinstall and sign-in again give no duplicates; two iPhones on the same iCloud converge to one event per occurrence; turning the setting off removes the calendar.
- iOS: full-access prompt shows `PERMISSIONS.calendar`; behaviour if she grants only write-only access from Settings (the app then does nothing: `getCalendarPermissions()` is not granted).
- `expo-background-task` runs at all (it is best-effort).
