# Testing

Five automated layers, from fastest to slowest, then a manual pass on a real phone for the
things no emulator can do.

| Layer | What it covers | Where |
| --- | --- | --- |
| Unit | Pure logic shared by app and server: `applyOps`, repeats, dates and replies (`core`), the notification and phone-calendar planners, sync conflict rules, analytics allow-list, billing webhook plan changes, voice helpers. Also `reference/core.test.js`, which checks the original prototype's core. | `tests/*.test.ts` (except below), `reference/core.test.js` |
| Database | The real migration in PGlite (Postgres in WASM) with stand-ins for Supabase roles and `auth`: row level security, grants, sync functions, usage limits. | `tests/db.test.ts` |
| Server handler | The `understand` handler with a fake Claude and a fake database: auth, consent, limits, timeouts, error codes, answer validation. Deno type-check of every Supabase function entry point. | `tests/understand.test.ts`, `deno check` |
| Evals | Without a key: `cases.json` is valid (schema, dates, expected ids exist) and the scorer works. With a key: the real model against every case, with pass rate and cost. | `evals/`, `tests/evals.test.ts` |
| E2E (Maestro) | The built app on an emulator/simulator, local-only (no Supabase), with the fake AI and transcript injection (`miagenda://?say=...`) instead of speech. | `.maestro/` |

## Unit, database, server handler

Node 26 runs the TypeScript tests directly (no build step).

```sh
npm ci
npm run typecheck
npm run lint
npm test                                   # all of tests/, including PGlite and the handler
node --test tests/db.test.ts               # one file
node reference/core.test.js
deno check --no-lock --no-config supabase/functions/*/index.ts
```

CI (`.github/workflows/ci.yml`) runs all of these on every push and pull request. It needs no
secrets.

## Evals

```sh
node evals/run.ts                          # no key: validates cases only, no model calls, free
ANTHROPIC_API_KEY=... npm run eval         # real run, costs money; see evals/README.md
```

In CI the real run is manual only: Actions > CI > Run workflow, tick "Run the real-model
eval". It runs only if the `ANTHROPIC_API_KEY` repository secret exists, and uploads
`evals/results/` as an artifact.

## E2E with Maestro

The flows expect a **local-only E2E build**: the `e2e` profile in `eas.json` sets
`EXPO_PUBLIC_E2E=1` and `EXPO_PUBLIC_FAKE_AI=1` and blanks the Supabase variables, so the app
opens straight on the agenda and no account or key is needed. Speech is replaced by
`miagenda://?say=<url-encoded text>`; the fake AI (`src/ai/fake.ts`) understands
`<day number> <task> [a las <h>]` and fails on anything that starts with `falla`.

| Flow | Checks |
| --- | --- |
| `agenda.yaml` | Launch, "Semana del ..." subtitle, mic button ("Hablar"), Semana/Mes toggle, next/previous/Hoy. |
| `voice-add-undo.yaml` | Injected sentence adds "Recoger lentes" at 3 p. m., dock shows "Listo." and "Anotado: ...", "Deshacer" removes it. |
| `voice-failure.yaml` | "falla ..." keeps "Tú: “...”", shows "Reintentar" and "Borrar", adds nothing; Borrar drops it. |
| `settings.yaml` | Opens "Ajustes", local-only notice, toggles "Leer respuestas en voz alta" and back, "Cerrar ajustes". |
| `mark-done.yaml` | Tapping the dot ("Hecho: <title>") marks it done ("Marcar pendiente: <title>"), "Deshacer" reverts. |

All texts come from `src/strings.ts`; if a string changes there, change the flow too.
Maestro `text` selectors are regular expressions matched against the whole text or
accessibility label, so `.` and `?` are escaped where they are literal.

### Locally

