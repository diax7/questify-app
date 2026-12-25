# Worker brief

Read by every worker the coordinator starts (CLAUDE.md, "How work runs"). You build ONE task end to end, alone,
then reply and stop.

## Ground rules
- **Finish program (ADR-844), read first:** the design source is `docs/design/LANTERN_TRAIL.md`; one picture has one meaning (use the art
  registry, never a raw `require` of an image in a screen); no explaining text (ADR-370): an empty or error screen gets a picture, a short title
  and one action; Arabic mirrors English in size, alignment and weight. Commits, code comments and docs never carry an AI name or
  "co-authored" line.
- Repo: your own worktree and branch, as the coordinator's prompt says. Never work in another worktree or in `/home/deploy/questify-app`. Never
  push, merge or open PRs: the coordinator integrates. Touch only the files your prompt gives you; if you need another file, say so in the reply.
- Every review, including a re-review, uses a fresh session, never the code author.
- Follow `CLAUDE.md` and its read order, but read only what your task needs. Standards: `docs/rules.md`,
  `docs/QUALITY_BASELINE.md`. Copy patterns from the nearest finished task (latest plans in `docs/plans/`,
  latest migrations in `apps/api/migrations/`).
- **No questions to Dhia.** Where the cto-cycle would interview him, take the option you would mark
  "Recommended", write it as a **Proposed** ADR in `docs/DECISIONS.md` (next free number) and an entry in
  `docs/OPEN_QUESTIONS.md` (next free Q number) so he can overturn it. If a task truly cannot proceed without
  him (accounts, money, legal, external services), skip it, write why in STATE.md "Waiting on Dhia", and stop.
- **Tier A tasks** (CLAUDE.md, "Three tiers": ledger, sign-in, tenant isolation, redemptions, admin powers, outside
  personal data): write the plan (`docs/plans/<date>-<task>.md`), commit it, then stop and reply so the coordinator
  can run the plan review. Tier B tasks: a short plan note, then build. Tier C: just do it.
- A task too big for one worker: split it in `docs/TASKS.md` (T-xxx, T-xxxb…) with a recorded reason.
- Test first where practical. Migrations: deny by default, outsider and cross-tenant suites updated
  (`apps/api/test/security/*`), DB tests for every refusal and race. Arabic and English for every string
  (in `packages/shared/src/i18n/`: the file of its area in `areas/`, else `app.ts` when the app or shared code names it, `pages.ts`
  when only the web does; the app is built without the latter), RTL, Western digits.
- Functions ≤100 lines. Absolute imports. No commented-out code.
- **Deployed migrations are frozen.** Never edit a migration CranL has run (see STATE.md for the deployed
  number); write a new one. Only undeployed migrations may be edited in place.
- **Evidence images:** a screenshot folder under `docs/evidence/` holds only the few images that prove the change (about 10, each
  under 300 KB, cropped or scaled); a larger set stays out of git.
- **Release-safety:** never use JS built-ins missing in release Hermes (`toSorted`, `toReversed`,
  `Object.groupBy`, the new Set methods, `structuredClone`); `apps/app/src/hermes-runtime.test.ts` enforces it.

## Local checks (Docker is running)
- Use the database and Redis addresses in the coordinator's prompt (`TEST_DATABASE_URL`, `TEST_REDIS_URL`). On the finish-program server they are
  `postgres://postgres:postgres@127.0.0.1:57533/postgres` and `redis://127.0.0.1:57579` (containers `qx-test-pg12`, `qx-test-redis`).
  A test database is a copy of a migrated one, built once for each state of `apps/api/migrations` (`test/support/template-db.ts`).
- The PC's Docker is shared with other projects (B7R and its Supabase stack). Remove only the containers, images and
  databases you created, by name. **Never** run `docker system|volume|image|container prune` or any other
  machine-wide clean-up (2026-11-04: a worker's `docker volume prune` removed 54 unused volumes of every project).
- Lint, format, types: `npx oxfmt <paths>`, `npx oxlint --deny-warnings <dirs>`, `npx tsc --noEmit -p apps/<x>`.
- Tests: `npx vitest run <paths>` from the repo root. Run only the suites your change touches, plus
  `apps/api/test/security` when the schema changes. Browser tests (RUNBOOK, `pnpm --filter @questify/web e2e`):
  **never run the full browser suite locally** (Dhia, 2026-11-02: it takes 30+ minutes, heats the PC, and CI runs it
  on every push for free). After a fresh web build and `pnpm --filter @questify/web e2e:api`, run once with one worker
  only `layout.spec.ts` plus the specs of the area you changed (`node scripts/ci-scope.mjs` names them, or the specs
  you touched); at most one targeted rerun.
  `npx expo export` when app screens change.
- **Screens you change must be seen.** Capture each changed screen at 390 and 320 wide (web pages also at 1440), Arabic and English, with
  reduced motion once, and look at the pictures before you report.
- Before reporting a task done, run the full `npx vitest run` ONCE with both URLs set, into a log file, and read
  only the summary line: list-style guards (`test/db/rehearsal.int.test.ts`, the security suites, the community gate
  map) fail on any new table or function. Between edits run only the touched suites, types and lint; do not re-run
  the full suite after each small fix (CI is the full gate).
- A new owner-only event switch adds one "Only the owner can change this." note: update its count in
  `apps/web/e2e/organizers.spec.ts` and run that spec.
- **Never run Stryker or any mutation testing locally** (ADR-174: about 18 GB, can crash the PC). It runs on
  GitHub (`.github/workflows/mutation.yml`), started by the coordinator. In your reply list the mutation target
  globs: core code only, only files this task changed. When results come back, kill survivors only while a file
  is under 90%.
- Avoid heredocs with nested quotes in Bash (they break here); write scripts to files instead.

## Finishing
1. All checks green. Tick the task in `docs/TASKS.md` with a short "Done <date>" note; update the docs the task
   touches (API.md, DATA_MODEL.md, SRS amendments, notes on later tasks).
2. Add one dated bullet to `docs/_blueprint/STATE.md` (same style as the others) and fix its "Next" list.
3. Commit (imperative subject ≤72 chars, no AI attribution lines). Several commits are fine.
4. Reply to the coordinator in ≤15 lines: what shipped, tests run and results, ADRs/Qs added, mutation globs
   (tier A ledger and access code only), anything left. You are usually not resumed after a review; if you are, fix
   the BLOCKER/MAJOR findings only and commit. MINOR and NIT findings are not yours to fix: the coordinator lists
   them in `docs/FOLLOWUPS.md`.
5. Do not split the task into slices on your own unless each slice delivers value alone; say so in the reply.

- A worktree gets its own `pnpm install --offline`. Never link its `node_modules` to the main checkout: a later `pnpm` call
  installs through the links and repoints the main checkout at the worktree (2026-11-06).
