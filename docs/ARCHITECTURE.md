# Architecture — Questify

> How the system is structured and how data flows. Accepted with ADR-101 and ADR-102.

## Overview

Questify is a **modular monolith**: one deployable server application split into clean modules,
talking to a PostgreSQL database, a second small one for photos, and one Redis-compatible store. Its background
work runs in the same process. Two clients call it: the player app (Expo: iOS, Android, and the
browser at `/play`) and the web app (event page, station, kiosk, big screen, organizer dashboard,
Questify console).

Why this fits: one developer needs one thing to run and debug. The hardest load is a burst of about
330 quest completions a second, which a single well-built server with PostgreSQL absorbs. Separate
services would add network failures and deployment work for scale that may never arrive. The module
borders below are where a split would happen if the numbers ever demand it.

## Components

```mermaid
graph TD
  App[Player app - Expo] --> API[API server - Fastify, with its workers]
  Web[Web app - Next.js: event page, dashboard, console, venue screens] --> API
  API --> DB[(PostgreSQL)]
  API --> Media[(Media database: photos)]
  API --> Cache[(Redis-compatible: rankings)]
  API --> SMS[Saudi SMS gateway]
  API --> Email[Email provider]
  API --> Push[APNs / FCM]
  API --> Attest[App Attest / Play Integrity]
```

| Component | Responsibility | Interface | Depends on |
|---|---|---|---|
| Player app | All player and operator screens; scanning; mini-games; keeps the last working configuration. In a browser at `/play` it has no operator mode and no NFC (T-803) | HTTPS JSON `/v1`; it polls for live changes (ADR-221) | API |
| Web app | Event page, station (rotating QR) page, big screen, deletion page, organizer dashboard, Questify console | Same API; staff cookie session. One app on two hosts once `CONSOLE_ORIGIN` is set (T-810d, ADR-722): the console, sign-in and the account page on the console host, everything else on `DASHBOARD_ORIGIN`; `proxy.ts` routes by `Host`, each host has its own session cookie. Unset: one host, as before | API |
| API server | Authentication, authorization, all rules; the modules below | REST `/v1` | PostgreSQL, media database, Redis |
| Workers | Loops inside the API process (`src/server.ts`), each at its own pace: event start and end, reservations that ran out, community goals, ranking repair, push and its reminders, rank pushes, invitation campaigns, organizer and team alerts, photos (unused uploads, photos past their time, queued deletions, a daily comparison with the media database) | Loops over PostgreSQL tables with leases (`SKIP LOCKED`; ADR-333, ADR-345), so several copies of the API share the work; push has its own small pool | PostgreSQL, providers |
| PostgreSQL | The only source of truth, including the append-only points record | SQL | none |
| Redis-compatible store | Live rankings. **Rebuildable** from PostgreSQL. Rate limits, codes and sessions are in PostgreSQL | Redis protocol | none |
| Media database | Photo and image bytes (T-814, ADR-839 to ADR-841): a second PostgreSQL database with one table `media_blob` (bytea by key) and its own migration series (`apps/api/media-migrations`, `migrate.cjs --media`); no bucket | The API writes and deletes through four definers on its own pool (`src/storage/media-store.ts`); readers get 5-minute signed links to `GET /v1/media/<key>` on the API itself (`media-route.ts`, a read gate and a small cache). `media_object` in the main database stays the source of truth; the worker deletes by its queue and compares both once a day | the main database (keys), none outside |
| Providers | SMS, email, push, device integrity | See `INTEGRATIONS.md` | none |

### Modules inside the API server

The folders of `apps/api/src`, by what they own:

| Area | Folders |
|---|---|
| Who somebody is | `auth`, `players`, `privacy`, `deletion`, `legal`, `marketing`, `integrity` |
| Organizers and events | `organizers`, `events`, `activation`, `setup`, `readiness`, `rehearsal`, `change-sets`, `audience`, `join`, `operators`, `devices` |
| Playing | `quests`, `completions` (the points record), `plays`, `submissions`, `nfc`, `awards`, `boosts`, `community`, `cheers`, `streaks`, `flags`, `ranking`, `results`, `reveal` |
| Rewards | `rewards`, `desk`, `souvenirs`, `passport`, `recap` |
| What an event shows | `home`, `announcements`, `sessions`, `maps`, `sponsors`, `screen`, `ratings`, `storage` |
| Outside events | `questify`, `daily` |
| Running it | `control`, `inbox`, `tickets`, `analytics`, `reports`, `push`, `invitation-campaigns`, `organizer-alerts`, `team-alerts` |
| The Questify team | `console`, `moderation`, `maintenance`, `settings`, `translations`, `usage`, `review-demo` |
| Underneath | `db`, `audit`, `telemetry`, `route-access.ts`, `idempotency-store.ts` |

