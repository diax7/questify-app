# Tech Stack — Questify

> Every technology chosen, why, and what else was considered. Stage 6, 2026-10-17.
> **Status key:** *Accepted* = the user chose it (ADR-101, ADR-102). *Proposed* = a detail inside an accepted decision (for example Fastify), finalised at build start. Versions are looked up when the build starts, never assumed.

## The constraints that decided this

- One developer working with Claude Code, on **Windows**. A Mac is available only for a short time,
  so iPhone builds and submission must work from Windows (ADR-001, the user's message 2026-10-17).
- **One app for both phones**, not two. The web version of the player app is a plus, not a
  requirement.
- Heavy animation, mini-games, Arabic and English with full RTL, QR and NFC, wallet passes.
- All personal data stays in Saudi Arabia (ADR-070); 99.9% availability, 5-minute data loss at most
  (ADR-074, ADR-082).
- Configuration over code (ADR-004, ADR-007): features are data, new behavior is a store release.

## Stack

| Concern | Choice | Status | Why chosen | Alternatives considered |
|---|---|---|---|---|
| Player app (iOS, Android) | **Expo (React Native)**, TypeScript, Expo Router, development builds (not Expo Go, because NFC needs native code) | **Accepted** (ADR-101) | Builds and submits iPhone apps from Windows through Expo's cloud Macs; one language with the dashboard and server; real DOM on web | **Flutter**: smoother animation and live RTL switching, but a weak web version (canvas, no SEO, no Wasm on iPhone browsers), a second cloud-Mac tool and a second language. **Kotlin Multiplatform**: weakest web and Windows-to-iPhone path. **Two native apps**: ruled out by the user |
| Language | **TypeScript (strict)** in the app, web, server and shared packages | Proposed (ADR-102) | One language lets types, validation rules and the API client be shared; the least switching cost for one developer | Dart (Flutter); Kotlin + Swift |
| Animation | React Native's own `Animated` with the native driver, with our timings (`packages/shared/src/design/`) and scenes drawn from layers of our pictures; the browser uses CSS and the same timings | Built (ADR-843, ADR-844) | No extra runtime, the same motion in the app and the browser, everything stops with Reduce Motion. `react-native-reanimated`, `react-native-worklets` and `react-native-gesture-handler` are in the build only because `expo-router` asks for them; pinned to the versions of Expo SDK 57. Rive, Lottie and Skia were planned (ADR-102) and are not needed | Flutter + Flame (better game engine, wrong framework for the other reasons) |
| Phone hardware | `react-native-nfc-manager` (NFC read/write), Expo camera (QR), `expo-notifications` (the phone's own FCM/APNs token, no Expo push service; T-501c) with `expo-application` (APNs environment) | Proposed | NFC read and write on both phones through an Expo config plugin; see Q-071 for limits | Flutter `nfc_manager` |
| Build and release | **EAS Build + EAS Submit** from Windows; EAS Update only for fixes inside the reviewed feature set | Proposed | EAS Submit works from Windows; iOS builds run on Expo's Macs. Free plan: 15 iOS + 15 Android builds a month in a slow queue; Starter $19, Production $199 per month with priority queue | Codemagic (works, but a second tool for Expo); a borrowed Mac with Xcode as a fallback |
| Web surfaces | **One Next.js (React) web app** for the event page, station and big-screen pages, account-deletion page, organizer dashboard and Questify console | Proposed (ADR-102) | Event page needs fast load and link previews (server-rendered); dashboard is form-heavy and needs real HTML tables and text selection | Expo web for everything (weaker for the dashboard); Flutter web (poor for SEO and forms); React-Admin / Retool (the setup wizard, live preview and renamable words need custom screens) |
| Player web version (plus) | The same Expo app exported for the browser | Proposed, *Could* (F-318) | Real DOM, shared code. NFC and wallet-pass adding need a phone; camera scanning uses the browser camera | Not shipping a web player at all |
| Backend | **Node.js 22 LTS + Fastify**, one deployable app split into modules (modular monolith) | Proposed (ADR-102) | The simplest thing that meets 20,000 completions a minute (about 330 a second); one thing to run and debug; module borders allow splitting later | NestJS (heavier); Go (fast, but a second language); Supabase (no Middle East region, ADR-086) |
| Data store | **PostgreSQL**, managed, in a live Saudi region; one shared schema with an `organizer_id` on every tenant row and **row-level security** | Proposed. **One-way door** | Data is relational (players, events, quests, completions, an append-only points record); transactions guarantee a completion and its points happen together | Document stores (the points record needs transactions); one database per organizer (too much to run for hundreds of small events) |
| Rankings, rate limits, short-lived codes | **Redis-compatible store** (cloud-managed Redis or Valkey; client: `redis` 6.3.0) | **Accepted for rankings** (ADR-118, built in T-106); rate limits and codes stay in PostgreSQL for now | Sorted sets give top-10 and "where am I" in milliseconds; rebuilt from the points record if lost | Ranking in PostgreSQL only (fine at small scale, slower at 50,000 players) |
| Background jobs | **In-process loops over PostgreSQL tables with leases** (`SKIP LOCKED`), inside the API container | Built (ADR-222, ADR-333; push ADR-345 Accepted); pg-boss not introduced | No extra system or dependency; the community, souvenir, invitation and push senders share one tested pattern | pg-boss (a second job store for what one table with leases does); BullMQ on Redis (one more thing that must not lose jobs) |
| Files (photos, art, exports) | Cloud object storage in the Saudi region: one private CranL bucket per environment in `riyadh-1` (T-301b, ADR-828); `sharp` 0.35.6 re-encodes uploads (EXIF and GPS stripped, decompression bombs refused), `aws4fetch` 1.0.20 signs SigV4 on our own fetch (MIT, no dependencies), `expo-image-picker` ~57.0.22 gives the app the system picker with no library permission | Built (photos) | Same residency as the database; uploads through the API and re-encoded, signed 5-minute reads on the bucket's host | Storing in PostgreSQL (does not scale); the AWS SDK (large, many dependencies) |
| Sign-in | Players: phone or email code. Staff: email + password (argon2id) + email code. Built on a maintained open-source auth library or vetted primitives; chosen at build start after checking maintenance | Proposed; flow Accepted (ADR-078, ADR-089) | Hand-rolled password storage is the classic breach; codes sent through our SMS/email layer | Hosted auth services (paid, data leaves Saudi) |
| Hosting | Production: **a server of our own in Saudi Arabia**, not chosen yet; the kit in `ops/server/` installs Questify on it (`docs/SERVER.md`). Staging: CranL Pro, region `riyadh-1` | Production: owner, 2026-12-24 (Q-789). Staging: ADR-107 | The user's existing account; fast, cheap, works with Claude's MCP; Saudi regions exist | Oracle Riyadh + Jeddah (best documented); Google Dammam via CNTXT; sccc; Huawei |
| Quality tools | `oxlint`, `oxfmt`, `vitest`, `tsc --noEmit`, Playwright for web, an outsider-seat test suite | Proposed | Global project standards | ESLint/Prettier |
| Repository | One monorepo (pnpm workspaces): `app`, `web`, `api`, `shared` (types, schemas, config schema) | Proposed | Shared types are the point of using one language | Separate repositories |

## Reused open-source (Stage 2 reuse check, ADR-086)

| Project | License | What we reuse | Build-vs-reuse reasoning |
|---|---|---|---|
| Expo / React Native | MIT | The app framework and build service client | The whole point of the framework choice |
| PostgreSQL | PostgreSQL License | The database | Managed service in Saudi; standard SQL, no lock-in |
| Fastify | MIT | The HTTP server | Small and fast; replaces nothing we would write |
| Redis or Valkey | BSD (Valkey) / mixed (Redis) | Sorted sets for rankings | License of the managed offering is the provider's concern |
| `passkit-generator` | MIT | Signs Apple Wallet passes on the server | Building the `.pkpass` zip and signature by hand is possible but needless |
| `expo-system-ui` | MIT | Keeps the Android app in its light look and gives the window its paper colour | Without it Android ignores `userInterfaceStyle`. 57.0.4 (Expo SDK 57), no permission |
| `react-native-nfc-manager` | MIT | NFC read/write | Native NFC code is hard; the library supports a development build. Built (T-308): 4.1.0, loaded lazily, ADR-237 |
| `expo-device` | MIT | The phone model of an app problem (T-312, ADR-259) | FR-1822's acceptance names the phone model and iOS gives none without it; no permission, no identifier. 57.0.2 (Expo SDK 57), loaded lazily: a build without it sends no model |
| `zxing-wasm` | MIT | The kiosk page's QR decoder (`zxing-wasm/reader` only) | Safari has no `BarcodeDetector`, and one decoder everywhere is simpler than two. Built (T-309b): 3.1.9 pinned exactly, loaded by the kiosk page alone, its wasm self-hosted under `apps/web/public/zxing/` and hash-checked, ADR-245 |
| `barcode-detector` | MIT | The player app's QR decoder in a phone browser (`apps/app`, web build only; T-803) | `expo-camera` already loads it for the browser scan, so it is in the bundle either way; the app needs its own dependency to call `setZXingModuleOverrides`, so the decoder wasm comes from our own origin and not a CDN. 3.2.6 pinned exactly |
| Player web build (`expo export --platform web`, `react-native-web`, `react-dom`, `@expo/metro-runtime`) | MIT | The player app in a phone browser at `/play` (T-803, FR-1816, ADR-822) | Dhia asked for the app's functions in a browser; Expo's own web target reuses the screens, so there is no second app. Built into `apps/web/public/play` and served by the Next.js app: one origin, no CORS. Not in the stores (STORE_COMPLIANCE PD-33) |
| `@axe-core/playwright` | MPL-2.0 | The accessibility sweep of every web page (dev-only, `apps/web/e2e/a11y.spec.ts`; never shipped) | Reading pages against the WCAG 2.1 A and AA rules by hand does not scale to every page in two languages and two screen sizes. 4.14.0 pinned exactly, used by the Playwright e2e run only |
| Game logic (quests, points, XP, shop, rankings) | n/a | **Built** | It is the product. Open-source gamification engines were old or thin (ADR-086) |
| Notification layer | n/a | **Built, thin** | Novu needs MongoDB, Redis and workers; our needs are three provider connections (ADR-086) |

Licenses of everything on this table are re-checked when each package is installed.

## Notes

- **Expo Go cannot run the app** (NFC needs custom native code), so everyone uses development
  builds from day one.
- **Language switching:** in React Native the layout direction is read when the app starts, so
  switching Arabic ↔ English inside the app restarts it. Most players choose a language once at
  first launch (accepted for Settings: ADR-110, ask then restart).
- **Over-the-air updates** must not change the app's purpose or add features (Apple 2.5.2, ADR-007).
  EAS Update carries code and assets only, never personal data, and is used for bug fixes only (ADR-073).
- **Vitest is pinned to 4.1.12** (not 5.x): with Stryker 10 and Vitest 5 the mutation runner reported false "survived" mutants (score 20% on code the tests fully cover); with Vitest 4.1.12 it is correct (100%). Revisit when Stryker supports Vitest 5.
- **Install size budget:** see NFR-031.
- Decisions: ADR-101 (framework), ADR-102 (technical shape), ADR-103 (SMS shortlist).

## Expo SDK note (2026-10-19)

Web: **Next.js 16.4.6** (App Router, React 19.2.3 like the app, one React across the repo; standalone output, Cache Components off) since T-011. Its build
type check needs the TypeScript 5 JS API, which the repo's TypeScript 7 lacks, so `next build` skips it
(`typescript.ignoreBuildErrors`) and `pnpm typecheck` (tsc 7) is the type gate in CI. Browser tests: Playwright
1.64 (chromium; desktop and a 360 px phone profile).

Expo SDK 57 (React Native 0.86, React 19.2, iOS 16.4+, Android 7+) is the pinned line. SDK 58 was released on 2026-10-15 (React Native 0.88, built for iOS 27, UIScene life cycle, Strict TypeScript API, R8 on by default, `expo-localization` iOS RTL change). It is days old, so it waits: revisit before the first store submission and whenever Apple's SDK deadline requires it. Expo tooling needs Node 22.13 or newer on the 22 line.
Do not set `supportsRTL: true` on the `expo-localization` plugin: on iOS it forces the layout from the phone's locale on every launch, which would fight the player's saved language (ADR-110) and could restart the app in a loop.
