# Server work behind the console, the venue screens and all emails (plan)

Tier A (new admin reads, a changed session rule, a public screen surface, a new owner write). Migrations **0220 to
0224** (new; 0203 is the newest applied one, 0204 to 0219 belong to two other builders). Branch `questify/expedition`,
nothing is pushed or deployed. Specs: `questify-review/v4/audit/console-public.md` 3 (a), (f) 5, (g), (h);
`audit/organizer.md` 5a; `audit/player-global.md` 3.0; rulings R5 and R17 and section 2 of `RULINGS.md`.

Plan review: 87/100, two MAJOR, no BLOCKER. All of its findings are folded in below (marked "review").

## 0. Rules for every item

- A new function is `LANGUAGE plpgsql`, `SECURITY DEFINER` only where it needs rights the caller lacks, `SET search_path
  = public, pg_temp`, and the same migration says `REVOKE ALL ... FROM PUBLIC` and `GRANT EXECUTE ... TO questify_app`.
  A helper that only other functions call gets the `REVOKE` and no `GRANT`. Nothing gets a new table grant.
- I restate seven functions: `big_screen_scenes_ok`, `big_screen_plan`, `big_screen_json`, `set_big_screen`,
  `screen_ranking`, `device_view` (0221) and `admin_legal_publish` (0224). A file from 0204 to 0219 that lands later and
  restates one of them would win on a database already at 0224 and lose on a fresh one (review). So the list is in my
  report for the coordinator, and I compare with the folder before my file moves in and again before the code review.
  Drafts run on my own database first.
- Every route goes into `routes.int.test.ts`; every new function into `outsider.int.test.ts` and
  `cross-tenant.int.test.ts`. Answer shapes are open `z.object`s in `packages/shared`, so a reader accepts new fields.
- `docs/API.md`, `docs/DATA_MODEL.md` and `docs/SECURITY.md` change in the commit that changes the behaviour.

| # | Item | Migration | Who may call | What an outsider gets |
|---|---|---|---|---|
| 1 | `GET /v1/admin/overview` | 0220 | active platform admin | 404 (console hook), `QE403` in SQL |
| 1 | `GET /v1/admin/activity` | 0220 (index) | active platform admin | 404, no rows (`audit_read` policy) |
| 2 | `x-questify-background: 1` | none | any staff session | the header opens nothing; 401 as today |
| 3 | scenes `join`, `sponsors`; `recent`; `join` in the state | 0221 | a paired screen of that event | 401 `DV401` |
| 4 | `GET .../analytics/activity`, `limit` in `/control` | 0222 | the event's team (owner, editor in scope) | 404 `AN404` |
| 5 | Email shell, 27 emails | none | nobody calls it | nothing |
| 6 | Legal publish refuses `{{` | 0224 | active platform admin | as today |
| 7 | `PATCH /v1/organizers/:id` | 0223 | the owner | 404 stranger, 403 editor, `QE403` in SQL |
| 8 | `details.stores` on the 426 | none | everyone | two public store links |

## 1. Console overview and admin log

### 1.1 `GET /v1/admin/overview`

Files `apps/api/src/console/overview.ts`, shape `packages/shared/src/platform/overview.ts`, route in
`console/platform-routes.ts` (inside the console scope, whose hook answers 404 to anyone but an active admin). One
transaction inside `door()`. Limit: 60 a minute for each admin (`console_overview`).

Answer, as the ruling fixes it. Event names are `{ ar, en }` (either may be null), organizer names a string, times ISO:

```
{ at,
  queues: { activation, features, invitations, flags, tickets: { count, oldestAt },
            reports: { count, oldestAt, urgent },
            readiness: { count, oldestAt: null, nextAt }, content: { count, oldestAt: null } },
  live: [{ id, name, organizer: { id, name }, players, limit, entriesHour, endsAt }], liveTotal,
  soon: [{ id, name, organizer: { id, name }, startsAt, open }],
  health: [{ key, state }],
  activity: [{ id, at, action, event: { id, name } | null, organizer: { id, name } | null }] }
```

