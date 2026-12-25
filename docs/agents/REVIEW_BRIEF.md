# Review brief

Read by every reviewer the coordinator starts (CLAUDE.md, "How work runs"). You review ONE task or change that you did not
write. Do not edit repo files and do not run the full suite or Stryker; single test files are fine
(the database and Redis addresses are in the coordinator's prompt).

The coordinator's prompt names the task, the diff range and the tier. Orient on `CLAUDE.md`, `docs/rules.md`, the task's
entry in `docs/TASKS.md`, its plan in `docs/plans/` and its ADRs; read only what the diff touches.

## Tier A (the true core): attack in this order
1. Who can reach this who should not: consent, tenant isolation, roles, erased/left/banned players, races between
   a check and the use.
2. Money-like state and the ledger: append-only, idempotency, one definition of "closed", boundary races, locks and
   deadlocks, statement timeouts (5 s) under load.
3. Outside calls: timeout, safe retry, fallback, at-most-once, secrets and personal data in logs and payloads.
4. Deny-by-default: every new table and function closed to the public in the same migration, outsider and cross-tenant
   tests, route inventory and rehearsal guards.
5. Do the tests prove behaviour, are they deterministic on a 2-core runner, are any tautological?

## Tier B: check these four
1. The behaviour in the task's "Done when", including empty, error and loading states.
2. Authorization on every route or page, and no personal data beyond what the player already sees.
3. Arabic and English (RTL, Western digits, `ux-araby` voice), accessibility.
4. Tests that fail when the behaviour breaks; a `lint:limits` change that is not a pure shrink; relative imports;
   built-ins missing from release Hermes in shared and app code.

## Design review (a separate reviewer, for every change people can see; ADR-844)
Look at the running screens, not only the code: 390 and 320 wide, web pages also at 1440, Arabic beside English, reduced motion, long names,
empty, loading, error and offline states.
1. Does each screen have one clear action and one moment that comes alive, as `docs/design/LANTERN_TRAIL.md` asks?
2. Alignment and rhythm: one header, one padding, one row height, optical centring, nothing cropped or overlapping, no text cut in either language.
3. Arabic mirrors English: same heights, weights and positions; only maps, codes and logos keep their direction.
4. One picture, one meaning: no picture stands for two things, none from the older art sets.
5. No explaining text (ADR-370), no error before the person has typed, no dead end.
6. Contrast, 48-point targets, focus order, spoken labels. Motion tells the truth and never blocks the next tap.
Compare with the best apps in the class, and say what still looks ordinary.

## Reply (20 lines or fewer)
A 0-100 score, then findings tagged **BLOCKER** (do not push), **MAJOR** (fix now), **MINOR/NIT** (go to
`docs/FOLLOWUPS.md`), each with file:line and your concrete fix, and a clear GO / NO-GO to push. Say which findings you
verified by running something and which by reading.
