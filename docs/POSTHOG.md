# PostHog

Product analytics, error tracking and feature flags. Code: `src/analytics/`.

## The privacy rule, and how the code keeps it

**Never sent:** item titles, transcripts, prompts, replies, names, emails.

1. `track()` is the only way the app sends an event. It drops any event or property
   not in `src/analytics/events.ts`. Every allowed property is a number, a boolean or a
   value from a fixed list: there is no free-text property (a test checks this).
2. `scrub()` (`src/analytics/scrub.ts`) runs as PostHog's `before_send` on everything,
   including PostHog's own events. It drops anything not allowed and blanks exception
   messages, keeping only the error type and stack.
3. Turned off in the client: GeoIP (no city/country), touch and screen autocapture
   (labels can be item titles), session replay.
4. People are identified by the Supabase user id only. `posthog.reset()` on sign-out.
5. Nothing is sent until her analytics choice is read (`defaultOptIn: false`); turning
   "Ayudar a mejorar la app" off opts out immediately.
6. Server events (`$ai_generation`, `ai_global_cap_reached`) carry tokens, cost,
   latency and model only: no input or output (`supabase/functions/_shared/understand.ts`).

## Project settings to set in PostHog (by hand)

- Project settings → **Discard client IP data**: on.
- Session replay: leave **off**. If it is ever turned on, it needs
  `@posthog/react-native-plugin`, masking of all text, inputs and images, and explicit
  consent with a visible indicator (App Store guideline 2.5.14). See `docs/STORE.md`.
- Data retention: the shortest plan option that still covers the dashboards (12 months).
- Person profiles: identified only (set in code).

## Feature flags

| Flag | Default when missing or offline | Used by |
| --- | --- | --- |
| `paywall_enabled` | off | `useFlag('paywall_enabled')` in the app. The server's own switch is `app_config.paywall_enabled`; set both together. |

## Events

| Event | Properties | Question it answers |
| --- | --- | --- |
| `app_opened` | cold, ms_to_agenda | How fast does the agenda appear? |
| `onboarding_step` | step, skipped | Where do people drop out of onboarding? |
| `sign_up` / `sign_in` | method | Which sign-in methods are used? |
| `ai_consent` | accepted | How many refuse Claude? |
| `account_deleted` | | Churn by deletion |
| `screen_viewed` | screen | Which screens are used |
| `voice_started` | source (tap, app_open) | How often is voice used, and is "listen on open" used? |
| `voice_sent` | seconds, words, restarts | How long do people talk; do recognizer restarts happen? |
| `voice_interrupted` / `voice_failed` | reason | What breaks voice (calls, permissions, offline, limits) |
| `voice_retry` | | How often "Reintentar" is needed |
| `ai_result` | added, updated, done, deleted, duplicates, rejected, asked, latency_ms | Understanding quality and speed in the field |
| `fast_path_used` | kind | How much traffic skips Claude |
| `limit_reached` | | Is the daily limit too low? |
| `undo_used` | seconds, source | Undo soon after voice = a misunderstanding |
| `correction_soon_after` | seconds | She fixed something the voice did within 2 minutes |
| `item_added` / `item_updated` / `item_done` / `item_deleted` | source, has_time, repeats, days_ahead (+ which fields changed) | How the agenda is used, by voice vs touch |
| `permission_result` | type, granted | Permission refusal rates |
| `notification_opened` / `notification_action` | kind / action | Are reminders useful? |
| `calendar_event_synced` | count | Is the phone calendar used? |
| `sync_failed` | stage | Sync health |
| `paywall_shown` / `paywall_closed` / `purchase_started` / `purchase_failed` | reason, purchased, period, cancelled | Conversion, once the paywall is on |
| `$ai_generation` (server) | model, tokens, cost, latency, error | Cost per request and per person |
| `ai_global_cap_reached` (server) | | The daily spend cap was hit; requests are paused |
| `$exception` | type and stack only | Crashes and errors |

RevenueCat also sends revenue events to PostHog server-side once its PostHog
integration is set up (RevenueCat dashboard → Integrations → PostHog), using the same
user id.

## Dashboards to build

1. **Voice health:** `voice_sent` per day; `voice_failed` by reason; `voice_retry` rate;
   median `ai_result.latency_ms`; share of `ai_result` with `asked`.
2. **Understanding quality:** `undo_used` with `seconds < 60` per 100 `ai_result`;
   `correction_soon_after` per 100 `ai_result`; `ai_result.rejected > 0` rate.
3. **Cost:** sum of `$ai_generation.$ai_total_cost_usd` per day and per person
   (p50/p95); `limit_reached` count; alert on `ai_global_cap_reached`.
4. **Activation:** funnel `onboarding_step` → `ai_consent accepted` → first
   `voice_sent` → first `item_added`; day-7 and day-30 retention on `voice_sent`.
5. **Reminders:** `notification_opened` and `notification_action` per 100 timed
   `item_added`; `permission_result` (notifications, calendar) granted rate.

## Alerts

- `ai_global_cap_reached`: any occurrence → email/Slack.
- `$exception` count above its normal daily level.
- `sync_failed` above 5% of `app_opened`.
