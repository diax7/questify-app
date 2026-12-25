# Questify — Agent Instructions

Questify gamifies events. Attendees complete quests at an event (scan a QR code, finish a challenge,
submit something, vote, answer a question), earn the event's points, climb a live leaderboard, and
redeem points for real prizes. Organizers run everything from an admin dashboard. One app serves
any organizer anywhere; Saudi Arabia is the first market (Arabic + English, RTL).

## Current phase: BUILD (planning ended 2026-10-19, ADR-108)

- The plan is approved (`docs/_blueprint/STATE.md`). Build in the order of `docs/TASKS.md`; pick up the
  next unchecked task. Never build what `docs/SCOPE.md` excludes.
- Process: `docs/TASKS.md`, run in coordinator mode (below) with the `cto-cycle` reviews. GitHub Spec Kit is not used. Standards: `docs/QUALITY_BASELINE.md`; code rules: `docs/rules.md`.
- **Running now: the finish program** (owner, 2026-12-24; ADR-844; plan `docs/plans/2026-12-24-finish-program.md`), on branch
  `questify/expedition`. It takes precedence over the task order and the cost rules below. Nothing on this branch is pushed, merged,
  deployed or submitted to a store until the owner says so.
- Docs stay alive: any idea, change or discovery lands in a doc in the same session. A disagreement
  between code and docs goes to `docs/OPEN_QUESTIONS.md`, never a silent override. Tick finished tasks in
  `docs/TASKS.md`.

## How work runs: coordinator mode (Dhia, 2026-10-24; replaces "one task per session" of 2026-10-21)

The main session is the **coordinator**. It does not build tasks itself; it runs them one after another:

1. **A fresh worker per task** (Agent tool; model and reasoning policy below), pointed at
   `docs/agents/WORKER_BRIEF.md` and the task id. Prompts stay short: point at files, don't restate them.
   Workers reply in ≤15 lines. **Never resume a worker whose context is large** (about 200k tokens or more): the
   next task gets a new worker, and fixes after a review go to a fresh Sonnet worker given only the findings and
   the files, or the coordinator makes a one- or two-line fix itself (ADR-355).
2. **Three tiers, one review per task (ADR-355, Dhia 2026-10-28).**
   - **Tier A**, the true core: points and XP ledger, sign-in, tenant isolation, redemptions and prize handover,
     admin powers, wallet signing, signed QR/NFC proofs, and code that stores or sends personal data outside.
     A plan and a plan review, the build, one code review, then mutation. Strongest model.
   - **Tier B**, everything else with logic (pages, standard features, push producers, most routes): a mid-tier
     build and one mid-tier code review. No plan review, no mutation. CI is the full gate.
   - **Tier C**, docs, copy, config and small fixes: no review.
   - **All tiers**: every review runs in a fresh session or subagent, never the code author. Fix **BLOCKER and MAJOR**
     findings now; **MINOR and NIT go to `docs/FOLLOWUPS.md`**, cleared in one cheap batch about every five tasks.
     Re-review only after a BLOCKER, and only the changed part. Reviewers use `docs/agents/REVIEW_BRIEF.md`.
3. **Mutation testing on GitHub, ledger and access code only** (ADR-174, ADR-355): never locally; one
   `mutation.yml` run per three tier A tasks, dispatched one at a time (a new dispatch cancels the running one);
   a file is chased only while it is under 90% and holds ledger, sign-in, tenant isolation or redemption logic;
   one chase round at most, and equivalent survivors are noted, not killed.
4. **The coordinator pushes `main`** after each finished task (workers commit, never push) and keeps CranL and
   demo builds in step when Dhia asks.
5. **Short messages.** Brief status to Dhia; read only the part of a file that is needed. When the coordinator's
   own context gets long it is summarized automatically and the work carries on; no `/clear` between tasks.
6. **Dhia is the product manager; the coordinator is the developer** (Dhia, 2026-10-27). Workers take the
   recommended option and record it as a Proposed ADR and an OPEN_QUESTIONS entry; once the work is reviewed, the
   coordinator decides it (`Accepted (developer, delegated by Dhia, <date>)`), asking the `cto` agent when a second
   opinion is needed. Technical calls (config, dependencies, alerts, task order, review-recommended fixes) are never
   put to Dhia; only product direction and actions only he can do go to him.
7. **Whenever Dhia's interaction or input is needed** (an action only he can do, an approval, a choice, a
   credential, a test on his phone), the coordinator asks with the **AskUserQuestion** tool, never buried in a
   status message, and makes clear what is needed and why. Work that doesn't depend on the answer keeps going.
8. **Cost is visible and bounded** (ADR-355). Each finished task's STATE bullet carries its CI minutes and a rough
   agent-token figure. A worker runs the full test suite once per task, not after each fix; touched suites, types
   and lint in between. Do not split a task into slices unless each slice delivers value alone. A finding that
   repeats across tasks becomes an automatic check or a `docs/rules.md` line, not another review item.