Rule: a module talks to another only through its exported functions, never into its tables. This
keeps the later split cheap.

**How a request uses the database:**
- A service owns the connection and the transaction (`withConnection` in `db/connection.ts`, then `withRequestContext`
  or, for sign-in only, `withPreIdentityContext`). The context is set in one round trip.
- Store functions take the client that is already inside that transaction and never open their own. A write that spans
  modules (a quest completion writes completion, ledger entry and score) runs in **one** transaction that the calling
  service opens and passes down.
- Every query also states its own filter (`WHERE staff_user_id = $1`, `WHERE email = $1`). Row-level security is the
  second wall, never the only one. The only queries that leave the choice to the policy are the two retention sweeps,
  which say why.
- The organizer context comes from the caller's membership row, looked up on the server; never from a header the client
  sends. Owner-only rules and an editor's limit to chosen events are enforced in the database too (`app_is_owner`, `award_event_of`).
- Every route declares who may call it (`config.access`, `route-access.ts`); a route without it stops the server from
  starting, and a test walks every route.

## Primary flow — a player scans a quest QR

```mermaid
sequenceDiagram
  actor P as Player
  participant A as App
  participant S as API
  participant D as PostgreSQL
  participant R as Redis
  P->>A: scan quest QR
  A->>A: "Scanned! checking..." within 300 ms
  A->>S: POST /v1/quests/{id}/complete (Idempotency-Key, signed code, location)
  S->>S: check session, enrollment, event open, code signature, limits
  S->>D: one transaction: completion + ledger entry + score + XP
  D-->>S: committed
  S->>R: add points to the event ranking
  S-->>A: 200 confirmed (points, new rank)
  A->>P: celebration, coin to balance
  Note over S,A: Rejected: 409 already completed, 403 paused/closed, 422 bad or expired code, 429 busy (retry)
  Note over A,S: Timeout: the app retries with the same Idempotency-Key, so a retry never pays twice
```

1. The app shows the instant "Scanned" beat from local state (NFR-001), then sends the completion.
2. The request carries an idempotency key made on the phone. The server stores it with the
   completion, so a retry after a dropped connection returns the first result.
3. The server checks the QR's signature (a regenerated code makes old ones fail), the player's
   enrollment, the event window, the quest's limits and schedule, and raises flags without
   blocking (ADR-041).
4. One database transaction writes the completion, the append-only ledger entry and the cached
   score/balance, and the Questify XP if it is the player's first completion of that quest. Nothing is
   half-applied.
5. After commit, the ranking store is updated (T-106, ADR-118): one Redis sorted set per event, each
   player at their points and a version (the ledger entry that last changed their points, so ties go
   to who reached them first). A write never moves a player back to an older version, and a removed
   player leaves a tombstone a late write cannot undo. If the write fails, the event is marked for
   repair in PostgreSQL and a job rebuilds it within seconds; so does every change of who may be
   ranked (a ban, a status change, a new team member), through database triggers. The player still
   sees the confirmed result (with `rank: null`), and the rank catches up within the 5-second target
   (NFR-005).
6. A rejected request tells the player why; nothing is stored. Under overload the server answers
   "busy, retry" rather than losing the request (NFR-003).

Other verification paths (operator scans My QR; NFC tap; kiosk; mini-game round with replay) end in the same
transaction, differing only in the proof checked in step 3.

## Cross-cutting concerns

- **Errors:** one error envelope (`API.md`). Fail fast with a clear message; no silent failures; a
  failed network action is never half-applied (NFR-007, ADR-029).
- **Logging:** structured logs with request id, organizer id and event id; **no personal data in
  logs** (phone, email, free text, photos are never logged). Action logs for people go to the audit
  module, not to log files (NFR-019).
- **Configuration and secrets:** environment variables or the cloud's secret store; never in code
  or git; separate values for development, staging and production.
- **Multi-tenancy:** every tenant table has `organizer_id`; row-level security is switched on in
  PostgreSQL as a second wall behind the application checks. Every table and function is closed to
  the public by default and each grant is explicit and tested from an outsider's seat (NFR-016,
  NFR-018).
- **Time:** all times stored in UTC; each event has a time zone and a "day starts at" hour (default
  4 am).
