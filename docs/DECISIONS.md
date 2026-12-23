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
