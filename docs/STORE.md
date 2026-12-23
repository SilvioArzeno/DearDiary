# Store submission checklist: Mi Agenda

App: **Mi Agenda** · iOS bundle ID / Android package `com.monolabs.miagenda` · publisher **Monolabs** · Expo SDK 58.
Prepared 2026-12-23. Rules were checked against the official pages linked below on that date. Rules change often: re-check every link before each submission.

Legal drafts (Spanish, **need a lawyer's review**): `docs/legal/privacidad.md|.html`, `docs/legal/terminos.md|.html`, `docs/legal/borrar-cuenta.html`. Host the three HTML files at the URLs in `src/config.ts` (`LEGAL`), which are still placeholders (`monolabs.example`). Apple 2.1(a) rejects placeholder URLs; Google requires a public, non-geofenced, non-PDF privacy policy URL.

Legend: **[ ]** to do · **⚠** risk or open decision · **?** could not fully verify / recently changed.

---

## 0. Findings that may affect the product (read first)

1. **⚠ Session replay vs Apple 2.5.14.** Apple 2.5.14: "Apps must request explicit user consent and provide a clear visual and/or audible indication when recording, logging, or otherwise making a record of user activity. This includes any use of the device camera, microphone, screen recordings, or other user inputs." PostHog session replay is a screen recording, even when masked. Safest: keep replay **off on iOS** (or only after an explicit opt-in, with a visible indicator). It is already behind a flag (PLAN.md step 7); keep the flag off for the review build.
2. **⚠ Analytics consent.** Apple 5.1.1(ii): "Apps that collect user or usage data must secure user consent for the collection, even if such data is considered to be anonymous". `profiles.analytics` defaults to `true` (opt-out). In the EU/UK, non-essential analytics normally needs opt-in consent. Recommendation: ask once during onboarding (a clear yes/no screen; "Acepto" is not pre-selected), at least for EU/UK users, and keep the Settings switch. The privacy policy has a placeholder for whichever you choose.
3. **⚠ Name from Google.** The facts say the name is stored only if Apple gives it. But `handle_new_user()` in `supabase/migrations/20261223000000_init.sql` copies `full_name`/`name` from `raw_user_meta_data`, which Google sign-in also fills. Supabase Auth also keeps the Google identity data (name, avatar URL, email) in `auth.users` / `auth.identities` no matter what. Either change the trigger to store only Apple's name, or change the privacy policy (marked with `[EQUIPO: …]`) and declare Name on Android too. The tables below already declare Name on both platforms, which is the safe choice.
4. **⚠ Deleting data at processors.** Google's account deletion policy says to delete data on your servers and **ask third-party providers to delete their copies**. Today, account deletion removes Supabase data and the auth user and revokes the Apple token. Recommendation: in the `delete-account` function, also delete the PostHog person (PostHog persons API, which can also delete events and recordings) and the RevenueCat customer (REST API `DELETE /subscribers/{app_user_id}`). Then replace the `[CONFIRMAR …]` placeholders in the legal texts. Keep store transaction records only where the law requires.
5. **⚠ PostHog GeoIP = coarse location.** By default PostHog adds city/country from the IP address. That is "Coarse Location" for Apple and "Approximate location" for Google. Either disable it (`$geoip_disable` / turn off the GeoIP transformation in the PostHog project) or declare it. The tables below assume it is **disabled**.
6. **⚠ Login required (Apple 5.1.1(v)).** "If your app doesn't include significant account-based features, let people use it without a login." An agenda kept on the phone could be seen as not needing an account. Our reasons: the AI service is per-user (consent record, daily limits, cost control), multi-device sync, and subscriptions. Say this clearly in the review notes. If rejected, the fallback is a local-only mode (touch only, no AI, no sync) without an account.
7. **⚠ Paywall behind a remote flag (Apple 2.5.19 / 2.1(b) / 2.3.1(a)).** "Don't include any hidden, dormant, or undocumented features". IAPs configured in App Store Connect must be "visible to the reviewer and functional". If the subscription products are submitted with this version, turn `paywall_enabled` on for the review account (PostHog flag targeted at the demo user, plus `app_config` for the server) and describe it in the review notes. If they are not, don't attach the IAPs to this version, and submit them with the version that turns the paywall on. Don't switch a paywall on later without App Review having seen it.
8. **⚠ Subscription management in the app.** Google Play requires an "easy-to-use, online method to cancel the subscription" from account settings. Apple recommends `showManageSubscriptions`. Add a "Administrar suscripción" row in Ajustes when the user is Pro (RevenueCat `managementURL`, or the store links below). When deleting the account with an active subscription, Apple asks you to tell the user that "billing will continue through Apple" and to offer the manage-subscription link first.
9. **? Exact alarms on Android.** `USE_EXACT_ALARM` is for apps whose core function is an alarm/timer or "a calendar app that shows event notifications". It requires a Play Console declaration, and Play reviews it. Mi Agenda is an agenda with reminders, so it should qualify, but approval is not guaranteed. Have a `SCHEDULE_EXACT_ALARM` fallback ready (see §5).
10. **? Google Play AI-Generated Content policy.** It covers "text-to-text AI chatbot apps, in which the AI generated chatbot interaction is a central feature". It excludes "productivity apps that use AI to enhance an existing feature". Mi Agenda is closer to the second group, but it does show AI-written replies. A cheap safeguard: a "Reportar una respuesta" action, or a "Contáctanos" link next to replies.
11. **iOS calendar access level.** iOS 17+ offers write-only calendar access. The app creates its own calendar and must update and delete its own events, so it needs **full access** (`NSCalendarsFullAccessUsageDescription`). Explain this in the review notes, because Apple 5.1.1(iii) prefers minimal access.
12. **Anthropic retention.** Anthropic's commercial policy deletes API inputs and outputs "within 30 days", with longer retention for Usage Policy flags (up to 2 years) or legal reasons. So the AI text counts as **collected** (retained by a partner) on both store forms, even though our server keeps nothing. If you get a Zero Data Retention agreement, update the legal texts.

---

## 1. Login services: Apple Guideline 4.8

- Source: <https://developer.apple.com/app-store/review/guidelines/#login-services>
- Rule: apps that use a third-party or social login (Google Sign-In is named) for the primary account "must also offer as an equivalent option another login service" that limits data to name and email, lets users keep their email private, and does not collect interactions for advertising without consent. Sign in with Apple meets this.
- [x] iOS offers Sign in with Apple next to Google and email. Give it at least the same prominence as Google.
- [ ] Use Apple's button style (Human Interface Guidelines, Sign in with Apple): <https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple>
- Android: Sign in with Apple is not required.

## 2. Account deletion

### Apple 5.1.1(v)
- Guideline: <https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage>
- Details: <https://developer.apple.com/support/offering-account-deletion-in-your-app/>
- [x] Deletion starts **inside the app** (Ajustes → Borrar mi cuenta). It deletes the whole account record and its data, not just deactivation.
- [x] Sign in with Apple: revoke tokens with the REST API <https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens> (the server-side refresh token exists only for this).
- [ ] Consider the server-to-server notification endpoint for Apple ID changes: <https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts>
- [ ] No email or support-only flow for deletion (Apple: non-regulated apps "should not require people to make a phone call, send an email…"). The email route on the web page is an **extra** path for Google, not a replacement.
- [ ] Tell the user how long deletion takes and confirm when it is done.
- [ ] Active subscription: warn that billing continues, and show `https://apps.apple.com/account/subscriptions` or `showManageSubscriptions` **before** deleting.

### Google Play account deletion policy
- Policy and help: <https://support.google.com/googleplay/android-developer/answer/13327111>
- [x] In-app path (same as iOS).
- [ ] **Web link** in Data safety → "Delete account URL": host `docs/legal/borrar-cuenta.html`. Requirements: it must name the app or developer as on the listing ("Mi Agenda", "Monolabs"). The deletion steps must be prominent. Users must be able to ask for deletion **without reinstalling the app** (email or form is accepted). It must say what is deleted and what is kept, and for how long. The page does all this; fill in `[CORREO DE CONTACTO]` and the timeframes.
- [ ] Answer the Data deletion questions in the Data safety form (see §9).

## 3. Subscriptions

### Apple 3.1.2
- Guideline: <https://developer.apple.com/app-store/review/guidelines/#subscriptions>
- Auto-renewable subscriptions page: <https://developer.apple.com/app-store/subscriptions/>
- 3.1.2(a): ongoing value, period ≥ 7 days, available on all the user's devices (RevenueCat entitlement `pro` tied to the Supabase user id covers both platforms).
- 3.1.2(c): "Before asking a customer to subscribe, you should clearly describe what the user will get for the price", plus Schedule 2 of the Apple Developer Program License Agreement.
- Required on the **paywall** (from the subscriptions page):
  - [ ] Subscription name and duration, and what it gives ("Más pedidos por voz cada día: [N] en lugar de [M]").
  - [ ] Full renewal price, clear and prominent, localized (from RevenueCat / StoreKit, never hard-coded). For the yearly plan, the yearly total must be the most prominent price; a monthly breakdown is allowed only smaller.
  - [ ] Free trial (if any): length and the price after.
  - [ ] "Restaurar compras" button.
  - [ ] Links to **Términos de uso** and **Política de privacidad** on the paywall and in App Store metadata ("your app and App Store metadata must include links to your Terms of Use and Privacy Policy"). In App Store Connect, add the Terms (or Apple's standard EULA <https://www.apple.com/legal/internet-services/itunes/dev/stdeula/>) to the app description or the EULA field.
  - [ ] Auto-renew text in Spanish, e.g. "Se renueva sola cada mes por [precio] hasta que la canceles. Puedes cancelarla cuando quieras en los Ajustes de tu cuenta de Apple, al menos 24 horas antes de que termine el período."
- [ ] Never lock existing data (already a product rule): viewing, marking done, notifications and export stay free.

### Google Play subscriptions policy
- <https://support.google.com/googleplay/android-developer/answer/9900533>
- [ ] Show the cost, billing frequency and renewal terms without extra steps. Say whether a subscription is needed to use the app (it is not).
- [ ] Yearly plan: don't primarily show a monthly price.
- [ ] Trials: say how and when they convert, the price, and how to cancel.
- [ ] Easy online cancel from account settings: link to `https://play.google.com/store/account/subscriptions?sku=…&package=com.monolabs.miagenda` (or RevenueCat `managementURL`).
- [ ] Avoid paywall layouts where repeated taps can buy by accident (important for this audience).
- User help pages used in the legal texts: Apple cancel <https://support.apple.com/118428>, Apple refunds <https://support.apple.com/118223>, Google cancel <https://support.google.com/googleplay/answer/7018481>, Google refunds <https://support.google.com/googleplay/answer/2479637>.

## 4. Sharing personal data with third-party AI: Apple 5.1.2(i)

- Guideline: <https://developer.apple.com/app-store/review/guidelines/#data-use-and-sharing>
- Current text (checked 2026-12-23): "You must clearly disclose where personal data will be shared with third parties, **including with third-party AI**, and obtain explicit permission before doing so." The AI wording was added in the **November 2025** revision (press: <https://techcrunch.com/2025/11/13/apples-new-app-review-guidelines-clamp-down-on-apps-sharing-personal-data-with-third-party-ai>).
- **?** Apple has not defined "explicit permission" in detail. Developer forum reports show 5.1.1(i)/5.1.2(i) rejections when reviewers did not see the consent screen (for example <https://developer.apple.com/forums/thread/820209>). To reduce the risk:
  - [x] Consent screen before the first AI request, with an affirmative "Acepto" (not pre-checked, no auto-dismiss). Version and timestamp stored.
  - [ ] The screen must **name the recipient** ("Anthropic, empresa que hace Claude"), **list what is sent** (texto de lo que dices, fecha/hora/zona horaria, últimas 8 frases, citas relacionadas), say **our server stores none of it**, and link to the privacy policy.
  - [ ] Offer a "No, gracias" option that leaves the app usable by touch.
  - [ ] A way to withdraw consent in Ajustes (5.1.1(ii) asks for an easy way to withdraw).
  - [ ] Review notes: say where the consent screen is, and that the demo account has **already accepted**. Include a screenshot of the consent screen in the notes, or make a second demo account that has not accepted.
- Google equivalent: "Prominent Disclosure and Consent" in the User Data policy <https://support.google.com/googleplay/android-developer/answer/9888076>. The disclosure must be in the app during normal use, come right before the consent, and need an affirmative tap; navigating away is not consent. The same consent screen meets this.

## 5. Exact alarms on Android

- Play policy (Permissions and APIs that Access Sensitive Information → Exact Alarm): <https://support.google.com/googleplay/android-developer/answer/16558241#exact_alarm> (also in <https://support.google.com/googleplay/android-developer/answer/9888170>)
  - `USE_EXACT_ALARM` only when "core, user facing functionality requires precisely-timed actions". Examples: "an alarm or timer app", "a calendar app that shows event notifications". "Complete Play Console declaration to indicate app functionality." Otherwise "Use SCHEDULE_EXACT_ALARM instead".
- Android behaviour: <https://developer.android.com/about/versions/14/changes/schedule-exact-alarms>
  - From Android 14, `SCHEDULE_EXACT_ALARM` is **denied by default** for new installs that target API 33+. `USE_EXACT_ALARM` is granted at install. "Apps will not be able to publish a version of their app with this permission in the manifest unless they qualify".
- Plan:
  - [ ] Manifest: `USE_EXACT_ALARM`, plus `SCHEDULE_EXACT_ALARM` with `android:maxSdkVersion="32"` for Android 12–12L (USE_EXACT_ALARM exists from API 33). Also `RECEIVE_BOOT_COMPLETED` (reschedule after reboot), `POST_NOTIFICATIONS`.
  - [ ] Play Console → App content → Exact alarm declaration: "Calendar app that shows event notifications". Text: "Mi Agenda is a voice-driven agenda/calendar. Its core function is reminding the user of her appointments at the exact time she chose (a notification before and at the time of each event). Reminders must fire on time even when the app is closed or the phone is idle."
  - [ ] Fallback if refused: drop `USE_EXACT_ALARM`, keep `SCHEDULE_EXACT_ALARM`, check `canScheduleExactAlarms()`, and send her to the system screen with the Spanish explanation in §11. Otherwise use inexact `setAndAllowWhileIdle`/`setWindow`.
  - [ ] Do **not** use `USE_FULL_SCREEN_INTENT` (on Android 14+ it is auto-granted only to alarm and calling apps).

## 6. Privacy manifests (iOS)

- Apple: <https://developer.apple.com/documentation/bundleresources/privacy-manifest-files> and required reason APIs <https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api> (**?** these pages are rendered with JavaScript and could not be read automatically; the codes below need checking against them).
- Expo guide: <https://docs.expo.dev/guides/apple-privacy/>. Set `ios.privacyManifests` in `app.config.ts`. Expo packages ship their own `PrivacyInfo.xcprivacy`, but Expo warns that "Apple does not correctly parse all the PrivacyInfo files included by static CocoaPods dependencies". Copy their reasons into the app-level manifest too. Apple emails you after upload if any reason is missing.
- [ ] `NSPrivacyTracking`: `false`. `NSPrivacyTrackingDomains`: empty.
- [ ] `NSPrivacyCollectedDataTypes`: mirror the App Store table in §8 (each entry: type, linked = true, tracking = false, purposes).
- [ ] `NSPrivacyAccessedAPITypes` (typical for Expo + RN + SQLite + secure store + PostHog + RevenueCat; confirm against each pod's manifest and Apple's list):
  - `NSPrivacyAccessedAPICategoryUserDefaults`: `CA92.1` (app's own defaults; confirmed in Expo docs).
  - `NSPrivacyAccessedAPICategoryFileTimestamp`: `C617.1` and/or `0A2A.1` (**?**).
  - `NSPrivacyAccessedAPICategorySystemBootTime`: `35F9.1` (**?**).
  - `NSPrivacyAccessedAPICategoryDiskSpace`: `E174.1` and/or `85F4.1` (**?**).
- [ ] Check that `posthog-react-native`/PostHog iOS and `react-native-purchases`/RevenueCat ship privacy manifests in the versions used.

## 7. Age rating

### Apple (new 4+/9+/13+/16+/18+ system)
- Reference: <https://developer.apple.com/help/app-store-connect/reference/age-ratings>. News: <https://developer.apple.com/news/?id=ks775ehf>. New descriptors from 2026-11-16, **required on all apps by 2027-01-12**: <https://developer.apple.com/news/?id=yxkh08us>.
- Apple also says that AI assistant and chatbot features count when judging how often sensitive content appears (?: no AI-specific question found on the reference page).

| Question | Answer |
|---|---|
| Parental Controls | No |
| Age Assurance | No |
| Unrestricted Web Access | No (only links to our legal pages and store pages) |
| User-Generated Content (shared with others) | No (her agenda is private) |
| Social Media | No |
| Messaging and Chat (between users) | No |
| Shared Location (new) | No |
| Advertising | No |
| Profanity or Crude Humor | None |
| Horror/Fear Themes | None |
| Alcohol, Tobacco, Drug Use or References | None |
| Dating and Relationships (new) | No |
| Medical or Treatment Information | No (it stores her appointments; it gives no medical guidance) |
| Health or Wellness Topics | No |
| Mature or Suggestive Themes / Sexual Content / Nudity | None |
| Violence (all) / Guns | None |
| Gambling / Simulated Gambling / Contests / Loot Boxes | No |
| **Expected rating** | **4+** |

### Google Play (IARC questionnaire)
- Content ratings help: <https://support.google.com/googleplay/android-developer/answer/9898843> (**?** not re-read for this checklist).
- Category: Productivity (or Utility). Violence, sexuality, language, controlled substances, gambling: all **No**. Users interact or exchange content: **No**. Shares the user's location with other users: **No**. Digital purchases: **Yes** (when the subscriptions ship). Expected: **Everyone / PEGI 3 / ESRB E**.
- **Target audience** (App content): choose **18+** only. That keeps the app out of the Families policy and matches the Terms.
- **?** If the questionnaire asks about generative AI, answer Yes. The AI only interprets agenda requests and replies about the agenda.

## 8. App Store privacy "nutrition label"

- Apple: <https://developer.apple.com/app-store/app-privacy-details/>. "Collect" means "transmitting data off the device in a way that allows you and/or your third-party partners to access it for a period longer than what is necessary to service the transmitted request in real time". Data processed only on the device is not collected. Payment details handled by Apple are not collected.
- **Tracking: No** for every type. No ATT prompt, no IDFA, no data brokers. (Don't call RevenueCat `collectDeviceIdentifiers()`.)

| Category → type | Collected? | Linked to user | Tracking | Purposes | Why / source |
|---|---|---|---|---|---|
| Contact Info → Name | Yes | Yes | No | App Functionality | Apple first sign-in (and Google today; see §0.3) |
| Contact Info → Email Address | Yes | Yes | No | App Functionality | Account (Supabase Auth) |
| User Content → Other User Content | Yes | Yes | No | App Functionality | Agenda items synced to Supabase. Transcript text, last 8 turns and related items sent to Anthropic (kept up to 30 days by Anthropic) |
| User Content → Audio Data | **No** | n/a | n/a | n/a | The app never sends or stores audio. Recognition is done by the iOS Speech framework (Apple's own processing, not our collection) |
| User Content → Customer Support | Yes, if a support email is answered in-app. Otherwise No | | | | Only by email today: not in-app, so **No** |
| Identifiers → User ID | Yes | Yes | No | App Functionality, Analytics | Supabase user id. PostHog and RevenueCat identify by it |
| Identifiers → Device ID | Yes (conservative) | Yes | No | Analytics | PostHog anonymous/device id before identify. RevenueCat anonymous id. An app-generated install id arguably isn't a "device-level ID"; declaring is the safe choice |
| Purchases → Purchase History | Yes | Yes | No | App Functionality, Analytics | RevenueCat entitlement. Revenue events to PostHog |
| Usage Data → Product Interaction | Yes | Yes | No | Analytics, App Functionality | PostHog events, screen views, feature flags, masked session replay (if enabled) |
| Diagnostics → Crash Data | Yes | Yes | No | Analytics, App Functionality | PostHog error tracking |
| Diagnostics → Performance Data | Yes | Yes | No | Analytics | Latency and duration events |
| Diagnostics → Other Diagnostic Data | Yes | Yes | No | Analytics | Server `$ai_generation` (tokens, cost, latency; no content) |
| Other Data → Other Data Types | Yes | Yes | No | App Functionality | Time zone, AI consent timestamp and version, analytics choice, plan and expiry, daily usage counters |
| Location → Coarse Location | **No** only if PostHog GeoIP is disabled; otherwise Yes / Linked / Analytics | | | | §0.5 |
| Health & Fitness, Financial (payment), Contacts, Browsing, Search, Sensitive Info, Precise Location | No | | | | Not collected. Calendar writes stay on the device |

## 9. Google Play Data safety

- Help: <https://support.google.com/googleplay/android-developer/answer/10787469>. "Collect" = sent off the device (including by SDKs). Service providers that process data on our behalf are **not sharing**. Ephemeral, in-memory processing may be exempt, but Anthropic retains data, so treat it as collected.
- Data shared with third parties: **No** (Supabase, Anthropic, PostHog and RevenueCat are service providers. Apple/Google sign-in and payments are user-initiated.)
- Is all data encrypted in transit? **Yes** (HTTPS only).
- Can users request deletion? **Yes**: in-app, plus web URL `[URL]/borrar-cuenta`.
- Account creation: **Yes**, with username/password and OAuth (Google). Delete account URL: required.

| Data type | Collected | Shared | Ephemeral? | Required / optional | Purposes |
|---|---|---|---|---|---|
| Personal info → Name | Yes | No | No | Optional (comes from Google if present) | App functionality, Account management |
| Personal info → Email address | Yes | No | No | Required | App functionality, Account management |
| Personal info → User IDs | Yes | No | No | Required | App functionality, Analytics, Account management |
| Financial info → Purchase history | Yes | No | No | Optional (only if she subscribes) | App functionality, Analytics |
| Calendar → Calendar events | Yes (conservative: her agenda items are appointments, synced to Supabase and sent to the AI) | No | No | Required | App functionality |
| App activity → Other user-generated content | Yes (spoken request text, conversation turns) | No | No (Anthropic keeps up to 30 days) | Optional (only if she accepts AI consent and uses voice) | App functionality |
| App activity → App interactions | Yes | No | No | Optional (can be turned off in Ajustes) | Analytics, App functionality (feature flags) |
| App info and performance → Crash logs | Yes | No | No | Optional (analytics switch) | Analytics |
| App info and performance → Diagnostics | Yes | No | No | Optional | Analytics |
| Device or other IDs | Yes | No | No | Required (RevenueCat/PostHog anonymous ids) | Analytics, App functionality |
| Audio → Voice or sound recordings | **No** | | | | The system speech service (Google) does the recognition. The app never sends or stores audio. **?** Some reviewers read "processed by Google speech services" as collection; the privacy policy discloses it |
| Location → Approximate | **No** only if PostHog GeoIP is disabled | | | | §0.5 |
| Messages, Photos/videos, Files, Contacts, Health, Web browsing, Installed apps | No | | | | |

## 10. Permissions inventory

| Platform | Permission | Used for | Text |
|---|---|---|---|
| iOS | `NSMicrophoneUsageDescription` | Listening while she has the mic on | §11 |
| iOS | `NSSpeechRecognitionUsageDescription` | Apple Speech framework | §11 |
| iOS | `NSCalendarsFullAccessUsageDescription` (iOS 17+) and `NSCalendarsUsageDescription` (older) | Own "Mi Agenda" calendar, write/update/delete own events | §11 |
| iOS | Notifications (no purpose string) | Local reminders | Pre-prompt in §11 |
| Android | `RECORD_AUDIO` | Speech recognition | Pre-prompt in §11 |
| Android | `POST_NOTIFICATIONS` (13+) | Reminders | Pre-prompt in §11 |
| Android | `READ_CALENDAR`, `WRITE_CALENDAR` | Own calendar only. Reads only its own calendar to update events; nothing leaves the phone | Pre-prompt in §11 |
| Android | `USE_EXACT_ALARM` (33+), `SCHEDULE_EXACT_ALARM` (≤32) | On-time reminders | §5, §11 |
| Android | `RECEIVE_BOOT_COMPLETED` | Reschedule after reboot | n/a |
| Android | Speech service visibility (`androidSpeechServicePackages` in `app.config.ts`) | Find Google speech service | n/a |

## 11. Permission texts (Spanish)

System strings (current values in `src/permissions.ts`, kept here as the reference):

- **Micrófono (iOS `NSMicrophoneUsageDescription`)**
  "Mi Agenda usa el micrófono solo mientras tú lo enciendes con un toque, para escuchar lo que quieres anotar. No graba ni guarda el audio."
- **Reconocimiento de voz (iOS `NSSpeechRecognitionUsageDescription`)**
  "Mi Agenda convierte lo que dices en texto con el reconocimiento de voz del teléfono. Apple puede procesar tu voz para hacerlo. El texto se usa para entender qué anotar en tu agenda."
- **Calendario (iOS `NSCalendarsFullAccessUsageDescription` / `NSCalendarsUsageDescription`)**
  "Mi Agenda crea un calendario propio llamado “Mi Agenda” y escribe ahí tus citas con hora, para que también las veas en el calendario del teléfono. Necesita poder cambiarlas y borrarlas cuando tú las cambias. No lee ni toca tus otros calendarios."
  - [ ] Wire this to the full-access key (and the legacy key) through the `expo-calendar` plugin config, so it doesn't fall back to a default English string.

In-app explanations shown **before** the system prompt (proposed):

- **Micrófono (Android, antes del permiso)**
  "Para anotar con tu voz, Mi Agenda necesita usar el micrófono. Solo escucha cuando tocas el botón del micrófono, y deja de escuchar cuando lo vuelves a tocar. No grabamos ni guardamos tu voz. El servicio de voz de Google de tu teléfono convierte lo que dices en texto."
- **Avisos (iOS y Android)**
  "¿Quieres que Mi Agenda te avise de tus citas? Te mandaremos un aviso antes de cada cita y otro a la hora. Si dices que no, tu agenda sigue funcionando, pero no te sonará nada."
  Botones: "Sí, avísame" / "Ahora no".
- **Calendario del teléfono (opcional)**
  "¿Quieres ver tus citas también en el calendario del teléfono? Mi Agenda creará un calendario aparte llamado “Mi Agenda”. No lee ni cambia tus otros calendarios."
  Botones: "Sí, copiarlas" / "No, gracias".
- **Alarmas exactas (Android, solo si hace falta `SCHEDULE_EXACT_ALARM`)**
  "Para que los avisos suenen a la hora exacta, aunque el teléfono esté en reposo, Android te pide un permiso más: «Alarmas y recordatorios». Toca «Abrir ajustes» y enciende el interruptor de Mi Agenda. Si no lo enciendes, los avisos pueden llegar unos minutos tarde."
  Botones: "Abrir ajustes" / "Ahora no".
- **Permiso apagado (cualquiera)**
  "Mi Agenda no tiene permiso para [usar el micrófono / avisarte]. Puedes encenderlo en los Ajustes del teléfono." Botón: "Abrir Ajustes".
- **Consentimiento IA (pantalla "Acepto"), mínimo que debe decir**
  "Para entender lo que dices, Mi Agenda envía a nuestro servidor el texto de lo que dijiste, tu fecha, hora y zona horaria, las últimas frases de la conversación y las citas de tu agenda que tienen que ver con lo que pides. Nuestro servidor se lo pasa a Anthropic, la empresa que hace la inteligencia artificial Claude, para entenderlo. No enviamos tu voz, tu nombre ni tu correo. Nuestro servidor no guarda nada de esto. Anthropic lo borra en un máximo de 30 días y no lo usa para entrenar. Puedes cambiar de idea en Ajustes."
  Botones: "Acepto" / "No, gracias". Enlace: "Política de privacidad".

## 12. Store listing (Spanish)

Limits checked: App Store name ≤ 30, subtitle ≤ 30, promotional text ≤ 170, keywords ≤ 100 bytes, description ≤ 4000. Google Play title ≤ 30, short description ≤ 80, full description ≤ 4000. (Sources: App Store Connect "Platform version information" <https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information> and Play listing help <https://support.google.com/googleplay/android-developer/answer/9859152>; **?** limits from those pages as commonly documented. Keywords are measured in bytes, and accented letters take 2.)

- **Name (both stores):** `Mi Agenda: anota con tu voz` (27)
- **Subtitle (App Store):** `Tu agenda, con solo hablar` (26)
- **Short description (Google Play):** `Dile a tu agenda lo que tienes que hacer y te avisa a tiempo. Fácil, en español.` (80)
- **Promotional text (App Store):**
  `Toca el micrófono y di: «Ponme el médico el martes a las diez». Mi Agenda lo anota y te avisa. Letra grande, todo en español.` (125)
- **Keywords (App Store):**
  `recordatorios,citas,calendario,voz,hablar,tareas,avisos,alarma,mayores,abuela,fácil,dominicana` (95 bytes; don’t repeat words already in the name/subtitle)
- **Description (both, 1,583 chars):**

```
Mi Agenda es la agenda que entiende lo que le dices.

Toca el micrófono y habla como hablas siempre:
• «Ponme la cita del médico el martes a las diez.»
• «Recuérdame llamar a mi hija mañana por la tarde.»
• «Todos los domingos, misa a las nueve.»
• «¿Qué tengo mañana?»
Vuelve a tocar y listo: Mi Agenda lo anota en el día correcto y te avisa a tiempo.

HECHA PARA QUE SEA FÁCIL
• Letra grande y colores claros.
• Todo en español.
• Un toque para hablar, otro toque para enviar. No te apura: escucha hasta que termines.
• ¿Se equivocó? Di «no, mejor a las once» o toca «Deshacer».
• También puedes usarla tocando la pantalla.

AVISOS QUE LLEGAN
• Un aviso antes de cada cita y otro a la hora.
• Citas que se repiten: cada día, cada semana, cada mes.
• Si quieres, tus citas también aparecen en el calendario del teléfono.

TU AGENDA, SEGURA
• No grabamos ni guardamos tu voz.
• Tu agenda se guarda en tu cuenta para que no la pierdas si cambias de teléfono.
• Puedes descargar tu agenda o borrar tu cuenta cuando quieras.
• Para entender lo que dices usamos inteligencia artificial (Claude, de Anthropic). Antes te pedimos permiso.

GRATIS PARA EMPEZAR
Puedes pedir cosas con la voz varias veces al día gratis. Ver tu agenda, marcar lo que ya hiciste y recibir tus avisos siempre es gratis.
[Solo cuando la suscripción esté activa:] Con Mi Agenda Pro puedes hacer muchos más pedidos por voz cada día. La suscripción se renueva sola cada mes o cada año hasta que la canceles en tu cuenta de Apple o de Google Play.

Términos de uso: [URL]/terminos
Privacidad: [URL]/privacidad
```

- Category: Productivity (primary), Lifestyle (secondary, iOS).
- Support URL / marketing URL / privacy URL: `[URL]` (must work before submission).
- Screenshots: show a real Spanish agenda with large type. Show the mic "escuchando" state and a notification. No placeholder text.

## 13. App Review notes (English, paste into App Store Connect "Notes"; reuse for Play "App access")

```
Mi Agenda is a voice-first agenda for older Spanish-speaking users (UI in Spanish only).

HOW THE VOICE FLOW WORKS
1. Tap the large microphone button at the bottom once: the app starts listening (the button changes and the words appear on screen as you speak).
2. Speak. There is NO silence timeout: the app keeps listening, even through pauses, until you tap again. This is on purpose, because our users pause a lot while speaking.
3. Tap the microphone again to send. The text (never audio) goes to our server, which asks Anthropic's Claude to interpret it and returns changes to the agenda. The agenda updates and the app shows/speaks a short confirmation.
- "Apagar" (left button while listening) stops without sending; then "Enviar" or "Borrar" appear.
- Everything can also be done by touch: tap a day, tap an item to edit, mark done, or delete.
Speech recognition uses Apple's Speech framework. Audio is never recorded or stored by the app.

DEMO ACCOUNT (Sign in with email)
Email: [REVIEW EMAIL]   Password: [REVIEW PASSWORD]
- The agenda is pre-filled with items this week and repeating items.
- AI consent has already been accepted for this account. The consent screen ("Acepto") appears before the first AI request for any new account; it names Anthropic and lists exactly what is sent. Screenshot attached. [Or: second account [EMAIL2]/[PASS2] has not accepted yet, to see the consent screen.]
- Daily AI limit is raised for this account.
- [If IAPs are in this submission:] The subscription screen is enabled for this account: Ajustes > Mi Agenda Pro. Sandbox purchases work.

TESTING WITHOUT SPEAKING SPANISH
- The language model understands English requests, so you can speak English. [Requires the demo account to use an English recognizer locale; see docs/STORE.md §14.] Replies will be in Spanish.
- Sample sentences (Spanish / English):
  • "Ponme cita con el médico el martes a las diez de la mañana." / "Add a doctor's appointment next Tuesday at 10 am."
  • "Recuérdame llamar a Carmen mañana a las cinco de la tarde." / "Remind me to call Carmen tomorrow at 5 pm."
  • "Todos los domingos, misa a las nueve." / "Every Sunday, church at nine."
  • "¿Qué tengo mañana?" / "What do I have tomorrow?"
  • "Ya hice lo del médico." / "I already did the doctor appointment."
  • "No, mejor a las once." / "No, make it eleven instead." (correction of the last change)
  • "Bórralo." / "Delete it."
- You can also test everything by touch.

WHY AN ACCOUNT IS REQUIRED (5.1.1(v))
The AI service is per user (stored consent, daily request limits and cost control), the agenda syncs between the user's devices, and subscriptions are tied to the account. Sign in with Apple, Google, or email are offered. Account deletion: Ajustes > Borrar mi cuenta (also revokes the Sign in with Apple token).

PERMISSIONS
- Microphone and Speech Recognition: only while the user has turned the mic on.
- Notifications: local reminders only (no push server).
- Calendar (optional, full access): the app creates its own "Mi Agenda" calendar and must update and delete the events it created, which write-only access does not allow. It never reads other calendars.

PRIVACY
No ads, no tracking, no ATT. Analytics (PostHog) contain no user text and can be turned off in Ajustes. Our server does not log transcripts, prompts or replies.
```

## 14. Demo account plan

- [ ] Create `review@[DOMINIO]` (email + password, confirmed) in production Supabase. Keep the password in the team's password manager. Don't use a personal account.
- [ ] Seed with a script (reuse `src/dev/seed.ts` data shape), relative to the review date: 3–4 items this week with times, 1 without time, 2 repeating (weekly "Misa" on Sunday, daily "Tomar la pastilla de la presión"), 1 done item, items next month for the month view.
- [ ] Set `profiles.ai_consent_at` / `ai_consent_version` to the current version, `time_zone` = `America/Santo_Domingo`. **?** Confirm whether the app shows times in the device time zone or the profile time zone; reviewers are usually in the US Pacific zone, so "mañana a las diez" must land on the reviewer's tomorrow.
- [ ] Raise the AI limit for this user (for example a per-user override or `plan = 'pro'` with a far `plan_expires_at`), so reviewers never hit "limit". Note: if `plan='pro'` is set by hand, the paywall would show "already Pro"; decide which the reviewer should see.
- [ ] **English testing:** the recognizer uses `SPEECH_LOCALES` (Spanish). English spoken into an es-DO recognizer gives poor text. Options, best first:
  1. A per-account override (PostHog flag `review_mode` targeted at the demo user, or a profile field) that switches the recognizer locale to `en-US`. The prompt already accepts any language. **Needs a small code change.** Mention it in the notes, because 2.5.19 forbids undocumented hidden features.
  2. Ask reviewers to use touch, and attach a short screen recording of the Spanish voice flow (App Store Connect allows attachments in notes; Play "App access" allows instructions).
- [ ] Optional second account `review2@…` without AI consent, to show the consent screen.
- [ ] Google Play: Play Console → App content → App access → "All or some functionality is restricted" → add the same credentials and instructions.
- [ ] Before each submission: check the demo login works in production, the seed dates are still in the future, and the backend (Edge Function `understand`) is deployed ("turn on your back-end service!", 2.1(a)).

## 15. Other submission checks

- [ ] Privacy policy URL in App Store Connect and Play Console, and inside the app (Ajustes) — Apple 5.1.1(i), Google User Data policy.
- [ ] The privacy policy must say third parties give equal protection (Apple 5.1.1(i)). The draft has this in §5.
- [ ] Mic indicator: iOS shows the orange dot, and the app shows its own listening state (Apple 2.5.14).
- [ ] No background audio mode needed (listening is foreground only). Don't add `UIBackgroundModes: audio` (2.5.4).
- [ ] Remove dev seed data from production builds (2.1(a) "placeholder text").
- [ ] Export compliance: uses only standard HTTPS. Set `ITSAppUsesNonExemptEncryption = false` in `ios.infoPlist` (**?** confirm with the current export-compliance questions).
- [ ] Google Play: Data safety, Ads (No), Target audience (18+), Content rating, News app (No), Health apps declaration (No), Financial features (No), Government app (No), Exact alarm declaration, App access (demo account), Account deletion URL.

## Sources used (checked 2026-12-23)

- App Review Guidelines (4.8, 5.1.1, 5.1.2(i), 3.1.2, 2.1, 2.3.1, 2.5.14, 2.5.19): <https://developer.apple.com/app-store/review/guidelines/>
- Offering account deletion in your app: <https://developer.apple.com/support/offering-account-deletion-in-your-app/>
- Auto-renewable subscriptions: <https://developer.apple.com/app-store/subscriptions/>
- App privacy details: <https://developer.apple.com/app-store/app-privacy-details/>
- Age ratings: <https://developer.apple.com/help/app-store-connect/reference/age-ratings>, <https://developer.apple.com/news/?id=ks775ehf>, <https://developer.apple.com/news/?id=yxkh08us>
- Expo privacy manifests: <https://docs.expo.dev/guides/apple-privacy/>
- Google Play account deletion: <https://support.google.com/googleplay/android-developer/answer/13327111>
- Google Play subscriptions policy: <https://support.google.com/googleplay/android-developer/answer/9900533>
- Google Play Data safety: <https://support.google.com/googleplay/android-developer/answer/10787469>
- Google Play User Data policy: <https://support.google.com/googleplay/android-developer/answer/9888076>
- Google Play permissions / exact alarm: <https://support.google.com/googleplay/android-developer/answer/16558241>, <https://support.google.com/googleplay/android-developer/answer/9888170>
- Android 14 exact alarms: <https://developer.android.com/about/versions/14/changes/schedule-exact-alarms>
- Google Play AI-Generated Content: <https://support.google.com/googleplay/android-developer/answer/14094294>
- Anthropic commercial data retention: <https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data>, <https://platform.claude.com/docs/en/manage-claude/api-and-data-retention>
- Subscription/refund help for users: <https://support.apple.com/118428>, <https://support.apple.com/118223>, <https://support.google.com/googleplay/answer/7018481>, <https://support.google.com/googleplay/answer/2479637>, <https://www.apple.com/legal/internet-services/itunes/dev/stdeula/>
- Dominican Republic Law 172-13 (secondary sources; the official Gaceta Oficial text was not read): <https://www.dlapiperdataprotection.com/?c=DO&t=law>, <https://phlaw.com/es/ley-172-13-sobre-proteccion-de-datos-personales/>. Law 358-05 (consumer protection): <https://www.wipo.int/wipolex/en/legislation/details/11048>

**Could not read directly (JavaScript-rendered or not fetched):** Apple privacy manifest and required-reason API pages (reason codes in §6 need checking). The App Store Connect field limits page and the Play listing limits page. The Play IARC content rating page. The full current age rating questionnaire wording.
