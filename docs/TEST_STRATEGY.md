# Test Strategy — Questify

> How correctness is verified, sized to the stakes. Quality bar: Max on the core, Standard elsewhere
> (ADR-104, [`rules.md`](rules.md)). Which test proves which requirement: [`SRS.md`](SRS.md), section 5.

The stakes: personal data of the public, prizes with real value, live events where an outage is public,
and a points record that must be trusted. So the core gets more levels of testing, and the rest gets
the standard set.

## Levels

| Level | Covers | Tooling |
|---|---|---|
| Unit | Rules in pure functions: tie-breaking, XP once per quest, caps, reservation expiry, code signing, config merge, placeholder protection | `vitest` |
| Integration (`*.int.test.ts`) | Server modules against a real PostgreSQL and Redis-compatible store: the completion transaction, ledger append-only, row-level security, idempotency, ranking rebuild, jobs | `vitest` with disposable databases |
| Outsider suite | What a stranger holding only the public credential can do: nothing | `vitest` against a running API |
| Cross-tenant suite | An editor, operator or player of organizer A against every organizer B route and object | `vitest`; `test/security/routes.int` lists every route with how it is kept apart, and fails for a route that is not listed |
| Web end-to-end | Dashboard and console flows, event page, big screen, in Arabic and English | Playwright (`pnpm --filter @questify/web e2e`; `E2E_SLOT=1` lets a second run share the machine) |
| Player journey | A guest's whole evening in the browser: join, wrong code, right code, a vote sent offline, reserve, collect, ranking; 15 screens for overlap, small text, contrast and pictures; six screens against approved pictures | Playwright against the private preview (`pnpm --filter @questify/web e2e:preview`) |
| App flows | Join, sign-in, scan, reserve, hand over, language switch and RTL on real phones | By hand on one iPhone and one Android phone, with the list in [`RUNBOOK.md`](RUNBOOK.md). No tool drives a phone |
| Many-seed tests | Mini-game engines and their replay check, over many generated rounds | `vitest` |
| Load | 20,000 completions per minute per event; the join door; ten events together; push of 50,000 | Our own driver, `ops/load/` (T-804) |
| Mutation | Whether the tests of the core modules notice a changed line | Stryker on GitHub, started by hand (`mutation.yml`) |
| Recovery drill | Restore to an earlier minute; going back a version | `questify restore` and `questify rollback` ([`SERVER.md`](SERVER.md)); a copy is restored and counted every week |

## Must be tested

- **Critical paths:** sign-in; join; scan a quest and see points and rank; reserve and collect a prize;
  operator scan of My QR; prize desk hand-over; rank prizes; account deletion.
- **Error paths (what users see when things fail):** wrong or expired code; SMS not arriving (email
  fallback after 30 s); duplicate scan; expired or regenerated QR; paused or closed event; reward out of
  stock; poor connection during a mini-game (result retry); server busy (429 with a retry message);
  maintenance mode; app too old (426); unreadable configuration (last-working copy).
- **Authorization:** each role sees and changes only what it may (`SECURITY.md` matrix); an operator
  cannot act outside abilities or booth; editors limited to chosen events; sponsors have no access;
  admin reads are logged.
- **Money-like integrity:** score and balance equal the sum of the ledger; removing an award adjusts the
  balance legally; nothing in the ledger can be edited; XP is given once per quest and never spent.
- **Language:** every screen in Arabic and English, mirrored layouts, Western digits, renamed words in
  singular and plural.
- **Compliance:** the demo-only login works only in the demo tenant (NFR-017); every feature is on in the
  review build (NFR-022); no personal data in logs.

## What runs where

| When | What |
|---|---|
| Every pull request that is ready (`ci.yml`) | Secret scan; `pnpm ci:changed` (lint, function limits, format, alert rules, types, all `vitest` suites with zero warnings); API build; dependency audit; the browser specs the change needs (`scripts/ci-scope.mjs`) |
| Every night on `main` (`full.yml`) | The same with every browser spec and `promtool` on the alert rules. A failure opens an issue |
| Before a release | The gates in [`RELEASE.md`](RELEASE.md): load test, restore, a phone of each kind |
| By hand | Mutation tests, load, screen readers and other real-device passes |
