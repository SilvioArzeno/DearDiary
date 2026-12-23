# Decisions and deviations

Each entry: what, why, and where the brief or prototype said otherwise.

## Platform and tooling

- **Expo SDK 58.1.5** (npm `latest` on 2026-12-23; 59 is `next`). React Native 0.88, React 19.3, TypeScript 6.
- **Tests use Node's built-in runner** (`node --test`), which runs `.ts` files directly in Node 26. No Jest/Vitest dependency for pure logic.
- **One `core.ts` for app and server, no copy.** It lives at `supabase/functions/_shared/core.ts` (where the Supabase CLI bundles shared code from) and the app imports it through the `@core` path alias. It has no imports and uses no platform API, so Metro, Deno and Node all load the same file. No generated copy or drift check is needed.
- **`structuredClone` replaced by a JSON clone** in `core.ts`: items are plain JSON and Hermes support for `structuredClone` is not something to rely on.
- **Ids** get 8 random base-36 characters instead of the prototype's 3, because the same account now writes from several devices.
- **Swipe uses React Native's `PanResponder`**, not Gesture Handler (v3 changed its API and one horizontal swipe does not need it).
- **Web build is for design checks only.** `db.web.ts` keeps data in `localStorage`; the product targets iOS and Android.

## Behaviour

