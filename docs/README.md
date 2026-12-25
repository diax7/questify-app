# The documents, on one page

**Now:** [`_blueprint/STATE.md`](_blueprint/STATE.md) (where we stand) · [`TASKS.md`](TASKS.md) (what is open) ·
[`OPEN_QUESTIONS.md`](OPEN_QUESTIONS.md) · [`FOLLOWUPS.md`](FOLLOWUPS.md) (small findings) ·
[`INBOX.md`](INBOX.md) (the owner's words, by date) · [`plans/`](plans) (one file a task)

| I want to know | Read |
| --- | --- |
| What we build, and what we never build | [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md), [`SCOPE.md`](SCOPE.md), [`FEATURES.md`](FEATURES.md) |
| What exactly it must do, and whether it is built | [`SRS.md`](SRS.md): the numbered requirements, and in section 5 the state of each with its test |
| How it looks and moves | [`design/LANTERN_TRAIL.md`](design/LANTERN_TRAIL.md) |
| Which screens there are, and their rules | [`UX_FLOWS.md`](UX_FLOWS.md), then [`ux/`](ux) |
| Which screen parts the web has, with examples | [`design/WEB_PARTS.md`](design/WEB_PARTS.md) |
| Which screen parts the app has, with examples | [`design/APP_PARTS.md`](design/APP_PARTS.md) |
| The right word, in both languages | [`design/ARABIC_GLOSSARY.md`](design/ARABIC_GLOSSARY.md) |
| Why something is the way it is | [`DECISIONS.md`](DECISIONS.md): `grep -n "^## ADR-" docs/DECISIONS.md` lists them all |
| How the parts fit | [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DATA_MODEL.md`](DATA_MODEL.md), [`API.md`](API.md), [`TECH_STACK.md`](TECH_STACK.md), [`INTEGRATIONS.md`](INTEGRATIONS.md), [`CONFIGURABILITY.md`](CONFIGURABILITY.md) |
| How to write code here | [`rules.md`](rules.md), [`QUALITY_BASELINE.md`](QUALITY_BASELINE.md), [`TEST_STRATEGY.md`](TEST_STRATEGY.md) |
| How to release and go back | [`RELEASE.md`](RELEASE.md) |
| What the production server must provide | [`SERVER.md`](SERVER.md) |
| How to run it and what to do when it breaks | [`RUNBOOK.md`](RUNBOOK.md), [`SLO.md`](SLO.md) |
| How it is protected | [`SECURITY.md`](SECURITY.md), [`security/`](security) |
| How to keep it fast, and what was measured | [`PERFORMANCE_AUDIT.md`](PERFORMANCE_AUDIT.md), [`evidence/`](evidence) |
| What the stores ask | [`STORE_COMPLIANCE.md`](STORE_COMPLIANCE.md), [`store/`](store), [`compliance/EXPO_SDK_CHECK.md`](compliance/EXPO_SDK_CHECK.md) |
| The legal texts | [`legal/`](legal) |
| The business | [`BUSINESS_MODEL.md`](BUSINESS_MODEL.md), [`PRICING.md`](PRICING.md), [`GO_TO_MARKET.md`](GO_TO_MARKET.md), [`METRICS.md`](METRICS.md), [`ROADMAP.md`](ROADMAP.md), [`RISKS.md`](RISKS.md), [`research/`](research), [`marketing/`](marketing) |
| How to show it on a phone | [`demo/PHONE_DEMO.md`](demo/PHONE_DEMO.md) |
| How agents work here | [`agents/WORKER_BRIEF.md`](agents/WORKER_BRIEF.md), [`agents/REVIEW_BRIEF.md`](agents/REVIEW_BRIEF.md) |
| What happened before | [`archive/`](archive): the work log, finished tasks, answered questions, planning reviews |

**Rules.** `STATE.md` stays under 80 lines: replace, never append. A finished task moves to `archive/tasks-done.md`, an answered
question to `archive/questions-answered.md`, in the commit that finishes it. `plans/`, `rules.md`, `RUNBOOK.md`, `SLO.md`, `FOLLOWUPS.md` and `legal/` never move:
frozen migrations and tests name them. Pictures of screens stay out of git.