- **Visual theme (NFR-024, ADR-093):** a theme is one `Theme` value in `packages/shared/src/design/`
  (colour roles, font roles with weights, text scale, spacing, radius); `THEMES` lists them and contract tests
  (contrast, Arabic line height, order) run against each. The app reads it through `useTheme()` and
  `useThemedStyles()` (`apps/app/src/theme/theme.tsx`), mapping font roles to its font files in
  `font-faces.ts`; the web sets it as CSS variables on `<html>` (`apps/web/src/lib/theme.ts`), and a test
  refuses raw colours in style sheets. The adventure theme is the only one today; a completely different
  theme is a new value plus its fonts, with no screen rewritten.
- **Environments:** development, staging (a copy in the Saudi region), production. "Rehearsal mode"
  (ADR-080) and the review demo tenant (ADR-009) are data flags inside production, not separate
  systems.

## Consistency — the hard cases

| Case | What happens |
|---|---|
| Two scans of the same quest at once | A unique constraint on (enrollment, quest) for one-time quests. The second request returns "already completed" |
| A request dies halfway | There is no halfway: the database transaction either commits everything or nothing. The ranking store is updated after commit and repaired by a job |
| The ranking store is lost or down | Readers get the same order straight from PostgreSQL (`ranking_top`, `ranking_position`), and the set is rebuilt from the enrollments' ledger-kept points the moment it is missing, without losing writes that land during the rebuild. A backstop rebuilds every live event every 5 minutes |
| The database is restored to 5 minutes earlier | A point-in-time restore can lose up to 5 minutes (ADR-082, NFR-026). Players confirmed in that window are told by a banner that their last minutes were rolled back; the post-event report notes it. People who were erased since are erased again. How: `SERVER.md`. Rehearsed before launch |
| Two editors change the same record | Last save wins (ADR-088); every change is in the audit log |
| A modified app sends a mini-game score (T-305) | The database issues the round (seed, its own clock, the level's numbers and the engine version frozen on it); the API replays the inputs with that engine version outside any transaction and hands the verdict to `finish_game_round`, which checks the clock and the window and pays once. A refusal of the request writes nothing; a refused round is written as a row, never by a raise (ADR-212). A server deploy carrying a new engine version goes out before the app release that uses it; the app keeps every engine version it may be handed |
| One request pays two players (a meeting, T-303c) | Lock order (ADR-211): the rehearsal row shared, then every enrollment the request needs in one statement in id order, then the meet code, then the quest's items in id order, then the device advisory keys in ascending key order, all before the first write; the payments then run in player id order (Questify XP rows are per player across events). Single payers keep enrollment, items, then their one device key. Lockers that run only after play ends (`reveal_results`, `confirm_results`) are left as they are |

## Observability

The targets, the metrics and the alert table are in `SLO.md`, the rules in `ops/alerts/` (ADR-600 to ADR-605).

- The API records metrics and traces through OpenTelemetry (off until `TELEMETRY_EXPORTER` is set), keeps logs as JSON on standard output with the trace id, and
  counts every named log event, so the log events are the alert signals.
- No attribute can hold personal data: a closed list, applied at each call and once more in the SDK, and tested (Q-585).
- One monitoring service, built from `ops/monitoring/stack/`, receives the API's telemetry, evaluates the rules, mails the alerts and shows the dashboards (ADR-620 to
  ADR-626). It runs beside the API, never outside Saudi Arabia.
- `GET /healthz` says that the process lives, `GET /readyz` that the database answers. The console's first page reads its health line from the server itself (F-291).

## Growth path

What changes first if usage grows tenfold: **ranking reads and live-update fan-out** (50,000 phones
asking "where am I" every few seconds). The first answer is caching the top-10 per event and
serving "around me" from Redis; the second is moving live updates into their own small service. The
ranking and notifications modules are built behind exported functions precisely so either can leave
the monolith without touching quest logic. Second bottleneck: sending 50,000 pushes in one
announcement, solved by more worker processes, not a redesign. PostgreSQL read replicas take the
dashboard and report load.

## Limits accepted on purpose

- **Load.** 20,000 completions a minute in one event is a launch gate (NFR-003). When the database is too slow, it gets bigger first, then read replicas for
  reports. Under overload the API answers "busy, retry" rather than losing a request. No queue for bursts and no database per event unless a load test proves the need.
- **Restore.** Players are told about lost minutes; there is no second log and no re-sending of receipts.
- **One SMS gateway.** The email code is the only fallback (`INTEGRATIONS.md`).

## Key decisions

ADR-101 (framework, accepted), ADR-102 (technical shape, **one-way doors flagged**: PostgreSQL
with a shared schema and row-level security; TypeScript everywhere), ADR-103 (SMS shortlist),
ADR-086 (reuse), ADR-070 (residency), ADR-082 (capacity and recovery).
