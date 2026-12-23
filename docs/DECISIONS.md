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
