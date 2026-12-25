# Tasks

What is open. Finished tasks: [`archive/tasks-done.md`](archive/tasks-done.md).

## Phase 0 — Foundations

- [ ] **T-013** Get written SMS quotes from Msegat and Taqnyat and start the sender-name registration (commercial registration, Chamber of Commerce letter, SAR 230 a year per name); pick the gateway (Q-034, ADR-103) — delivers no FR (infrastructure or quality gate); depends on: none
  - Done when: Two written quotes are filed; one gateway is chosen; the sender-name request is submitted.
- [ ] **T-014** Choose the production server in Saudi Arabia and who runs it, and check it against `docs/SERVER.md` (Q-789; the owner, "later", 2026-12-24) — delivers no FR (infrastructure or quality gate); depends on: none
  - Done when: A written note lists each needed service as available in the region, with a price; the database choice in ADR-102 is confirmed or changed.
- [ ] **T-009** Expo app shell: development build, navigation skeleton, Arabic and English with full RTL, design tokens, Baloo Bhaijaan 2 and Rubik fonts, language by phone setting — delivers FR 1743; depends on: T-001, T-015
  - **Built** (checked against the code on 2026-12-24): the app runs everywhere but on a phone; what is left is the look on an iPhone and an Android phone.
  - On-phone checks gathered by T-113 to T-116 (2026-10-21): the 11 ranking rows fit on the smallest supported phone; the scanner reads a printed quest QR and a join QR (camera permission asked on first open); haptics and Reduce Motion; event times in the event's zone (Hermes `Intl`); an entry-code quest completed end to end.
  - Done when: The app runs on a real iPhone and Android phone in both languages and mirrors every screen; how a language switch behaves is settled by Q-079; tokens (not colours) are used in components.
  - Note 2026-10-21 (T-111 app half): the device run now also covers sign-in (an SMS code on a Saudi number, an email code), joining from a shared link and from the public list, re-acceptance and sign-out, in both languages; and that a reinstall starts signed out (the iOS keychain).
  - Status (2026-10-19): the app is built and checked everywhere that needs no phone: Expo SDK 57, Expo Router with the five tabs, Baloo Bhaijaan 2 and Rubik, tokens, Arabic and English with the saved-choice-then-restart switch (ADR-110), `expo-doctor` 21/21, Android and iOS bundles compile to Hermes bytecode. **Open:** run it on a real iPhone and Android phone in both languages (needs the Expo sign-in and a development build; the iPhone also needs the Apple Developer account, T-010). 2026-10-20: in Expo Go the Arabic switch now changes the texts; the full right-to-left mirror after an in-app switch needs a development build, because Expo Go resets the direction (ADR-110 note).
