# Setup: what you need to do by hand

Nothing below has been run. Everything here creates accounts or paid resources,
changes a live database, or publishes something, so it is yours to run. The order
matters roughly top to bottom. Values go in `.env` (public, `EXPO_PUBLIC_*`) or
Supabase secrets (server); see `.env.example`.

## 0. Local checks (free, safe)

```sh
npm ci
npm run typecheck && npm run lint && npm test
node reference/core.test.js
node evals/run.ts            # validates the eval cases; needs ANTHROPIC_API_KEY to run them
```

## 1. Supabase (auth, database, functions)

1. Create a project at supabase.com (choose a region near the Dominican Republic,
   e.g. us-east-1). Free tier is enough to start.
2. Link and push the schema:
   ```sh
   npx supabase@latest login
   npx supabase@latest link --project-ref <ref>
   npx supabase@latest db push          # applies supabase/migrations/*
   ```
3. Secrets for the functions:
   ```sh
   npx supabase@latest secrets set ANTHROPIC_API_KEY=... REVENUECAT_WEBHOOK_AUTH=<random> \
     POSTHOG_API_KEY=... POSTHOG_HOST=https://us.i.posthog.com \
     POSTHOG_PERSONAL_API_KEY=... POSTHOG_PROJECT_ID=... REVENUECAT_SECRET_KEY=... \
     APPLE_TEAM_ID=... APPLE_KEY_ID=... APPLE_BUNDLE_ID=com.monolabs.miagenda \
     APPLE_PRIVATE_KEY="$(cat AuthKey_XXXX.p8)"
   ```
4. Deploy functions:
   ```sh
   npx supabase@latest functions deploy understand
   npx supabase@latest functions deploy delete-account
   npx supabase@latest functions deploy apple-token
   npx supabase@latest functions deploy revenuecat-webhook --no-verify-jwt
   ```
5. Dashboard → Authentication:
   - **Email:** confirm email on. Email template "Confirm signup" must show the code:
     `Tu código para Mi Agenda es: {{ .Token }}` (Spanish). Set up custom SMTP before
     launch; the built-in sender is rate limited.
   - **Apple:** enable; Client IDs = `com.monolabs.miagenda`.
   - **Google:** enable; Client IDs = the web client id and the iOS client id
     (comma separated). Turn on "Skip nonce check" (needed for Google on iOS).
   - Minimum password length 6.
6. Dashboard → Database → `app_config` (one row): check limits (40/day while the
   paywall is off; free 10 / pro 100 when on), `global_daily_cap_usd` (default $20),
   prices, `min_app_version`, `model`, `effort`.
7. Put the project URL and **anon** key in `.env` / EAS environment variables.
   Never the service-role key.

## 2. Anthropic

Create an API key for the server only (Console → API keys), set a monthly spend
limit on the workspace, and set it as the `ANTHROPIC_API_KEY` secret above. To run
the evals on your machine: `ant auth login` (or set `ANTHROPIC_API_KEY`), then
`npm run eval`. A full run is ~105 requests on Claude Haiku 5.5 (cents).

## 3. Apple

1. Apple Developer: App ID `com.monolabs.miagenda` with **Sign in with Apple**.
2. Keys → new key with Sign in with Apple → download the `.p8` (used for
   token revocation on account deletion) → `APPLE_KEY_ID`, `APPLE_TEAM_ID`.
3. App Store Connect: create the app, then two auto-renewing subscriptions in one
   group (monthly, yearly) for RevenueCat, even if the paywall stays off.
4. Fill App Privacy, age rating and review notes from `docs/STORE.md`.

## 4. Google

1. Google Cloud console: OAuth consent screen; OAuth clients: **Web** (its id is
   `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`), **iOS** (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`,
   and its reversed id is `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`), **Android** (package
   `com.monolabs.miagenda` + the SHA-1 of the EAS and Play signing keys:
   `npx eas-cli@latest credentials`).
2. Play Console: create the app; Data safety, content rating, exact alarm
   declaration (calendar app) and account deletion URL from `docs/STORE.md`.
   Subscriptions monthly/yearly for RevenueCat. Service account JSON for
   `eas submit` saved as `google-service-account.json` (gitignored).

## 5. RevenueCat

Project with iOS and Android apps; entitlement `pro`; offering `default` with
`$rc_monthly` and `$rc_annual` packages. Public SDK keys →
`EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `_ANDROID_KEY`. Secret key →
`REVENUECAT_SECRET_KEY`. Webhook: URL
`https://<ref>.supabase.co/functions/v1/revenuecat-webhook`, Authorization header =
`REVENUECAT_WEBHOOK_AUTH`. Integrations → PostHog (same user id).

## 6. PostHog

Project (US or EU cloud) → project API key → `EXPO_PUBLIC_POSTHOG_KEY` and
`POSTHOG_API_KEY`. Settings and dashboards: `docs/POSTHOG.md`. Create the
`paywall_enabled` flag (off). To turn the paywall on later, turn on the flag **and**
`app_config.paywall_enabled`.

## 7. Legal pages

Have a lawyer review `docs/legal/*.md` (they are drafts), fill the placeholders,
host the three HTML pages, and replace the `monolabs.example` URLs in
`src/config.ts` (`LEGAL`).

## 8. Builds (EAS)

```sh
npx eas-cli@latest login
npx eas-cli@latest init                         # adds the project id
npx eas-cli@latest env:create ...               # the EXPO_PUBLIC_* values, per environment
npx eas-cli@latest build --profile development --platform all   # dev client for testing on phones
npx eas-cli@latest build --profile e2e --platform android        # Maestro, see docs/TESTING.md
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --profile production --platform ios     # only when ready
```

Replace the `ascAppId`/`appleTeamId` placeholders in `eas.json` first.

## 9. Before first release

- Run the eval with the real key; look at wrong-date count (must be 0) and accuracy
  by category (`evals/README.md`).
- Go through the real-phone checklist in `docs/TESTING.md`.
- Test row-level security and limits against the hosted project (same checks as
  `tests/db.test.ts`, but on the real database): two test accounts, parallel requests.