- **`norm()` folds `ñ` to `n`.** This is what the prototype does; it only affects loose matching (duplicates, fast path).
- **Prompt split for caching.** The prototype built one string. Now `RULES` is the system prompt (cacheable) and `buildContext()` produces the changing part (date table, agenda, conversation, transcript). The text is otherwise the prototype's.
- **`buildContext` takes the local date and time as strings** (`today`, `time`) instead of a `Date`, because it runs on the server in UTC; the phone sends its own local date and time.
- **RULES changed in two places:** "No puedes avisar…" became "No puedes llamar ni mandar mensajes" because the app now sends reminders; and a rule for reminders was added.
- **Reminder field `rem`:** `null` = default from settings (30 min before and at the time), `0` = only at the time, positive = minutes before (plus at the time), `-1` = no notification ("sin aviso").
- **Fast path** (no model call) for: "deshacer", and the exact forms "qué tengo / qué hay / qué me toca (para) hoy / mañana / esta semana" and "léeme (lo de) hoy / mañana / esta semana". Anything else goes to the model.
- **Wide screens (≥ 1000 px) hide the delete button until the item is tapped**, matching the prototype's hover behaviour on touch. Screen readers get delete as an accessibility action on the row.
- **Done dot keeps the prototype's 36 px column** and reaches the 44 pt minimum with `hitSlop`.
- **Settings icon** sits in the header bar after "Siguiente", where the prototype had its share button; the top right belongs to the branch.
- **Undo depth 30** (prototype's value; brief asks for at least 20).

## Voice

- **Library:** `expo-speech-recognition` 58.2.0 (matches SDK 58). Continuous mode on both systems; when a recognizer ends by itself (pause, ~1 min on iOS, Android segment limits, `no-speech`), it is restarted within 30 ms and the words are kept (`src/voice/recognizer.ts`).
- **Joining restarts:** `src/voice/join.ts` treats iOS results as the whole session and Android finals as new segments, and removes words an Android recognizer repeats at a join. A one-word overlap only counts for words of 5+ letters: dropping a real repeated short word is worse than showing it twice.
- **"Apagar"** (left, while listening) stops without sending and keeps the words. Then the dock offers **"Enviar"** and **"Borrar"**; a mic tap continues from the kept words. After a failed request it offers **"Reintentar"** and **"Borrar"**. One rule everywhere: what she said stays until it is sent successfully or she presses Borrar.
- **Screen readers:** with VoiceOver/TalkBack on, the recognizer starts 1.2 s after the tap so the reader's announcement is not transcribed, and the live transcript is hidden from the reader while listening.
- **Locale:** first of es-DO, es-US, es-MX, es-419, es-ES that the recognizer lists; on-device recognition when that locale is installed, otherwise the network recognizer; if on-device fails with `not-allowed`, it falls back to network silently. Android 12 and below cannot list locales: they are tried in order on `language-not-supported`.
- **Android without a recognizer:** `isRecognitionAvailable()` is checked before starting; the message tells her (or a family member) to install/enable Google speech services.
- **Fake server** for development: `EXPO_PUBLIC_FAKE_AI=1` (only in `__DEV__`). **Transcript injection** for tests: `miagenda://?say=…` works only in development builds or builds with `EXPO_PUBLIC_E2E=1`.

## Server (phase 3)

- **One schema migration**, row level security on every table. Clients can only
  update `profiles.name, time_zone, ai_consent_*, analytics` (column grants); plan
  fields are written only by the RevenueCat webhook via `apply_plan`, which ignores
  events older than the last one applied.
- **Items** are stored as `data jsonb` plus `u` (client change time) and `deleted`.
  `push_items` keeps the latest `u`; ties are broken by comparing the row text, so all
  phones converge on the same value. Rows stamped more than 10 minutes in the future
  are rejected and returned to the client.
- **Client merge:** instead of copying the server's tie-break into the app, the app
  pushes, then re-reads exactly the rows it pushed and accepts the server's version.
- **Limits** are one SQL function (`begin_request`) that locks her `usage_daily` row,
  so parallel requests queue and cannot pass the limit. A failed Claude call is
  refunded. The daily limit uses her local date; the server rejects a `today` more than
  one day from UTC, so changing the phone date cannot reset the limit.
- **Global spend cap** per UTC day in `usage_global`; when crossed, requests return
  `paused` and one `ai_global_cap_reached` event goes to PostHog.
- **The handler is a plain function** (`_shared/understand.ts`) with its database,
  Claude and PostHog calls passed in, so Node tests run it with fakes. The Deno entry
  is only wiring. Functions pass `deno check`.
- **Anthropic SDK pinned to 1.24.0 in the function**: 1.25.0 was younger than Deno's
  24-hour minimum dependency age when checked. Bump it later; the request shape is
  built in `claude.ts`, not by SDK helpers.
- **Account deletion** also asks RevenueCat and PostHog to delete their copies (when
  their keys are set) and revokes the Apple token, then deletes the auth user; all
  tables cascade. Each extra step is best effort and never blocks deletion.
- **No name from Google or email.** The profile name is saved only from Sign in with
  Apple's first sign-in, as the privacy policy says.
- **DB tests use PGlite** (Postgres in WASM) with stand-ins for Supabase's roles and
  `auth.uid()`. PGlite has one connection, so true parallel requests are not tested
  here; the row lock is standard Postgres behaviour and must be checked on the hosted
  database (`docs/SETUP.md` §9).

## Accounts and sync (phase 4)

- Session is stored in SecureStore, split into parts (values should stay small).
- When a different account signs in on the same phone, local data is wiped first.
- Without `EXPO_PUBLIC_SUPABASE_URL/ANON_KEY` the app is local-only: no sign-in
  screen, the agenda works, understanding says it is not connected.
- Google is offered only when its client ids are set; the Google config plugin is
  added only when the iOS URL scheme is set, so builds work without Google.
- Consent is checked in the app before calling the server (saves a request) and again
  on the server; refusing keeps the agenda usable.

## Notifications and calendar (phases 5–6)

- Built by the planners in `src/notify/plan.ts` and `src/calendar/plan.ts` (pure,
  tested) with native wiring next to them; details in `docs/NOTIFY-CALENDAR.md`.
- Refresh reschedules only what changed (ids include a hash); snoozes survive.
- Android: `USE_EXACT_ALARM` + `SCHEDULE_EXACT_ALARM`; the library falls back to
  inexact alarms when exact ones are not allowed.
- iOS calendar uses full access (write-only cannot update or delete our own events).
  Events live only in a dedicated "Mi Agenda" calendar and carry a marker in their
  notes; events without our marker are never touched.
- Morning summary can be turned off (empty time).

## Analytics (phase 7)

- Session replay is **off**: the SDK needs an extra native plugin for it, and App
  Store guideline 2.5.14 requires explicit consent and a visible indicator.
- Exceptions are captured with their messages blanked (they could quote her words).
- GeoIP off; touch and screen autocapture off (labels can be item titles).
- Nothing is sent before her analytics choice is read (`defaultOptIn: false`).
  Analytics stays on by default as the spec says; `docs/STORE.md` notes that EU/UK
  users normally need opt-in and suggests an onboarding question if launched there.

## Billing (phase 8)

- RevenueCat app user id = Supabase user id, so the webhook can map events.
- The paywall opens on the daily limit only when both the PostHog flag and the
  RevenueCat key are present. The server applies plan limits only when
  `app_config.paywall_enabled` is on; both switches must be flipped together.

## Onboarding and assets (phase 9)

- Onboarding after sign-in; the listen-on-open offer defaults to "no". E2E builds
  skip onboarding so Maestro flows start on the agenda.
- Icon and splash are rendered from the prototype's bougainvillea symbols with
  headless Chrome (`assets/source/`).
