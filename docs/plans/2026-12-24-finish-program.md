# The finish program

Goal: everything promised for the first version works, looks and feels finished for players, operators, organizers and the Questify team, and the app is ready to submit
to the App Store and Google Play. Decision: ADR-844. Design: `docs/design/LANTERN_TRAIL.md`.

## Phases

| Phase | What | Done when |
| --- | --- | --- |
| 0 Baseline | Backup of the branch, a full test run, captures of every screen in both languages | A later change can be compared with this one |
| 1 Audit | Independent read-only audits: player event journey, player profile and operator, organizer dashboard, console and public pages, backend and security, app code and store rules, feature coverage, tests and docs, copy | Findings have a place in the code, a severity and a fix; they are merged into one ordered list |
| 2 Foundation (T-817) | Art registry and new art, motion kit, shared screen skeleton and states, richer synthetic demo event, briefs and docs | The guard tests pass, and every builder can compose a finished screen from shared parts |
| 3 Build by area | T-818 player event journey · T-819 player profile, onboarding, operator · T-820 organizer dashboard · T-821 console, public pages, venue screens · T-822 backend and reliability fixes · T-823 store readiness | Each area passes a code review and a separate design review, in Arabic and English |
| 4 Verify (T-824) | Full tests, browser journeys, accessibility, 320 to 1920 wide, reduced motion, performance, a fresh private preview | No open BLOCKER or MAJOR, or it is on the owner's list with a reason |
| 5 Release | The owner's accounts, legal details, signed builds, test phones, store forms | The owner decides |

## Rules for this program

- Builders work in separate worktrees on files that do not overlap. The coordinator integrates into `questify/expedition` and runs one full suite at a time.
- Foundation first: a screen is not redesigned with one-off pictures, colours, timings or empty states.
- A finding that repeats becomes a guard test or a line in `docs/rules.md`.
- What only the owner can do goes on one short list early, not at the end.

## Outside this program

Penetration test by an outside party, lawyer review of the legal texts, SMS sender registration, real-phone rehearsal and production hosting. They need people, accounts or
money, and they stay open in `docs/TASKS.md` with their owner.