- [ ] **T-010** Cloud builds: EAS Build and Submit configured from Windows; first TestFlight and Play internal builds — delivers no FR (infrastructure or quality gate); depends on: T-009
  - Done when: A build installs from TestFlight on an iPhone and from Play internal testing on an Android phone.
  - Config 2026-11-12 (phone demo, no build run yet): `eas.json` profiles `preview` (Android APK by link) and `demo-ios` (store build, remote auto-incremented build number) on staging, submit profile `demo-ios` with the App Store Connect API key from the environment (`ascAppId` a placeholder until Dhia creates the app record); `ITSAppUsesNonExemptEncryption` false; `NSPhotoLibraryAddUsageDescription` (the recap image's share sheet offers Save Image); EAS Update (`expo-updates`, runtime `appVersion`, channel `demo`). Commands, the one interactive iOS credentials step and what Dhia does: RUNBOOK "Phone demo builds (EAS)".
  - Note 2026-10-21 (T-112): set `APP_STORE_URL` and `PLAY_STORE_URL` on the web app once the listings exist; the event page then shows the official App Store and Google Play badges (Arabic and English, under each store's badge rules, STORE_COMPLIANCE) instead of text links. Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from the web app (the Apple team id and the signing key's fingerprint) so join links open the app when it is installed (FR-113, FR-1741). Then add the e2e of the event page with the links set: the Play button's referrer, the iPhone button opening the App Store after the copy, the "coming soon" line gone (a second web server in the Playwright config with both settings).
- [ ] **T-018b** Where telemetry goes and who is told — delivers no FR (infrastructure or quality gate); depends on: T-018, T-017, and Dhia's answers to Q-560 and Q-561 (the place, the people and phone numbers, an account for the outside probe). **Tier A for the migration** (a system-context definer function); plan and plan review first.
  - Build: (1) Prometheus with its rule evaluator and Grafana, in one monitoring app on CranL in `riyadh-1` (or the hosted store Q-560 names), created by the scripts of T-017; the API's `TELEMETRY_EXPORTER=otlp` and `OTEL_EXPORTER_OTLP_ENDPOINT` set on staging and production; (2) `ops/alerts/questify.rules.yml` loaded and routed (`page` to the on-call phone and email, `warning` to email; ADR-079) and a fired test alert on staging; (3) an outside probe of `/readyz`; (4) a migration with a system-context definer function that returns queue depth and the age of the oldest waiting push and organizer alert, notices not fanned out, leases that ran out and the age of the oldest unrepaired ranking mark, read by an observable gauge (with an outsider test: closed to the public, as `console_health()` is to non-admins); alerts for them (ARCHITECTURE "Observability": queue depth, ranking staleness above 5 s); (5) probes for certificate and key expiry (Apple Pass Type ID, APNs, FCM), database replica lag and backup age, once CranL shows them; (6) a Grafana dashboard of the SLO.md targets (the "measured on a dashboard" of T-018's done-when); (7) the one-address-key aggregate for sign-in; (8) the web app's traces, joined to the API's by a `traceparent` the web forwarder sets (the API ignores incoming ones today, ADR-601); (9) error tracking without personal data (INTEGRATIONS "Error tracking": self-hosted GlitchTip or a scrubbed hosted one).
  - Prepared 2026-11-03 (tier B; plan note `docs/plans/2026-11-03-t-018b-monitoring-stack.md`; no migration; ADR-620 to ADR-626 and Q-580 to Q-584 Proposed, Q-585 decided and built; **T-018b stays open**). Dhia's answers (Q-560, Q-561): CranL `riyadh-1`, alerts by email (none for now, Q-581). **Merged into one app the same day (ADR-626; Dhia: Questify on CranL is at most three apps, the API, the web app and one monitoring app, plus the two databases):** `ops/monitoring/stack/` is one Dockerfile (Grafana's image as the base; Prometheus v3.15.1, Alertmanager v0.34.2 and Caddy 2.11.7 copied in, all pinned by version and digest), one public port (8080, Caddy) and one volume (`/data`). The API sends straight to Prometheus's OTLP receiver (`/api/v1/otlp`, `authorization=Basic%20<base64(questify-metrics:password)>`, `TELEMETRY_TRACE_RATIO=0`); Grafana is under `/grafana` with its own login; the Alertmanager and Grafana listen on 127.0.0.1; `entrypoint.sh` stops the container when any of the four programs dies. **Prometheus cannot filter the attributes it is sent**, so the collector's closed-list wall is gone and the API's list is the wall (ADR-626 item 7, the RUNBOOK's label audit, and a second wall in the API's SDK, a metric view built on 2026-11-03, Q-585). Files only, no CranL call: RUNBOOK "Monitoring stack on CranL" (the app's settings, pointing the API at it, rotating the password, the label audit, retention, backups, footprint), `pnpm monitoring:validate` (builds the image, runs `promtool`, `amtool`, `caddy validate`, `shellcheck`, `shfmt`, then proves the password refusals, the closed doors, names and labels, 20 rules loaded, only port 8080 open, Grafana's login and every dashboard query under `/grafana`, a mailed test alert, the no-email mode, the off-list premise, the clean stop and the death of each program) and `apps/api/src/telemetry/monitoring.test.ts` (structural, no Docker). Covers, as files and checks, build items (1) the app, (2) the rules loaded and routed to email, and (6) the dashboard; items (3), (4), (5), (7), (8) and (9) are untouched. **Still to do:** create the app and set the API's `TELEMETRY_*` on staging and production (T-017 or by hand; Q-580 first-deploy checks) and fire the test alert; (3) the outside probe (Q-584); (4) the migration (tier A); (5) expiry probes; (7); (8); (9).
  - Note 2026-11-06 (Dhia; ADR-812, Q-610): CranL refused a source change on `questify-prometheus-staging` (public repo), so Dhia created `questify-monitoring-staging` from `/ops/monitoring/stack` (volume `monitoring-data` on `/data`, a new metrics password held only in CranL) and pointed `questify-api-staging` at it. Metrics arrive, 20 rules are loaded, `/-/healthy` and OTLP answer 401 without the password, `/readyz` is 200; alert email stays off (Q-581). `staging.json` carries the app and the API's telemetry settings. **Still open:** with the key covering the new app, check why CranL shows "deploying", that `/data` survives a redeploy and Grafana sign-in, and that `plan staging` shows no differences; the fired test alert waits on Q-581. The old `questify-prometheus-staging` is stopped; Dhia alone deletes it (4 apps until then). Items (3) to (9) are untouched.
  - Done when: a forced failure on staging pages the on-call phone with a link to its RUNBOOK entry; the dashboard shows the SLO.md targets; the database gauges alert on a stuck queue in a test; no signal in the store holds personal data (the test of `pii.test.ts` run against what the store received).
- [ ] **T-019** (built and rehearsed in `ops/server`, 2026-12-25; closes with the first copy in the real bucket) (deferred by the user, 2026-10-19: no backup while staging holds only fake data; **must be done before the first real player** and is part of the release gate) Second backup copy: a nightly dump of the database and bucket copied to a second place in Saudi Arabia that we control, and a restore from it (ADR-107 condition) — delivers no FR (infrastructure or quality gate); depends on: T-002
  - Done when: A restore from the second copy into a scratch database works and the time it took is written down.

## Phase 1 — Core loop

- [ ] **T-111** Join: by code, join QR, invite link and public list; join card with rules; browse before sign-in; sign-in at the Join tap; several events at once — delivers FR 101, 102, 103, 104, 105, 111, 112, 121, 122; depends on: T-107, T-102
  - **Built** (checked against the code on 2026-12-24): what is left is the look on a phone.
  - Done when: A signed-out person can browse a public event and is asked to sign in only at Join; a private event cannot be found in the public list.
  - App half built 2026-10-21, not yet run on a phone (CTO cycle: plan 82 → 93; phases 88 → 94, screens 84 → 94): the API client, the token session (one secure-store item, device-only keychain; one refresh in flight; only the API's 401 to a refresh ends it; a reinstall starts signed out) and the remote config with its last working copy (mutation 89.6%: client 98.3%, session 84.5%, the rest equivalent mutants); sign-in (consent, phone or email, the code with the 60-second resend and the email offer that ends the SMS challenge, the profile step), the join card by code, pasted link or incoming link (`+native-intent`), the public list before sign-in, the event switcher, re-acceptance on launch, sign-out with its explanation (FR-124). A join tapped before sign-in waits in memory and goes through once after success. Plan: `docs/plans/2026-10-21-t-111-app-sign-in-and-join.md`. **Open:** the run on a real iPhone and Android phone (T-009); quests and prizes before sign-in (FR-111, with T-114 and T-201); FR-1813 (email first per event, needs a config key); the Android install referrer and the iPhone paste offer (after T-010); joins from the phone camera arrive as `via: link` until the in-app scanner (T-115).
  - Note 2026-10-21 (T-112): on first open, Android reads the Play install referrer `join=CODE` and opens that join card (FR-113); iPhone offers to paste the clipboard when it holds a join link (`parseJoinLink`), which the event page copied (FR-114).
  - Note 2026-10-21 (T-108): Settings → My account changes or adds a phone or email with `POST /v1/me/contact/code` then `/verify` (a new Idempotency-Key per tap; a resend is a new request, so the 60-second timer is the app's). `GET /v1/me` `identifiers` shows which one is missing: a phone-only player sees the add-email card once after their first sign-in (FR-1817; remembered on the device). The sign-out confirmation explains that the device signs out and that their points stay (FR-124).
  - Carries the sign-in screens from T-107 (2026-10-20; the API is built): phone or email entry (a non-Saudi number offers email), the code screen with the 60-second resend and, for phone, the email offer after 30 seconds (`emailFallbackAfterSeconds`, passing `previous`), the profile step (username, birth year), and the token store: refresh before the access token's hour ends, and only one refresh in flight at a time (two at once sign the device out by design). FR-1740 auto-fill adds the SMS Retriever hash once the app's signing key exists.
  - Note 2026-10-21 (T-110): the consent screen comes before the phone or email: it opens the terms and privacy as the web pages and sends `accept: {terms, privacy}` with the versions from `/v1/config` `legal.documents` (never from the build; a cached config from before T-110 has no `legal` block, so refetch before showing the screen). The config parser keeps document ids as plain strings (F-282: a newer server must not break an older app); narrow to the known ids on the screen and ignore unknown ones. Declining stores nothing and goes back. A `422 acceptance_required` re-shows the versions in `details.documents`. On launch, a non-empty `GET /v1/me` `legal.toAccept` shows the re-acceptance screen (`POST /v1/me/acceptances`). Settings → Legal opens `/{lang}/legal/{id}` and `/{lang}/contact`.
  - Note 2026-10-21 (T-109): the profile step sends `avatar` (one of the six) with the username and birth year; a `429 username_too_soon` on a later rename shows `details.nextChangeAt` formatted in the player's language with Western digits (FR-705).
  - Server half done 2026-10-21 (CTO cycle: plan 84 → 94; phases 93, 92, 93; mutation 97.8%): migration 0018 (players join only through `join_event`: the code, the event's state, its join methods and access type, a private event's member pending, decided under a row lock; the enrollment insert policy is admin-only, closing a hole where a player could enroll in any event by id and an organizer could enroll any player), the anonymous list, join card and quests (named columns only; wrong codes counted per address and per player, right ones free), `POST /v1/join`, `GET /v1/me/events`, `parseJoinLink` and the join card in `packages/shared`. **Open, with the app shell (T-009):** the scanner, the join card screen, the event switcher, the sign-in screens. Plan: `docs/plans/2026-10-21-t-111-join.md`.
- [ ] **T-112** Event web page with link preview, store buttons and the join code; install prompt; Android install referrer and iPhone paste-code flow — delivers FR 113, 114, 115, 116, 1741; depends on: T-111
  - **Built** (checked against the code on 2026-12-24): what is left is the store addresses and ids, and the look on a phone.
  - Done when: Opening a join link on a phone without the app leads to the store and, after install, to the event card (Android automatic, iPhone with one tap).
  - Web half done 2026-10-21 (CTO cycle: plan 81 → 93; phases 92, 95): `/{lang}/e/{CODE}` server-rendered from the join card (any access type by its code; unknown, draft or archived codes a bilingual 404), one API lookup per view passing the visitor's address, the link preview (title, place and date, a canonical join link, hreflang, a brand share image, no indexing for unlisted or private events), the install headline (get ready, live now, ended), the code, what the organizer will see, the Play link with the install referrer and the iPhone copy-the-link button (`APP_STORE_URL`, `PLAY_STORE_URL`, unset until T-010), and a page that still shows the code and buttons when the API cannot answer. **Open:** the app reading the referrer and offering to paste on first open (T-111 with T-009), the store links and association files (T-010), prizes (T-201), the banner and a per-event share image (T-602). Plan: `docs/plans/2026-10-21-t-112-event-web-page.md`. Questions: Q-097, Q-098.
  - Note 2026-10-21 (T-111): the join link is `https://questify.sa/{ar|en}/e/{CODE}` (`joinLink`, `parseJoinLink` in `packages/shared`); the QR encodes it; the page reads the card from `GET /v1/public/events/{joinCode}`.
- [ ] **T-118** Close the first loop: end-to-end test and a first demo build with one event on real phones — delivers no FR (infrastructure or quality gate); depends on: T-115, T-116, T-117, T-010
  - Scripted half done 2026-10-21: `apps/api/test/loop/first-loop.int.test.ts` runs the whole loop through the real routes (organizer sign-up, event and QR quest, two players by SMS code, join by code, scan, balance and both rankings), on Redis or PostgreSQL rankings; the one database write stands in for Questify's activation (T-210). **Open:** the run on two real phones, steps in `docs/RUNBOOK.md` ("The first loop on two phones"); it needs staging migrated and a development build (Android needs only an Expo account; iPhone waits on T-010).
  - Done when: A scripted run creates an event, joins from a phone, scans a quest, and the ranking and balance update on a second phone.

## Phase 2 — Rewards and fair play

- [ ] **T-215** Closed test: ship the Phase 2 build to 12+ testers and start Google's 14-day closed test — delivers no FR (infrastructure or quality gate); depends on: T-214, T-216, T-217
  - Done when: The Play Console shows 12 or more opted-in testers and the 14-day clock running.

## Phase 4 — The Questify layer

- [ ] **T-408d** A Redis copy of the Questify-wide boards for the reader's place (ADR-322's timing gate) — delivers FR 611 (scale); depends on: T-408
  - Added 2026-10-27 (T-408 build): the reader's place counts the rows ahead in PostgreSQL: p95 about 37 ms at 100,000
    ranked players run on its own (the 50 ms gate), about 60 ms while other work runs. **Trigger:** the RUNBOOK's
    monthly check ("Rankings and Redis") of the lifetime board's ranked count; start this task when it passes about
    30,000. A sorted set per board, rebuilt from `xp_board` the way the event ranking rebuilds from the ledger
    (ADR-118), kept by the API after each XP-paying call, PostgreSQL the fallback.
  - Note (code review MINOR-1): the inactive set grows with deleted accounts, and so does the cost of taking them off
    each reader's place (`xp_board_json`, the third count in 0072's `mine`, one key lookup per inactive player); the
    Redis copy removes that cost too.

## Phase 7 — Console and trust

- [ ] **T-706c** Promotional SMS and email campaigns, the promotional email sender, and the senders reading their template slot — delivers FR 737 (SMS and email senders), FR 1738 and FR 1114 on the send side; depends on: T-706, T-706b, T-409
  - Split from T-706b (ADR-530). Recipients only through `marketing_audience` (read at send time); SMS scheduled with `promoSendTime` (moved to the window's end, or refused with the reason); quiet hours are for SMS only (`CHANNELS_WITH_WINDOW`, Q-287); the "-AD" sender name is Q-034 and stays off; reuse T-409's promotional Msegat sender and its lease-and-ack pattern (ADR-331, ADR-333).
  - The promotional email sender is decided in ADR-535 (Proposed): its own identity and daily budget (never `outboundMailPerDay`, never `team_alert_mail`), `List-Unsubscribe` with one-click, a Saudi-resident provider (waits for Dhia's choice, Q-034; built against a test double); campaigns share the weekly cap per channel (`promo_push_free` extended, ADR-534).
  - The promotional SMS, email and push senders read their template slot (`message_template`, T-706) with the code's text as the fallback when the row cannot be read. **The login-code SMS reading `login_code_sms` is on the sign-in path: tier A for that part, a plan review first (Q-420).** Split it into its own task if the review wants it apart.
  - Maintenance doors: any new player write route goes into `PLAY_DOORS` or the not-held list of `test/security/maintenance-doors.int.test.ts`. Reuse the console `throttled` helper and the `catalog_audit` pattern.
  - Done when: An admin sends an SMS campaign to opted-in players of a city, outside quiet hours, and only they receive it; editing the promotional SMS template changes the next send.

## Phase 8 — Launch readiness

- [ ] **T-801** Wallet passes: Apple signing certificate, Google class and objects, fixed ID code, accepted like My QR, updates, minimal data — delivers FR 1758, 1759, 1760, 1761, 1762, 1763; depends on: T-205
  - Done when: A pass added to an iPhone shows the event logo and the numbers, and its code is accepted at a station.
- [ ] **T-804** Load test at 20,000 completions per minute per event and ten events at once — delivers no FR (infrastructure or quality gate); depends on: T-105, T-106
  - Note 2026-11-04 (T-804a part A, ADR-670): with migration 0148 the same PC carries 200 completions a second for ten
    events plus a 50,000-player event at 98.0% within 1 s (p95 518 ms, PostgreSQL 6.4 to 7.0 cores); before it, 52 a
    second and 0% within 1 s. T-804c is next, then the production-like rerun.
  - Note 2026-11-04 (T-804c, ADR-680): with migration 0149 the same PC carries 240 a second at 100% within 1 s (p95 95
    ms) and tops out near 330 a second, PostgreSQL CPU the limit. The production-like rerun is next.
  - Note 2026-11-04 (Dhia): the launch target is set from the biggest event day actually booked, not 20,000 a minute in each of ten events at once; the code is made fast now (T-804a) and the hardware is scaled when bookings need it. Asking CranL for database sizes waits for T-811 (Q-630, Q-631).
  - Done when: 95% of completions confirm within 1 second and the ranking within 5 seconds in the test.
  - Note 2026-10-20 (T-107): every `POST /v1/auth/code` waits its turn on one platform-wide lock (the SMS and email budgets). Measure sign-in at an event's opening rush here instead of assuming it.
  - Note 2026-11-04 (harness built, target not met, left open; ADR-660, Q-620, Q-621): `node ops/load/run.mjs` (RUNBOOK
    "Load test"). Dev PC (Ryzen 7 1700 8C/16T, 48 GB, Windows 10, Docker PostgreSQL 17.11, one API, pool 10, 10 events x
    2,500 players x 20 quests): the most that meets NFR-002 is about 80 completions a second for all ten events (p95
    245 ms, ranking p95 253 ms after the confirm; 2.4% of the 3,333 a second asked); 95 a second p95 1.65 s; the target
    collapses (16 of 149,504 confirmed). PostgreSQL CPU is the limit (Q-620: `LANGUAGE sql` definer functions planned on
    every call). Sign-in rush: about 100 codes a second for the platform (one lock), 200 an hour per client address
    (Q-621). **Rerun step:** after Q-620's rewrite, rerun locally, then in a production-like environment (seeding there
    is the first step, RUNBOOK).
- [ ] **T-805** (built and rehearsed in `ops/server`, 2026-12-25; closes with step 10 of `docs/SERVER.md` on the real server) Restore rehearsal and second-region recovery drill — delivers no FR (infrastructure or quality gate); depends on: T-002
  - Done when: A restore to a point 5 minutes earlier completes within an hour.
- [ ] **T-806** Store submission: privacy labels, age rating, data-safety form, screenshots, review notes, the review demo event — delivers no FR (infrastructure or quality gate); depends on: T-710
  - Note 2026-10-27 (T-404, CTO code review): before submission, play the demo account to level 3
    so the reviewer can get one gem shop item (STORE_COMPLIANCE 1.3 review note).
  - Note 2026-10-28 (T-501 plan review, ADR-342 (4)): the RUNBOOK's push go-live checklist (real keys on both APNs
    hosts and FCM, a real iPhone and Android phone, uninstall answers, collapse, cold-start taps, Arabic on the lock
    screen) must have passed and be recorded first: review needs push live (STORE_COMPLIANCE).
  - Note 2026-10-28 (T-501c code review): the Android build must carry the Firebase `google-services.json` before it is
    submitted (RUNBOOK, "The app's side of push"): without it no Android push can arrive and review needs push live.
  - Note 2026-11-13 (store forms prepared, tier C, ADR-831): everything of T-806 that needs no store account is written in
    `docs/store/` (App Store privacy labels and privacy-manifest list, age rating, review notes with the demo sign-in steps and
    the review demo event, Play Data safety, Play content rating and App content declarations, Play review notes, screenshot
    shot list and Arabic and English listing texts), each answer traced to the code and docs; no form was entered and no
    screenshot was taken. Still needing Dhia or a device: the store accounts, the reviewer SIM (Q-520), the console's Prepare
    for review (the code is shown once), play to level 3, screenshots on a device, the first merged-manifest and Xcode
    privacy-report reads. Gaps found, each with its recommended answer (`docs/store/README.md` G1 to G11): the signed-in app has no
    Legal, support or deletion-page entry (Q-769); the privacy manifest lists no collected data types (Q-770); EAS has no
    store profile and two web origins (Q-771); the Android permission list is stale and the Firebase file and icon are unset
    (Q-772, open); the Home sponsor strip against Play's ads declaration (Q-773, decided); photos (Q-774, decided: ADR-839); `locationQuests` is off
    while the labels declare location (Q-775); privacy policy v0.1 and the contact page against the build (Q-776); age-rating
    answers with the photo wall (Q-777); the organizer as "shared with" in Data safety (Q-778). Minor: NFC term in Arabic
    (glossary «بطاقة NFC» against «وسم NFC»), the seller is Dhia personally (Q-078). The box stays unticked.
  - Note 2026-11-13 (Q-769, Q-770, Q-772 built, tier B, ADR-832): Profile has "About and privacy" (privacy policy, terms,
    community guidelines, contact, web deletion page); `ios.privacyManifests` declares the collected data types and
    `NSPrivacyTracking: false` (native: needs the next EAS build); STORE_COMPLIANCE 2.7 lists the Android permissions as
    declared. Still open here: the merged manifest and Xcode privacy report of the first release build, the Firebase file
    and the notification icon, and the web origin (Q-771) the About links use.
  - Done when: Both stores accept the submission for review, the RUNBOOK's push go-live checklist has passed, and the
    Android build was made with the Firebase `google-services.json`.
- [ ] **T-807** Counsel batch and data map: send the batched legal questions and finalize the vendor data map — delivers no FR (infrastructure or quality gate); depends on: none
  - Done when: A written answer exists for each batched question or it stays listed in OPEN_QUESTIONS.
  - Note 2026-11-02 (T-615, Q-367): add to the batch: the staff view of a player's full name needs no per-player notice because the organizer's staff already receive the Full name answer; counsel confirms that volunteer operators count as the organizer.
  - Note 2026-10-21 (T-110): add Q-095 (minors accepting before the birth year, keeping acceptance records after erasure) to the batch; the company details fill the contact page and the drafts' placeholders.
- [ ] **T-808** Final accessibility-of-text and Arabic copy pass; microcopy review with the ux-araby skill — delivers no FR (infrastructure or quality gate); depends on: T-802
  - Note 2026-11-03 (T-802): read the intro's 17 `onboarding.*` texts in both languages (written with the ux-araby rules: Arabic with "Questify" in Latin letters, masculine imperative, no "تم"; "Skip" is "تخطي" as on the rating prompt) and the intro screens at `/intro` on a phone in Arabic (RTL layout, the Back chevron, the dots' direction, the language step's two options).
  - Note 2026-11-07 (machine sweep, tier C): the machine-checkable part is done and the task stays open. Covered: all 5,144
    keys of `messages.ts`, the 407 error texts in `http-errors.ts` (plus `conventions.ts`), the email and alert templates and
    `ar.json`, scanned for Eastern digits, empty or English Arabic, number and placeholder mismatches against the English,
    «تم», عرنجي phrasing, tanween and spelling, Latin punctuation and term variants; the longer texts and every error text were
    also read. Fixed: «كويستفاي» to "Questify" (ADR-125, except SMS), «تم» openings, term variants, spelling, plural-by-number
    labels, the «منصة الجوائز» meaning error and the busy text of `change_set_busy`. Not covered: the 56 locked legal and
    consent keys and `rules.*` (T-807), the SMS brand (needs a migration), short labels beyond the scans, and how any screen
    looks in RTL. Glossary, rules and the list for a human decision: `docs/design/ARABIC_GLOSSARY.md`. A person's read of every
    screen in both languages is still required.
  - Note 2026-11-08 (accessibility sweep, tier B): `apps/web/e2e/a11y.spec.ts` runs axe-core (`@axe-core/playwright`) against
    WCAG 2.1 A and AA on every page of the layout check (`LAYOUT_PAGES`, `PUBLIC_PAGES`), the unpaired screen, station and
    kiosk pages, the big screen paired and showing its ranking, and the event's confirmation dialog, in English and Arabic,
    on the desktop and phone projects (the phone again with the Menu sheet open). Serious, critical and moderate violations
    fail the test (the best-practice rules for landmarks and headings included, 2026-11-09); minor ones are printed only.
    The spec runs in the nightly full check (`full.yml` runs every spec) and not in a push run (`NIGHTLY_SPECS` in
    `scripts/ci-scope.mjs`; it passed the browser shard's 22-minute step limit). Covered: names and labels, roles, colour
    contrast as drawn, `lang` and `dir`, landmarks, headings, duplicate ids, zoom and reflow rules. Not covered, and still
    needing a person: the player app (axe reads web pages only), a screen reader (VoiceOver, TalkBack, NVDA) walking each
    flow, focus order and keyboard use beyond the rules axe can see, whether a label or alt text means the right thing,
    the paired station and kiosk pages in their live states, contrast over images and gradients (axe reports those as
    "incomplete"), and a reading of every screen in both languages.
  - Note 2026-11-09 (player app accessibility, from the code, tier B): `apps/app/src/a11y-static.test.ts` parses every `.tsx`
    file of the app (`src` and `app`, 209 files) with `@babel/parser` (the TypeScript 7 in the repo is the native compiler and
    has no in-process syntax-tree API) and fails on: a Pressable, Touchable* or other touchable with no `accessibilityRole` or no
    name (an `accessibilityLabel` or a text child; a Switch needs only the name); an Image with no `accessibilityLabel` that is
    not decorative (`accessible={false}`, `importantForAccessibility="no"`, `accessibilityElementsHidden`) or inside a named
    touchable, a labelled `accessible` element or a hidden parent; a TextInput with no label; an Ionicons glyph that is not
    hidden or inside a named parent (a glyph font is text to a screen reader); and hard-coded text in JSX or in a text prop
    (`label`, `title`, `placeholder`, `accessibilityLabel`, ...) outside the translator. The allow list is empty. Found and fixed:
    the full-screen close scrim of `Sheet` had no role; the banner slide's tap target (`HomeBlocks`) took its name from a nested
    element, it now carries the label itself; eight icon glyphs (tab bars, level trail, achievement rewards, the word-game mark)
    and the devices padlock are now hidden from a screen reader; the delete-account checkbox's ☑/☐ glyph is hidden (the state
    is announced as checked) and the row has a 44 pt minimum. No hard-coded user-facing string and no unlabelled input was
    found, so no message key changed (nothing to translate or to read in Arabic). Touch targets (44 pt iOS, 48 dp Android,
    where size is set in code; `hitSlop` counts): raised to 44 or more with `minHeight` on the interest choices, the rewards
    section chips, the sign-in avatar choices and the join-form options (about 38 before); with `hitSlop` on the Back button
    (22 high, now 46), the event pill (30, now 44), the station "waiting" link (24, now 44) and the banner dots (8 wide,
    now 44 high). Buttons (46), icon buttons (44), the scan button (64), game cells, keys, ratings, ranking tabs and cards
    already met it. Left: the banner dots are 16 pt wide (their 8 pt gap would overlap if wider; the slider also moves by
    swipe and the screen reader reads it as one slide with a place), and the Android 48 dp figure is met only where the code
    sets 48 or more (the word-game keys and rewards cards; the 44 pt ones fall 4 dp short on Android). Reduce Motion: the code
    that reads it (`useReduceMotion`: banner auto-advance, counting number, pop-in, coin, intro art, three games, level trail)
    already stops its motion. Fixed the same day (follow-up, tier B): the `Sheet` and the location modal now read it
    (`modalAnimation` in `components/motion-choice.ts`: slide, fade under Reduce Motion, instant until the phone has said),
    and the `my-qr` timer bar drops in whole seconds instead of gliding (`timerFraction`; unit-tested). The catch game keeps
    its falling items on purpose: the fall is the game, and its speed is the server's `fallTicks`, which the server replays
    to check the result, so slowing it on the phone would fail the replay; it is documented in `CatchGame.tsx`, and a
    player who cannot play with motion has no other way to play it (left for a person to judge, with a non-motion
    alternative as a product question). Also in that follow-up: the `Sheet` scrim is hidden from a screen reader (the
    sheet's own Close button is the one stop), a banner slide with no title and no subtitle is named "Banner" /
    «لافتة» (`home.banner.untitled`), and `a11y-static.test.ts` is stricter: a text child names a touchable only with a
    letter or an expression (a glyph alone does not), "hidden" needs `importantForAccessibility` for Android as well as
    an iOS prop (the devices padlock image was missing it), `aria-hidden={false}` and `accessibilityElementsHidden={false}`
    do not hide what is inside, and a `<Pressable accessible={false} onPress>` is still checked. Still needs a device and a screen
    reader: VoiceOver and TalkBack reading order on every screen (the tab bars, the sheet, the banner, the ranking rows, the
    word-game grid), the wording of the announcements (`announceForAccessibility` in the intro, live polls and quiz timer),
    focus returning after a sheet or modal closes, the `adjustable` basket in the catch game, whether each label means the
    right thing, touch targets as drawn with a real thumb, Reduce Motion on a phone, and the read of every screen in both
    languages.
  - Note 2026-11-13 (RTL read of the screens, tier B): the rendered Arabic pages were opened with a throw-away Playwright
    script (not committed; the existing e2e server and a fresh `next build` plus `build:play`) at 1440 and 360 wide and read as
    screenshots plus page text: sign-in, sign-up, contact, help, pair, scan landing, event not found, events, event form,
    quests, rewards, players, team, setup, big screen page, codes, control room, analytics, texts, operators, devices,
    sponsors, the event's public page and rules, the console (queue, catalog, switches, numbers, usage, players, tickets,
    seasons, health, home, readiness, review demo), the unpaired and paired big screen (ranking, goal bar scenes) and the
    `/play` web build (join card, sign-in, new account, intro, home, quests, profile). Found and fixed: the control room feed
    stacked a username and a quest title with `dir="auto"` as separate flex items, so the Latin name sat on the left and the
    Arabic title on the right of one row (`ControlParts`); the team page's emails the same way (`TeamPanel`); the event
    header's "Join code" line forced the whole Arabic sentence left to right, so the code came before its label
    (`EventForm`, `ConsoleEvent`, `ConsoleReviewDemo`: only the code is isolated now); a Latin comma in the analytics chart's
    hourly label ("13 نوفمبر, 12:00": Chromium's date data joins a date and a time with "," in Arabic, Node's does not;
    new `withArabicComma` in `@questify/shared` is applied to every date-and-time formatter that joins both: the chart
    label, `formatEventTime`, the notification stamp and the console's `clockOf`); the player app showed "@name" as "name@"
    in the profile heading, the public profile and the block confirmation (now `isolatedLtr`, as the rest of the app); the
    web "undo" arrow (reset-to-default buttons in the console, texts, catalog) did not flip in RTL (`Icon` flips `undo`
    by default); a long console navigation label ("العرض التجريبي لمراجعة المتجر") wrapped under its icon instead of beside
    it (`NavItem` gives a text label a flexible span); `control.method.nfc` said «وسم NFC» against «بطاقة NFC» everywhere
    else; «مشغل» in `console.player.actor.operator` is «مشغّل»; `console.health.reason.stuck` lost its «هناك». The short
    labels the sweep skipped were read from the catalog (about 2,700 distinct short Arabic texts, all keys of three words or
    fewer, and every English text that had two Arabic renderings): nothing else needed a change; the open points are still
    the ones in the glossary (plural-by-number labels such as "250 نقاط" and "{count} نقطة", «حقل», «المشاركة», three words
    for flags). Also: `pnpm e2e:api` did not start (the esbuild bundle pulled in `sharp`'s `detect-libc`): the script now
    marks `sharp` external. Checked and fine: back and forward arrows, the exit icon (mirrored), the progress bars and the
    goal bar (fill from the right), the intro dots (first step on the right), the bottom tabs, Western digits everywhere,
    the Arabic comma and question mark, the ranking row "نقاط: 150", the paired big screen. Still needs a person or a
    device: the `datetime-local` fields show the browser's own locale ("11/13/2026, 01:23 PM" in an English-locale browser;
    only a phone or desktop set to Arabic shows how they really look), the native `<select>` popups, Arabic keyboard entry
    into the code and phone fields (the code fields are left-aligned left-to-right by design), the player app on iOS and
    Android (only its web build was read), the event page and big screen on a real TV, print output of the QR sheets and
    reports, "250 نقاط" style grammar (a product choice for plural forms), and a read of every remaining console page.
  - Done when: Every screen has been read in Arabic and English by a person.
- [ ] **T-809** Independent penetration test against ASVS L2 (core) and MASVS L1 with open-book access; fix or accept in writing every finding — delivers no FR (infrastructure or quality gate); depends on: T-804, T-805
  - Done when: A written report exists; every high or medium finding is fixed and retested, or accepted in writing by the user.
- [ ] **T-810** ASVS L2 verification sheet for the core, with evidence (a test, a CI check or a note) per control — delivers no FR (infrastructure or quality gate); depends on: T-809
  - Done when: Every L2 control for the core has evidence or a written exception.
  - Note 2026-11-05 (order): the sheet is drafted before T-809 so the tester starts from it: `docs/security/ASVS_L2.md`
    (253 L1 and L2 controls: 133 Met, 47 Partly, 2 Not met, 71 N/A). T-810 stays open until T-809's findings are in
    the sheet and every gap is closed (T-810b, FOLLOWUPS) or accepted in writing (Q-660 to Q-664).
  - Note 2026-11-06 (tier C): gaps 15 to 17 written, no code. SECURITY.md has "Cryptographic inventory and key policy" and
    "Sign-in pathways and their strength", SLO.md section 6 the log inventory. V11.1.2 and V6.1.3 Met; V11.1.1 and V16.1.1
    stay Partly (Q-700; Q-443, Q-084); Q-701 added (159 Met, 23 Partly, 0 Not met).
  - Note 2026-11-13 (tier C): the sheet is brought up to date for the work since 2026-11-08 (audit hardening, the admin re-check,
    photo storage and organizer images, the photo wall, resend buckets, T-812, the About screen): 166 Met, 21 Partly, 0 Not met,
    66 N/A. Gaps 23 to 26 added. Controls that rest on outside facts are marked: the bucket's location and keys (Q-768, T-811),
    the device check's setup (Q-781) and the upload probing (T-809). T-810 stays open until T-809's findings are in.
- [x] **T-811** CranL go/no-go: decide to stay or move production (ADR-107) — delivers no FR (infrastructure or quality gate); depends on: T-805, T-019
  - **Decided 2026-12-24 (the owner):** production moves to another server (Q-789, T-014). What was to be asked of CranL is asked of the new one: `docs/SERVER.md` and the group "New server" of `docs/OPEN_QUESTIONS.md`.
  - Note 2026-11-04 (T-804, Q-630): ask CranL for the PostgreSQL sizes and prices, `max_connections`, whether PostgreSQL 17 or 18 is offered (staging runs 16.15) and the app-to-database delay (Dhia: later, at this check).
  - Note 2026-11-04 (T-017, Q-611): staging's scheduled PostgreSQL backups have never run on CranL (no success, no failure, nothing kept). Ask CranL why before production relies on them (Dhia: later, at this check).
  - Note 2026-11-05 (T-810, Q-664): ask CranL for the edge's TLS versions, cipher suites and certificates, plain HTTP on the API host, TLS to PostgreSQL and Redis on the private network, egress filtering, who can read app settings (and whether it is logged), and log access and retention; the ASVS sheet's gap 13 waits on the answers.
  - Note 2026-11-06 (T-018b, Dhia, Q-610): the Environment page says an app has a twin on a second server at another provider, which receives the app's variables. Ask CranL where that twin is hosted and whether it holds any data. Personal data and secrets must stay in Saudi Arabia (rule 3). Also, the page shows the region as Saudi-3 while our docs say `riyadh-1`: is that the same place?
  - Done when: A written decision exists: stay on CranL, or move production to Oracle, sccc or Google Dammam.
- [ ] **T-812** Device-integrity flag: Apple App Attest and Google Play Integrity as one more flag kind, never blocking — delivers FR 334; depends on: T-209, T-806
  - Done when: A phone that fails the check raises a flag on the Flags page and its player can still play and redeem.
  - Note 2026-10-23 (T-209, ADR-153): moved here from T-209; needs Dhia's Apple developer and Google Cloud/Play Console setup and a native module. Add the kind to `flag` and the trigger (migration 0031).
  - Server side built 2026-11-13 (tier B; plan `docs/plans/2026-11-13-device-integrity.md`), left unticked: it needs
    Dhia's keys (Q-781), the app's native module and a new build, and a test on real phones. Migration 0198
    (`device_check`, `app_attest_key`, flag kind `device_integrity`, `record_device_check` and the completion trigger,
    `flag_detail` restated), `src/integrity` (challenge, Play Integrity decoder, App Attest attestation and assertion,
    CBOR and DER readers, no new dependency), `POST /v1/me/device-integrity/challenge` and `POST /v1/me/device-integrity`,
    `PLAY_INTEGRITY_*` and `APP_ATTEST_*` settings (off without them), the dashboard's Flags page and the console learn the
    kind. Tests offline: a local fake of Google's token and decode endpoints, an App Attest chain built under a test root.
    ADR-833 to ADR-835, Q-779 to Q-781.
  - App plan (ADR-835; not built, a native change needs a new build, RUNBOOK "Needs a new build"): (1) the module:
    Expo's own integrity module if SDK 57 ships one for both platforms (check `@expo/app-integrity`), else a local Expo
    module (`modules/device-integrity`) wrapping `DCAppAttestService` (iOS 14+, App Attest entitlement
    `com.apple.developer.devicecheck.appattest-environment` = `production`) and Play's `IntegrityManager` (classic
    request with the challenge as nonce; the Google Cloud project number in the build). (2) `src/api/integrity.ts`: once a
    day after sign-in, only when `EXPO_PUBLIC_DEVICE_INTEGRITY=1` and the challenge answers `enabled: true`; iOS keeps its
    key id in the secure store, attests on `next: "attest"` or no key, otherwise asserts; Android sends the token;
    `later` waits for the next launch; every failure is silent and never on the scan path. (3) A new `version` in
    `app.json` and a new build; then the device test in Q-781 (4).
  - Note 2026-11-15 (Q-780 answered by Dhia: "Yes, include them"): migration 0201 restates `player_data_export` with a
    `deviceChecks` section (platform, result, reason codes, when; never the install id), in both the player's and the
    admin's export. Still unticked for the reasons above.
- [ ] **T-814** (tier A, personal data storage) Photos in a second PostgreSQL database in `riyadh-1` instead of the CranL
  bucket (Dhia, 2026-11-15; Q-768) — delivers no new FR (FR-204, FR-635 to 637 keep working); depends on: T-301b, T-504b
  - Done when: photos and organizer images are stored in `questify-media-db` and served by `/v1/media/*` through
    5-minute signed links; deletions reach the media database within one worker run; without the `MEDIA_*` settings
    photos stay off; no S3 code remains.
  - Plan 2026-11-15 (`docs/plans/2026-11-15-photos-in-postgres.md`; plan review 86 approved with revisions, folded in;
    main migration 0200, media migration m0001; ADR-839 to ADR-841 and Q-785, Q-786 Proposed; Q-787 answered by Dhia).
    Four phases: code with photos off, staging on (Dhia creates the database), live event load, backups and restore
    (adds the media database to T-019 and T-805).
  - **Phase 1 built 2026-11-15** (photos still off; the task stays open for phases 2 to 4): m0001 and 0200, the media
    store, link, route, cache and gate, the fail-closed daily reconcile, the worker on one `blob_delete` a round, the
    `MEDIA_*` settings, `migrate.cjs --media`, the S3 code and `aws4fetch` removed, the client keeps a loaded wall
    picture's link, the CranL file declares `questify-media-db` (budget 3 databases). Left: the size gauge and its alert
    (needs Q-786's disk size), `media.missing`, the operator's `staff-cli media-reconcile --all` (phase 4), the load test.
  - Update 2026-12-13. The worker now samples the media database size for telemetry without labels. See SLO. The disk capacity threshold still needs Q-786. Hosted storage, missing-object verification after restore, reconciliation and load rehearsal remain open.

## Finish program (owner, 2026-12-24; ADR-844, plan `plans/2026-12-24-finish-program.md`)

- [ ] **T-817** Foundation: art registry with one picture per concept and its guard test, motion kit, shared header and state screens, richer synthetic demo event
- [ ] **T-818** Player event journey: the trail, the seal, ranking, souk and pass, map, agenda, story, every quest type and state
- [ ] **T-819** Player outside an event: onboarding, hub Home, Journey, Profile and Locker, notifications, account, help; operator mode for speed
- [ ] **T-820** Organizer dashboard: menu by the life of an event, mission control, guided new event, live phone preview, customization center, one page skeleton
- [ ] **T-821** Questify console overview and menu; public landing, event invitation, not-found, legal pages; big screen, kiosk and station
- [ ] **T-822** Backend, database, security and reliability findings of the audit
- [ ] **T-823** Store readiness that code can close; the rest on the owner's list
- [ ] **T-824** Verification: full tests, journeys, accessibility, both languages, widths, reduced motion, performance, refreshed private preview

## After the launch (ADR-882, waits for the owner's yes; the list with its accounts: `SCOPE.md`, "Deferred")

- [ ] **T-825** Email as the first way to sign in, chosen per event, so that an organizer saves the cost of text messages — delivers FR 1813
- [ ] **T-826** An organizer's alerts by email — delivers FR 1110 (the sending); waits for an email provider in Saudi Arabia (Q-034)
- [ ] **T-827** The usage page also counts sign-in SMS, promotional email, push and storage — delivers FR 1730; Q-361
- [ ] **T-828** Pictures on the slides of Questify Home — delivers FR 1838; Q-472
- [ ] **T-829** Erase an organizer's account: one command for support, after the export and the notice period of the terms (Q-088)