**Models and parallel work (owner, 2026-12-24; ADR-844, replaces ADR-265 and the two-builder cost cap for the finish program):** quality
first, cost second. Use the strongest available model for design, core builds and every review; a mid-tier model only for mechanical edits.
ChatGPT Astra makes pictures that cannot be made in code. Several builders may run at once when their files do not overlap, each in its own
worktree. Three limits stay, because they protect the machine and the result: one full test suite at a time (the test database is shared), no
mutation testing locally, and a review is never done by the author of the change. A worker runs the full suite once into a log file and reads the
summary line; no polling.

## Read order at the start of every session

1. `docs/_blueprint/STATE.md`: where the project stands and what comes next
2. `docs/PROJECT_BRIEF.md` and `docs/SCOPE.md`: what we are building and what we never build
3. `docs/SRS.md` and `docs/FEATURES.md`: what it must do
4. `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/API.md`, `docs/SECURITY.md`, `docs/CONFIGURABILITY.md`
5. `docs/rules.md` and `docs/QUALITY_BASELINE.md`
6. `docs/TASKS.md`: pick up the next unchecked task
7. `docs/README.md` is the map of every file

## How the docs are kept

- **Raw input first goes to `docs/INBOX.md`**, dated, close to the user's words. Then it is
  processed into the right doc and marked processed. Nothing the user says is lost.
- **Decisions go to `docs/DECISIONS.md`**. A decision is `Accepted` only when the user said so.
  Claude's recommendations are `Proposed` until then.
- **Unknowns go to `docs/OPEN_QUESTIONS.md`**, never as TODOs inside other docs.
- **Requirement IDs (`FR-###`, `NFR-###`) are permanent.** A removed requirement's ID is never
  reused.
- **Design references from the user** go in `docs/design/references/`, each indexed in
  `docs/design/REFERENCES.md` with what to take from it.
- **Update `docs/_blueprint/STATE.md`** at the end of every working session.

## Product principles (apply to every requirement and design)

1. **Configuration over code.** Anything an organizer or Questify admin may want to change
   (features on/off, currency name, quest types, rewards, branding, copy) is data edited from the
   admin dashboard, not a code change or a store release.
2. **Store-compliant from the first submission.** `docs/STORE_COMPLIANCE.md` is a gate. A feature
   that conflicts with it is redesigned, not shipped and hoped for.
3. **Arabic is first-class.** RTL layout, Arabic typography and Arabic microcopy (use the
   `ux-araby` skill) are designed in from the start, not translated afterwards.
   - Fonts: Fraunces for short headings, DM Sans for text, Noto Arabic in both roles, bundled as `JournalHeading`, `JournalBody` and
     `JournalLabel` (ADR-843; replaces ADR-017).
   - Numbers always use Western digits (0–9) in both languages (ADR-018).
4. **`docs/design/LANTERN_TRAIL.md` is the design source of truth** (ADR-843, ADR-844): warm paper, dark ink, palm green for actions, brass
   for value, a handmade Najdi oasis world, purposeful motion. One picture has one meaning. The brand deck
   (`docs/design/references/Questify-brand-deck.pdf`, ADR-013) is mood reference only. No generic AI-template look.
5. **No explaining text (ADR-370).** Titles, labels, icons and pictures explain; a rule a person truly needs goes behind `InfoTip`. An empty
   screen gets a picture and one action, never a paragraph.

## Hard rules (docs/rules.md has the detail)

1. Authorize on the server for every action; the client is untrusted.
2. Deny by default: every table, function and storage area is closed to the public in the change that
   creates it, with an outsider test.
3. Personal data stays in Saudi Arabia and out of logs, errors and push text.
4. Every user-facing string exists in Arabic and English; check right-to-left; Western digits.
5. Every outside call has a timeout, a safe retry and a fallback.
6. The points record and audit logs are append-only; unsafe actions take an idempotency key.
7. Configuration is data and never downloads a feature; `docs/STORE_COMPLIANCE.md` is a gate.
8. `docs/` is the source of truth; a new dependency needs a reason.

## Quality bar

Max on the core (points and XP ledger, sign-in, tenant isolation, prize handover, wallet signing, signed
QR/NFC proofs, admin powers); Standard everywhere else. Security target: OWASP ASVS 5.0 L2 for the core,
L1 elsewhere, MASVS for the app (`docs/QUALITY_BASELINE.md`).

## Tech stack (summary; reasons in docs/TECH_STACK.md)

- Player app: Expo SDK 57 (React Native) + TypeScript, development builds, EAS Build and Submit.
- Server: Node 22 + Fastify, one modular monolith; PostgreSQL with a shared schema and row-level security;
  Redis-compatible ranking cache; in-process scheduled ticks over PostgreSQL with leases (ADR-333, ADR-345; pg-boss
  only if a job later needs it).
- Web: one Next.js app (event page, station, big screen, dashboard, console).
- Hosting: CranL Pro, `riyadh-1` (ADR-107). SMS: Msegat (ADR-103).

## Architecture (summary; detail in docs/ARCHITECTURE.md)

Clients call an internal REST API (`/v1`). Every quest scan is one database transaction that writes the
completion, the append-only ledger entry and the score. Rankings live in the cache and are rebuilt from
the ledger. Workers send SMS, email and push. Configuration is composed on the server and cached on the
phone with a last-working copy.

## Tooling for this project

- Library and framework docs: context7. Web and market research: Exa.
- Planning runs on the `blueprint` skill. Its stage files are read when each stage starts.
