# Mi Agenda: build plan

The prototype in `reference/index.html` is the spec for look and behaviour. This plan follows section 14 of the brief; each phase ends with a commit.

## Architecture in one paragraph

Expo SDK 58 app (Expo Router, TypeScript strict). The agenda lives in SQLite on the phone (`src/data/db.ts`) and in memory (`src/data/store.ts`); every change goes through `applyOps` from `core.ts`, is written locally first, and is announced to listeners that sync to Supabase, plan local notifications and write phone calendar events. Voice uses the phone's recognizer (`expo-speech-recognition`); the transcript goes to the `understand` Edge Function, which builds the prompt, calls Claude Haiku 5.5 with structured output, and returns validated ops. `core.ts` is one file shared by the app and the server.

## Phases

1. **Foundation.** Expo project, tokens, fonts, `core.ts` + tests, SQLite store, week and month views, branch SVG, dock; seeded data in development only. Screenshot comparison with the prototype.
2. **Voice.** State machine `off → listening → thinking → (speaking) → off`; one tap on, one tap sends; silent restarts that keep the transcript; interruptions keep words; fake `understand` client for development; Retry on failure; fast path for undo and "qué tengo hoy/mañana/esta semana".
3. **Server.** Supabase migrations (profiles, items, usage_daily, app_config, RLS), `understand` function (auth, consent, atomic limits, Haiku 5.5 structured output, one retry, caching, 30 s timeout, token/cost recording, no content logs), evaluation set and runner.
4. **Accounts.** Apple / Google native sign-in with `signInWithIdToken`, email + 6-digit code, password reset/change, consent screen, sync (push, pull since cursor, latest wins), export, delete account (with Apple revocation), sign out.
5. **Notifications.** Local only, nearest 60, per-occurrence for series, actions "Hecho" / "En 1 hora", morning summary, Android channels and exact alarms with fallback.
6. **Phone calendar.** Dedicated "Mi Agenda" calendar, one-way, item+date → event map, 90-day window for series.
7. **PostHog.** One typed `track()` with an allowlist, replay masked behind a flag, server `$ai_generation` in privacy mode, dashboard definitions.
8. **RevenueCat.** `pro` entitlement, paywall behind `paywall_enabled` (off by default), server limits by plan.
9. **Polish.** Accessibility pass, onboarding, icon and splash from the branch, store texts and legal drafts.
10. **Review.** Run everything, compare screenshots, write the final report.

## What cannot be verified here

No Mac, no phones attached, no Supabase/Anthropic/PostHog/RevenueCat credentials in this environment. Native behaviour (speech recognizers, notifications, calendar, sign-in sheets, purchases) is type-checked and unit-tested where the logic is pure, and listed in the final report as "needs a real phone".