**SQL.** Two new doors (definer, first line `PERFORM console_admin()`): `console_queues()` for the six counts and
`console_live()` for the live events. Counts, times and names of events and organizers only.

| Part | Rule (the same rows the queue's own page lists; a test compares them) |
|---|---|
| activation | `event_activation_request` `state = 'pending'`, `min(requested_at)` (index `event_activation_queue`) |
| features | `feature_request` `status = 'open'` and the event has no such add-on yet, `min(requested_at)` |
| invitations | `invitation_campaign` `state = 'requested'`, `min(requested_at)` |
| reports | open `content_report` grouped by reported item; `urgent` = items with an urgent report; `min(created_at)` |
| flags | open `flag`, `min(raised_at)` |
| tickets | `ticket` `queue = 'questify' AND status = 'open'`, `min(created_at)` |
| live, liveTotal | live now (`event_status_now`), not suspended (`event_suspended`, a paused organizer included), not the App Review demo's organizer (as `console_numbers`); most points entries in the last hour first, then the soonest end; 8 rows. `players` = `event_seats`, `limit` = `player_limit`, `entriesHour` counted up to 100,001 (as `console_health`) |

They are doors because these tables have no grant for `questify_app` (reports, tickets, flags, invitations), and the demo
is only known through `review_demo`. They return no player, no text, no reporter, no ticket.

- `soon` and `queues.readiness`: the existing `readiness_soon()` with the shared `evaluateReadiness`. `count` = events
  with a blocking item, as the readiness page lists them. That list also holds drafts whose start has passed, so
  `nextAt` = the first start **from now on** among them, and `soon` = the first five that start from now on (review).
  `open` = blocking plus warning items. No second copy of the rules in SQL.
- `queues.content`: the existing `daily_console(today, today)`; `count` = how many of the challenge, the Arabic word and
  the English word have `warn` (0 to 3).
- `health`: `console_health()` with `evaluateHealth`, only `key` and `state` of each tile. Only that call is timed for the
  database tile, as on the Health page (review).
- `activity`: section 1.2's query, 8 rows, without the admin, the target and the reason.

**Cost** (review), measured with 980,000 points entries (195,000 of them in the last hour), 20 live events, 100 coming
ones with 4,000 quests and 200,000 audit entries, on this machine while it was very busy (load 40): the six counts 3 to 9 ms;
the live list 1.2 s; `console_health` 0.5 s; `readiness_soon` 0.2 s; `daily_console` 10 to 100 ms. The overview feeds the
menu of every console page, so:

- the counts and the strip are read each time (an admin who has just closed a report must see the number fall);
- live, soon, readiness, content and health are kept for 30 seconds in the process (the pattern of `DONE_CACHE_MS` in
  `control.ts`, concurrent readers share one run). The kept value is the same for every admin. It is used only after
  `console_queues()` has checked this caller in the same transaction, so it never answers anyone the database refused.
  A failed run is forgotten at once.

**Privacy.** The strip says what happened, never who did it. No admin, no player, no reason. So the read writes no
audit entry (spec). A test asserts that the answer holds no admin id and no email.

### 1.2 `GET /v1/admin/activity` (the Admin log, R5)

Files `console/activity.ts`, shape `packages/shared/src/platform/activity.ts`. Limit 60 a minute for each admin
(`console_activity`). Query: `adminId`, `organizerId`, `eventId` (uuid), `action` (a dotted action name), `from`, `to`
(`YYYY-MM-DD`, whole days in Riyadh, both included), `views=1`, `cursor`, `limit` (1 to 100, default 25). Anything
else is 400.

```
{ entries: [{ id, at, admin: { id, name } | null, action, target: { type, id | null },
              organizer: { id, name } | null, event: { id, name } | null, reason: string | null, support: boolean }],
  next: string | null }
```

- **Which entries.** `actor_type = 'admin' OR support_grant_id IS NOT NULL`. The second half is a decision: a change an
  admin makes inside an organizer's event through a support grant is stored as `staff` with the grant's id (trigger
  `audit_stamp_support`). Leaving those out would hide the most sensitive admin work from the admins' own log.
  `support` is true for them.
- **Views left out by default:** `console.*_read`, `console.players_search`, `marketing.consent_read`,
  `support.viewed`. `views=1` or an explicit `action` shows them, so "who looked" can still be answered. One read stays
  in the default list: `console.player_contact_read`, an admin opening a player's phone or email (review).
- **`admin.name`** is the account's email: admin accounts have no other name (as `/admins`).
- **`target.id`** is returned only when it is a uuid or a number, or when the type is a key of our own code
  (`legal_document`, `platform_setting`, `message_template`, `help_article`, `translation`, catalog items). Entries of
  the word lists keep the word itself in `target_id` (`username_word`, `full_name_allow`): an abusive word or part of a
  person's name. Those answer `id: null`.
- **`reason`** only for the actions whose reason is about an organizer, an event, an item or a staff session: the five in
  `REASON_ACTIONS` plus `support.opened`, `staff.session.force_end` and `staff.session.end_all`. A reason typed about a
  player (a ban, an erasure) can name them, so it stays on that player's page, whose reads are audited.
- **Never** `before`, `after` or `request_id`. A test asserts it on an entry that holds all three.
- **Audit.** Every read, each page of it, writes `console.activity_read` with the filters used (ids, an action name, dates),
  never what was shown. It is a "view", so it does not flood the log it belongs to.
- **SQL.** One plain query in the admin's seat. `audit_log`, `staff_user`, `event` and `organizer` already have admin
  branches in their policies. The filter above is written in the query too: the policy is the second wall. Order
  `audit_log.id DESC`; the cursor is the last id (bigint, checked).
- **Index** `audit_log_admin_idx ON audit_log (id DESC) WHERE actor_type = 'admin' OR support_grant_id IS NOT NULL`. The
  spec's predicate has only the first half; the second is needed for the rule above. Checked with `EXPLAIN` as
  `questify_app` on 200,000 entries of which 95 % are views: the default page and the strip both use it. Building it
  stops every writer of `audit_log` until the file commits (ADR-816's note), so it is the last statement of 0220, and
  the RUNBOOK gets a line: deploy 0220 in a quiet minute (review).
- **History words.** The page uses the words of `console-history.ts`. Its test scans the API for audit writers and for
  every `row.action`, so it needs one line for `console/activity.ts` and the words of `organizer.rename` (section 7). I make
  those two small edits myself and commit them at once, because the test fails without them (review).

Tests: counts equal each queue's own page; live order, limits, demo and suspended left out; readiness and content
counts, a draft whose start has passed; the kept part is not served to a caller the database refuses; a non-admin, an editor and an anonymous caller get 404; the overview writes no entry and the log writes one for
each page; every filter; the cursor neither repeats nor skips; a support edit is in the log; a word-list entry has no
word; a player ban shows no reason.

## 2. Timer requests never renew a staff session (CP12)

`requireSession` (`auth/staff-guard.ts:130`) is the only caller of `authenticate` (`auth/session.ts`), which renews with
`touchSession` once a minute. It passes `{ background: request.headers["x-questify-background"] === "1" }`;
`authenticate` skips `touchSession` when it is set. Nothing else reads the header.

- It can only shorten a session, so anyone may send it. The idle limit (15 minutes for admins, 30 for staff), the longest
  life and every other check run first, exactly as today: an expired session still answers 401 with the header.
- It needs the web's `forward-headers.ts` to pass the header on. That file belongs to a web builder: a request in my
  report. Until then nothing changes.

Tests: with the header `last_seen_at` stays; without it moves; a session idle past its limit is 401 with the header; any
other value of the header counts as an ordinary request.

## 3. Venue screens (R17), migration 0221

| Function | Change |
|---|---|
| `big_screen_scenes_ok` | up to six of `ranking, join, community, poll, photo, sponsors`, no repeats. The table's CHECK uses it; every saved list stays valid |
| `screen_scene_offered(ev, scene)` (new helper, no grant) | ranking: `ranking_on`; join: `join_methods` holds `qr` or `link` and the event is not ended or archived; sponsors: the event has one; others: yes |
| `big_screen_plan` | the saved list, or the new default `ranking, join, community, poll, sponsors`, without what is not offered now (today only the ranking is taken out) |
| `big_screen_json` | `offered` = the six scenes in the default order with `photo` before `sponsors`, without what is not offered |
| `set_big_screen` | refuses a scene that is not offered: `BS422` with `join_off` or `no_sponsors`, as `ranking_off` today |
| `screen_join()` (new) | below |
| `screen_sponsors()` (new) | below |
| `screen_ranking` | also `recent` |
| `device_view` | also `join` |

A saved list is not touched: only events that never saved one get the new default. A list that names `sponsors` keeps it
while the event has none, and shows it again when one is added.

**Answers.** Every scene today is an object with `shut` (null, or why nothing shows). The route, the 2-second cache and
the web's reader (`sceneAnswerOf`) all depend on it, so the ruling's short forms become:

```
join      { shut: null, code: "ABCD" }   |  { shut: reason, closed: reason }
sponsors  { shut: null, sponsors: [{ name: { ar, en }, tier, logo: url | null }] }  |  { shut: reason }
ranking   ... as today, and recent: number
GET /v1/device   ... as today, and join: string | null
```

`reason`: `event_ended`, `feature_off` (both as today), `join_off` (neither QR nor link allowed), `not_open` (a draft:
nobody can join it, so the hall must not be told to). A full event keeps showing its code: the join page offers the
waiting list. The shapes go to `packages/shared/src/screen/scenes.ts` in the first commit, so the web's builder reads
the same file.

- `screen_join()` and `screen_sponsors()`: definer, first line `screen_event()`, which knows the event only from the
  paired device's token (`DV401` for no device, a kiosk or a station; `ES423` for a suspended event). No argument, so no
  other event can be asked for.
- `join` in the state: the event's code when `code` is an allowed method, the event is scheduled or live,
  `screen_view_shut(ev)` is null and the event is not suspended (`event_suspended`, which also covers a paused
  organizer); null otherwise and for a kiosk or station. `device_view` does not look at a suspension today, while every
  scene and every join does, so without this check a suspended event's screen would still get its code (review, MAJOR).
- The scene returns the code also where typing it is refused (only QR or link allowed), because the QR holds it.
  `scenes.ts` says so next to the shape: the code is printed as text only when the state's `join` is set (review).
- **Consequence of R17:** a screen that is paired and shows the default list now
  shows the code of a private event in its own hall. The team paired that screen and can take the scene out.
- `screen_sponsors()`: name (the other language when one is missing), tier, order as `member_sponsors`; the logo only
  from a stored `logo` image of the same event. It returns the storage key to the API, which signs it as the photo
  scene does (`stableWallUrl`, 120 seconds) before the answer is kept; the key and the image's id never leave the server.
  Without storage `logo` is null and the names still show. At most 100 sponsors exist in an event.
- `recent`: finished quests of the event in the last 10 minutes, counted up to 10,000 over
  `quest_completion_event_recent_idx`. One number: no player, no quest.
- Device limits stay (30 state and 40 scene reads a minute); the 15-second turn stays.

Tests: the default for an event with nothing saved, each `offered` rule, six accepted and seven, repeats and unknown
names refused, both new refusals; join for open, ended, draft, code-only and suspended events; sponsors in order with
and without logo and storage, no key in the answer; `recent` leaves out other events and older ones; `join` in the state
by method, status and kind of device, and null for a suspended event, a paused organizer and the add-on switched off;
a device of another event never sees this one. The four suites that pin the old
list change with it.

## 4. The `activity` panel, migration 0222, and `limit` in `/control`

`analytics_activity(target_event uuid)`: `award_event_of` first (`AN404` for another organizer's event or one outside an
editor's limit), then counts only:

- finished quests of the event without those a removal took back (the `removed` list of `analytics_quests`), grouped by
  `date_trunc(unit, created_at AT TIME ZONE ev.timezone)`: `completions` = rows, `players` = distinct enrollments;
- `unit` = `hour` while the first and last lie within 7 days, else `day`. (Participation changes at 2 days. Here the
  chart is "per hour, today", and a three-day conference needs hours: 168 points at most.)
- hours or days with nothing are there with zeros, from the first to the last, the newest 400 at most, so a chart never
  draws a line across a night. `at` = `YYYY-MM-DDTHH24:MI` in the event's zone, as the other panels;
- an event with no finished quest answers `{ unit: "hour", series: [] }`.

Cost (review): 1.7 s for an event with 600,000 finished quests on this machine under load, where `analytics_quests` takes
0.1 to 0.3 s and `analytics_participation` 0.2 to 0.7 s. It grows with the event, so 60,000 finishes take about a tenth. The
statement limit is 5 s and the page asks every 5 minutes. No cache. (Corrected by the code review: no rate limit covers the
team's reads of any panel, as this plan had assumed. Sharing an event's answer for 30 seconds is a follow-up.)

It becomes the fourth entry of `ANALYTICS_PANELS` with an open schema; route, access and limit come from the existing
`/analytics/:panel`. The index is there (0096).

`limit` in `GET .../control`: after `control_feed` has accepted the caller, `SELECT player_limit FROM event WHERE id = $1
AND organizer_id = app_organizer_id()`. The organizer filter is needed: the row policy also opens other organizers'
public events to a read. Null when the event has no limit. It is read each time, outside the 30-second cache.

Tests: hours, days, zeros, the zone, removals, two finishes by one player in one hour, another organizer, an editor
outside their events, an empty event; the limit for none, soft and hard, and a foreign event.

## 5. Emails

`auth/email/shell.ts` makes every email. Templates give plain strings; the shell builds both copies:

```
mail({ lang, title: { ar, en }, ar: { lines, button?, second?, note? }, en: { ... }, code? }) -> { subject, text, html }
```

- **Safe by construction.** The shell escapes every string (`& < > " '`) and is the only place that writes a tag. Names
  written by outsiders (organizer, event) also lose direction and control characters and sit in `<bdi>`. A link must
  parse as `https:` or `http:` (which of the two is the start-up configuration's business, so a wrong setting can never
  stop a sign-in code at sending time; review), else the shell throws. No template can pass HTML.
- **Look.** One 600 px table, inline styles, "Questify" as text on pine, no picture, no font, no script, no remote
  address except the button's link. One code (32 px, letter spacing by style so it copies as six digits, left to right)
  or one button. Arabic part `dir="rtl"`, English `dir="ltr"`, a line between.
- **Text copy** as today: the code stays the first six-digit number, the full link stays. HTML has the button only.
- **Language.** `lang` is optional; without it Arabic comes first, as today. Senders that already know the language (the
  reset link, player codes, deletion, invitations) pass it. The sign-in senders get it from `Accept-Language` through one
  helper; where that means editing a file another builder has open I leave the default and name it in my report.
- **Transport.** `EmailMessage` gets an optional `html`. Gmail sends `multipart/alternative` (text first) when it is
  there and today's exact bytes when it is not; Resend passes `html`.
- **Dates** come from one helper: Gregorian, Western digits, Riyadh, in each language. `minutesAr` for all minutes.
- **Device names.** `clientOf` moves to `packages/shared` with an Arabic form («Chrome على Windows»); the raw browser
  string never enters an email. Unknown: «جهاز غير معروف» / "Unknown device".
- **Team digest:** the console's words for each kind and reason, "Reports: 3" / «البلاغات: 3», a link per language. Still
  no reporter, note, reported text or username.
- **Organizer alerts:** the same vague words (ADR-360), in the shell with one button.
- **Promotional:** nothing sends this email today (no sender reads `promo_email`). I add the function that renders the
  stored template with its stop link as the second action, a test and a rendering, connected to nothing.

Tests: a name like `"><a href=//x>` in every template that takes outside text; no `<img`, `src=`, `url(` or `http` other
than the given links in any of the 27; both parts in both orders; the MIME structure and its header rules; the Gmail
bytes without `html`; `pii.test.ts` for `html`. Every email is rendered to a file in both languages and looked at in
Chromium at 600 and 360 px. Nothing is sent.

## 6. Legal texts with missing values, migration 0224

At publish the server first replaces `{{DELETION_PAGE_URL}}` in each text with that language's page
(`{DASHBOARD_ORIGIN}/{ar|en}/delete-account`), then refuses any `{{` left: 422 `invalid_catalog` (review: not 400) with
`issues` naming the text and `details.missing: ["CR_NUMBER", ...]` (sorted, once each). `admin_legal_publish` gets the
same wall in SQL (`LG400`, detail `placeholder`), so no other path can store one.

Filled at publish and not when the page is read: a version is frozen (append-only) and is what a person accepted, so
the stored text must be the whole text. Today the public page also fills `{{CONTACT_EMAIL}}` and `{{PRIVACY_CONTACT}}` from
the support contact, in published texts too (ADR-462). A text published from now on holds neither, so the owner writes the
address into the text, and a changed address needs a new version. That amends ADR-462 (text in my report); the page's
filler stays for the drafts. Who, limits and the audit entry (`legal.publish`) stay. No published text exists yet.

Tests: names in one language, in both, a broken `{{`, spaces inside, the filled link in each language, the SQL wall.

## 7. `PATCH /v1/organizers/:organizerId` `{ name }`, migration 0223

`organizer_rename(org, new_name, request)`: definer, because `questify_app` may only read `organizer`. It raises `QE403`
unless `org = app_organizer_id()` and the caller owns it (`organizer_member.role = 'owner'`), locks the row, refuses a
suspended organizer, checks the length (2 to 80) again, and writes `organizer.rename` with the name before and after. The
same name again changes nothing and writes nothing. No column grant: the function is the only way.

- API: the scope's hook already answers 404 to strangers, 403 `owner_only` to editors, 423 while suspended, 403 while
  documents wait, and refuses support seats. Body `{ name }`, strict, checked by the same `checkOrganizerName` as
  sign-up. Answer `{ id, name }`.
- A new name shows to players at once, so it can be used to pose as someone else. Two guards: at most five real changes
  a day for each organizer (`organizer_rename`; the same name again is not counted, review), and Questify sees it. The
  entry holds both names, but nothing returned them (review, MAJOR), so `readHistory` (the console's organizer page) also
  answers `renamed: { from, to }` for this one action. The admin log keeps its rule: never a before or after value.
- An invitation that Questify approved carries the event's names, never the organizer's, so a rename cannot change an
  approved text.
- The slug, links and codes do not change.

Tests: owner, editor, stranger, other organizer, support seat, suspended, invalid names, same name, the sixth change, the
entry, both names in the console's history of that organizer. The history words for the new action go into `console-history.ts` and `areas/console.ts`.

## 8. Store links on the 426

`loadConfig` reads optional `APP_STORE_URL` and `PLAY_STORE_URL` (https on `apps.apple.com` and `play.google.com`, the
same rule as the web's config; anything else stops the start with a plain message). The hook in `conventions.ts` adds
`stores: { ios, android }`, null when unset. A mini-game that is too new keeps its answer without `minimumVersion`.
`conventions.ts` is open in another builder's work: I do this last, or leave the exact change in my report. The two
settings are also listed for the API in the RUNBOOK and in `ops/cranl/` (review).

## Order

2 (small, alone), shared shapes, 1, 3, 4, 7, 6, 5, 8; tests and documentation lines with each. Then one fresh tier A code
review, its fixes, and the report. Rollback: 0220 to 0224 only add functions and one index, and restate functions with
the same signatures; the old code runs on the new database (it ignores the new fields and scene names).

## Decisions that need a number (text in my report)

1. The admin log includes what admins do through a support grant. 2. A screen's `join` shape and its four reasons, and
the new default list (amends ADR-365, R17). 3. Hours up to 7 days in the activity panel. 4. A legal text is completed at
publish, never when read (amends ADR-462). 5. An organizer's name: five changes a day, and the console shows both names.