Install the Maestro CLI (https://docs.maestro.dev), start an Android emulator or iOS
simulator, install an E2E build, then:

```sh
# Build the E2E app on your machine (needs Android SDK / Xcode) ...
npx eas-cli@latest build --profile e2e --platform android --local
npx eas-cli@latest build --profile e2e --platform ios --local      # macOS only, simulator .app
# ... or in the cloud and install the result on the running emulator/simulator
npx eas-cli@latest build --profile e2e --platform android
npx eas-cli@latest build:run --profile e2e --platform android --latest

maestro test .maestro                      # all flows, in the order in .maestro/config.yaml
maestro test .maestro/voice-add-undo.yaml  # one flow
maestro test --include-tags smoke .maestro
```

A development build also works (`npx @expo/agent-cli dev --android` with
`EXPO_PUBLIC_FAKE_AI=1` in `.env.local` and no Supabase variables), because injection and the
fake AI are on in `__DEV__`. It seeds a demo week, which the flows ignore (they use their own
item names).

### On Expo Workflows

Per https://docs.expo.dev/eas/workflows/examples/e2e-tests.md: a `build` job with the `e2e`
profile, then a `maestro` job that takes its `build_id`. Add these files (not created here)
and link the GitHub repository in the Expo dashboard for the `pull_request` trigger.

```yaml
# .eas/workflows/e2e-android.yml
name: e2e-android
on:
  pull_request:
    branches: ['*']
jobs:
  build_android_e2e:
    type: build
    params:
      platform: android
      profile: e2e
  maestro_android:
    needs: [build_android_e2e]
    type: maestro
    params:
      build_id: ${{ needs.build_android_e2e.outputs.build_id }}
      flow_path: ['.maestro']
      retries: 1
```

```yaml
# .eas/workflows/e2e-ios.yml: same, with platform: ios and job names changed
```

```sh
npx eas-cli@latest workflow:run .eas/workflows/e2e-android.yml
npx eas-cli@latest workflow:run .eas/workflows/e2e-ios.yml
```

## Needs a real phone

Emulators cannot recognise real speech reliably, do not deliver notifications like a phone
in a pocket, and cannot sign in with Apple or buy subscriptions. Do this pass on one iPhone
and one Android phone (ideally an older, slower one) before each store release, with a
`preview` (or TestFlight / internal testing) build connected to the real server.

### Speech recognition
- [ ] First mic tap asks for microphone (and on iOS speech) permission with the Spanish texts; denying shows the "No tengo permiso..." message.
- [ ] A long sentence with pauses is not cut off; the second tap sends it.
- [ ] Dominican Spanish ("el 26 tengo dentista a las tres") is transcribed and added on the right day and time.
- [ ] Android phone without Google speech services shows the "unavailable" message.
- [ ] Airplane mode: shows the "sin internet" message, keeps the words, Reintentar works once back online.
- [ ] Incoming call / leaving the app while listening stops the mic and keeps the words.
- [ ] "Leer respuestas en voz alta" reads the reply; tapping the mic stops it.

### Notifications
- [ ] Turning on reminders in Ajustes asks for permission only then.
- [ ] A timed item fires at "avisarme antes" and at the time, with the phone locked and the app killed.
- [ ] Morning summary fires at the chosen hour with today's untimed items.
- [ ] "Hecho" action marks the item done without opening the app; "En 1 hora" snoozes.
- [ ] Tapping a notification opens the week of that day.
- [ ] "Ocultar detalles en la pantalla bloqueada" hides titles.
- [ ] Android 12+: exact alarm hint and "Permitir" open the right system screen; reminders arrive on time after allowing.
- [ ] After reboot (Android), pending reminders still fire.

### Phone calendar
- [ ] Turning it on asks for calendar permission and creates a separate "Mi Agenda" calendar.
- [ ] Adding, moving, repeating and deleting items updates the events (repeats up to 90 days ahead).
- [ ] Other calendars are untouched; turning it off (or signing out) removes the "Mi Agenda" calendar.

### Sign in (Apple / Google / email)
- [ ] Sign in with Apple on iPhone, including "Hide my email"; sign out and back in.
- [ ] Google sign-in on Android (and iOS if the URL scheme is configured).
- [ ] Email: sign up, 6-digit code, wrong code, resend, forgot password.
- [ ] Consent screen appears before the first understanding; "Ahora no" leaves the agenda usable.
- [ ] Two phones on one account sync; an offline change syncs when back online.
- [ ] "Descargar mis datos" exports; "Borrar mi cuenta" deletes and returns to welcome.

### Purchases
- [ ] Sandbox (App Store) and license tester (Google Play) purchase unlocks pro.
- [ ] Restore purchases on a fresh install.
- [ ] Cancel / expiry downgrades after the RevenueCat webhook arrives.
- [ ] Reaching the free limit shows the limit message, and the agenda still works.

## Changes needed elsewhere

These are outside the files this change could touch:

1. **`src/ai/understand.ts`: the fake AI only works in `__DEV__`.** The `e2e` profile is a
   release build, so `voice-add-undo`, `voice-failure` and `mark-done` will fail with
   "no está conectada al servidor" until the fake is also allowed in E2E builds, for example:
   `const FAKE = (__DEV__ || process.env.EXPO_PUBLIC_E2E === '1') && process.env.EXPO_PUBLIC_FAKE_AI === '1';`
   (Transcript injection in `src/app/index.tsx` already honours `EXPO_PUBLIC_E2E`.)
2. **`.gitignore`: add `google-service-account.json`.** `eas.json` `submit.production.android.serviceAccountKeyPath`
   points to `./google-service-account.json`, which is not ignored yet.
3. **`.eas/workflows/e2e-android.yml` and `e2e-ios.yml`**: add the Expo Workflows files shown
   above to run Maestro on Expo servers.
4. **`eas.json` placeholders**: replace `ascAppId` and `appleTeamId` before the first
   `eas submit`. Run `npx eas-cli@latest init` once to add the project id to the app config.
5. **Expo environment variables**: the `e2e` profile uses the `preview` environment and blanks
   `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` in its `env`. Check on the
   first E2E build that the app opens on the agenda (not on the welcome screen); if values
   from the `preview` environment on Expo servers win over the profile `env`, keep Supabase
   variables out of that environment or give `e2e` its own.
