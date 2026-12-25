# Server answers the redesigned player screens need (plan)

Tier A: a new public door that serves files, a public card with more in it, new reads of a player's own record, and a
change to items players own. Migrations **0210 to 0218** (the other numbers from 0204 on belong to other builders). Branch
`questify/expedition`; nothing is pushed or deployed. Specs: `questify-review/v4/audit/console-public.md` 3 (d);
`coverage.md` C-01, C-03, 4.2; `player-event.md` PE-01, PE-03, section 5; `player-global.md` 3.3, 3.5; rulings R2, R3,
R4, R7, R11 and section 2 of `RULINGS.md`. Decisions already recorded: ADR-845 (next quest, characters), ADR-847
(wrong codes), ADR-854 (event page as invitation, one picture door).

**Done when:** the event page and its share picture show the organizer, banner, logo, prizes, shop rewards and sponsors
of an event from one card read and one public picture door; a prize has a picture that survives the daily clean-up; Home
and the quests list name the same next quest, never one that waits for review; the history names every line and shows
what waits; quiz answers and completions carry what the purse needs; achievements carry their three targets; levels 9,
15 and 21 give the three characters and nobody loses a title; passport stamps show their event's logo; a copied event
keeps its logo, banner and prize pictures, and a template no longer wipes the look.

**Order.** Shared shapes first (screen builders wait for them), then 0213 (another brief names the same characters), then
0210, 0211, 0212, 0214, 0215. Each step is committed with its tests and docs.

**Review.** cto, 2026-12-24: 87, no BLOCKER, two MAJOR (the door shared the signed photos' gate; the copy counted as the
staff member's uploads). Both, and the MINORs it named, are folded in below. What the build changed against the reviewed
text is marked "Built:".

## 0. Rules for every item

- A new function is `LANGUAGE plpgsql`, `SECURITY DEFINER` only where the caller lacks the right, `SET search_path =
  public, pg_temp`. The same migration says `REVOKE ALL ... FROM PUBLIC`, and `GRANT EXECUTE ... TO questify_app` for
  doors only. A helper gets the `REVOKE` and no `GRANT`. No new table, no new table grant; one column grant (2).
- Functions I restate, each from the newest definition in the folder: `event_image_refs`, `shop_rewards`,
  `my_redemptions` (0210), `public_event_quests` (0211 and 0216), `own_events` (0214), `event_apply_template` and `copy_id` (0215),
  `member_event_quests`, `event_copy_quests`, `template_add_category` and `report_snapshot` (0216), and `report_snapshot`,
  `report_content`, `console_report` and `public_event_quests` (0217) and `member_sees_quest` (0218). `DROP` + `CREATE` where the result type or the arguments
  change, with its grants again in the same file. A replaced `LANGUAGE sql` function becomes plpgsql and leaves
  `sql-settings-allowlist.json`. A file from 0204 to 0209 that lands later must not restate one of these: a database
  already at 0215 would get the older body. I compare the folder before each commit and say so in my report.
- The code running now must keep working on the new database (a deploy migrates first, a rollback keeps the database): no
  function changes the meaning or drops a column of what it answers today.
- Every route goes into `routes.int.test.ts`; every new function into `outsider.int.test.ts` and
  `cross-tenant.int.test.ts`, and into the community-lock map where it reads quests, categories or rewards.
- New answer parts are open `z.object`s in `packages/shared`, each part optional: a part that is missing or damaged is
  left out, it never breaks the screen. The API tests parse the real answers with them.
- Drafts run on my own database first; a file moves into the folder only when it applies cleanly.

| # | Item | Migration | Who may call | What an outsider gets |
|---|---|---|---|---|
| 1a | more in `GET /v1/public/events/:joinCode` | 0211 | everyone with the code | 404 as today |
| 1b | `GET /v1/public/events/:joinCode/images/:kind` | 0211 | everyone with the code | one 404 for every refusal |
| 2 | `reward.image` | 0210 | team saves; members and the card read | `MI422` for another event's image, RLS for the row |
| 3a | `waiting`, `upNextId`, pending history lines | 0212 | an active member, own answers only | empty / 403 as today |
| 3b | history titles; `score`, `balance` on quiz answers; `eventId` on a completion | none | as today | as today |
| 4a | `tiers` | 0213 | a signed-in player with an active account | nothing (null) |
| 4b | three characters | 0213 | catalog data | nothing |
| 5 | stamp `logo`, `GET /v1/me/passport/:eventId/logo` | 0214 | the player, own stamps | 404 |
| 6 | pictures of a copied event; template keeps the look | 0215 | the team, both events in reach | `AN404`, nothing reserved |
| 7 | two queries at once (QD-18) | none | | closed by `50421e79` (one connection from count to record) |
| 8 | a quest's place in words, minutes, difficulty and tip (R29) | 0216 | the team saves; members and the public list read, never of a locked quest | as today for each door |

## 1. What exists today (read 2026-12-24)

| Piece | Where | Today |
|---|---|---|
| Card | `join/join.ts` `readCard` | `public_event($1)` + `public_event_join_rules($1)`, under the wrong-code budget of ADR-847 |
| Public quests and rules | `public_event_quests`, `public_event_rules` (`rules_of(ev)`) | no quests for a private event; rules for every shown event |
| Pictures of an event | `media_object` (key `o/{org}/e/{event}/{purpose}/{id}`), bytes in the media database | `event_image_key` (active member) and `team_image_key` (team) give the key, the route answers a 302 to a 300 s link |
| Bytes | `storage.get(key)` | in-process cache (32 MB, 60 s); `GET /v1/media/*` behind a gate of 8 reads and 128 waiting |
| Clean-up | `media_sweep_images` | deletes a stored image `event_image_refs(event)` does not name, after 24 hours |
| Next quest | `home.ts` `pickUpNext` | pinned, else the open one with the most points; an answer in review still counts as open; the quests list names none |
| History | `member_activity` | has a title for every kind; `home.ts` keeps it for quests only |
| Items | `level_item` (9, 15, 21 are titles), `player_item` (FK to `level_item(level, item_id)`, source frozen by `owned_item_guard`) | one character: the chest of level 4 |
| Copy | `event_copy_setup` | ends with `media_refs_strip_event`: logo, banner and quest pictures are taken out |
| Template | `event_apply_template` | writes `branding = {accent}`: an uploaded logo and banner are lost |

## 2. Decisions (Proposed)

1. **The picture door sends the bytes, not a redirect.** R3 needs bytes for the share picture; the web forwarder passes a
   302 on only for the signed-in image path; and a redirect to `/v1/media/o/{org}/e/{event}/...` would show the
   organizer's, the event's and the image's id to anyone. Rejected: a 302, or a public signed link in the card.
2. **The door cannot guess codes better than the card.** A picture that opens for a right code is an answer to a guess. So
   the door has its own small count of wrong codes (3.3), apart from the card's, as the task asks. One guest who guesses
   must not shut the venue's pictures (the lesson of ADR-847), so a code the address already opened keeps working.
3. **One SQL list of shop rewards** serves the card and the door, so they never disagree about what is public.
4. **`waiting` comes from its own function**, not from a new column in `member_event_quests` (53 columns, `LANGUAGE sql`,
   replaced by many migrations). The next-quest rule is one TypeScript function used by both reads.
5. **Titles already won stay.** Owners of the three titles keep them with the source `questify` (the precedent of 0164)
   and get the character too. Rejected: turning the title into the character (it takes a thing away), or new levels.
6. **Pictures are copied after the copy has committed**, best effort, with a time limit. Bytes live in another database, so
   they cannot be part of the copy's transaction, and nobody should wait for a lock while they move. Rejected: letting
   two events share one image row (a purge or a delete in one event would break the other, ADR-828).

## 3. The public card and the picture door (0211)

### 3.1 Closed helpers

- `event_brand_key(ev event, which text) RETURNS text`: the key of the image the event's branding names as `logo` or
  `banner`. The value must have the shape of a uuid (a damaged setting answers null, never an error), and the row must be
  this event's, of that purpose and `stored`. Also used by item 5.
- Every picture this work serves is read with its purpose: `logo` for a sponsor, `picture` for a prize. A row that names
  another kind of file (a player's submission photo) is "no picture".
- `public_card_rewards(ev event)`: the up to six rewards the card shows (R4), or none. Rules: `ev.access <> 'private'`;
  `feature_enabled(ev, 'shop')`; `shop_state(...) <> 'closed'`; `status = 'active'`; `held_at IS NULL`; something left
  (`units_out < stock_total`); not past `closes_at`; for everybody (`audience_kind IS NULL`); not behind a community step.
  Order `position, id`, limit 6.

Built, three more:

- `public_event_of(code)`: the event a code opens to anyone, one rule for the card, the door and the public quest list.
- `event_community_shut(event)`: every quest, category and reward the event's community goals hold shut, in one read. The
  three lock functions, asked for each row, made the card 14.7 ms on an event with one community step. A test holds the
  two ways to the same answer.
- `public_quests_of(ev)`: the quests anyone may see, one rule for the public list and the card's totals.
  `public_event_quests` is restated on it with the same columns and order. This closes a hole of today: the list of an
  **unlisted** event kept the quest types its organizer had switched off, because the server's settings read sees public
  events only. SQL now asks `feature_enabled`, and only when the event has a quest of such a type.

### 3.2 `public_event_card(code text) RETURNS jsonb`

Definer, `STABLE`. First step: the event by its code with exactly `public_event`'s rule (`lower(join_code) = lower(code)`,
not draft, not archived, not suspended); nothing found answers null. Then:

| Part | From | Private event |
|---|---|---|
| `rules` | `rules_of(ev)`: the server takes `organizer.name` and `prizes` (with `kind`) from it, and `hasRules` from the same `officialRules` as the rules page | yes |
| `rewards` | `public_card_rewards(ev)`: id, both names, price, section, `image` true when the picture is stored | `[]` |
| `quests` | `public_quests_of(ev)`, counted and added up; points = points × questions for a quiz (as `questValue`) | `null` |
| `sponsors` | id, both names, tier, `logo` true when stored; order of `member_sponsors` | yes |
| `branding` | accent as stored, `logo` true when stored, `banner` = the first 12 hex digits of the SHA-256 of the image's key: it changes with the banner and is not the id (R3) | yes |

`readCard` is shared by the card and the public quest list; only the card asks for this. No member, no count of players,
no draft, held, removed or hidden thing is in it. A name missing in one language is filled with the other.

**Cost.** The review measured 0.6 ms before and about 7 ms after, with 100 quests and 100 rewards, and set the target under
3 ms. Built, medians of 200 calls at a machine load of 19 to 27: the card's parts 2.5 to 3.0 ms, the same with a community
step (14.7 ms before the locks were read at once); `public_event` 0.5 ms and the join rules 0.65 ms, as before; a banner's
key 0.3 ms, a prize picture's 1.0 to 1.1 ms, a wrong code 0.12 ms; the public quest list 1.7 to 2.1 ms (13 to 16 ms before).

### 3.3 The door

`GET /v1/public/events/:joinCode/images/:kind`, `access: "public"`, `kind` = `banner` | `logo` | `sponsor-{uuid}` |
`prize-{rewardId}`. Another shape is the 404 before any database read. No image id is ever taken or given.

`public_event_picture(code, what, target, listed_only) RETURNS TABLE (known boolean, listed boolean, key text)`, definer:
the same first step; then `event_brand_key`, a sponsor **of this event** with its stored logo, or a reward **in
`public_card_rewards(ev)`** with its stored picture. `known` and `listed` (on the public list now) tell the server, never
the caller. With `listed_only` an event that is not on the public list is answered like a code that names nothing.

Order of steps: (1) address limit, (2) shape, (3) a place in the door's gate, (4) key, (5) bytes. All three limits live in
this server's memory (the pattern of `cheers/flood.ts`): a picture writes nothing to the database.

- **Address limit:** 18,000 pictures a minute for each address bucket (IPv6 /64). A venue shares one address: 20 page
  views a second (the figure of ADR-847) × 15 pictures.
- **Wrong codes:** 60 in 10 minutes for each address bucket, counted only when `known` is false. The page asks for pictures
  only after the card named them, so an honest visitor makes no wrong code here. Used up: the door still serves events on
  the public list (their codes are no secret) and every code this address opened in this window or the one before;
  anything else is 429, right or wrong, after one and the same database step. It adds at most a tenth to what the card's
  own budget allows (600), for each server process. The card's budget is neither read nor written.
- **Its own gate:** 3 at a time, 512 waiting, apart from the signed photos' gate, so a crowd or an attacker at this door
  never closes the players' photos. The key read and the bytes happen inside it: at most 3 of the main pool's 10
  connections and 3 of the media pool's 4. Full, or the media database is down: 503 `media_busy`, `retry-after: 1`.
- **Key memory:** which key a code and kind lead to, hits only, 30 seconds, at most 2,000 entries. With the bytes' own cache
  a hall that opens one page costs a handful of database reads. An address whose guesses are used up is served from it only
  where the rule above allows, so it is no way around the count.
- **Answer:** the stored PNG or JPEG with its own type, `etag` (304), `cache-control: public, max-age=300`,
  `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'`, `referrer-policy: no-referrer`,
  `cross-origin-resource-policy: cross-origin`, no ranges. Every refusal is the same 404 with `no-store`: wrong code,
  draft, archived, suspended, private event's prize, other event's id, no picture, no media store.
- A suspended event's picture can stay in a cache for about five minutes, as with today's links.
- Each read counts in `questify.media.reads`; a RUNBOOK line says so.

**Tests.** The card: each part; the private event; draft, archived, suspended, wrong code; every reward rule one by one,
the seventh reward; sponsor order; a logo id of another event, a reserved image and a damaged setting are "no logo"; the
mark changes and is not the id; the quiz value; a switched-off type; one wrong code still costs one miss and a right one
none. The door: each kind; the same body for every refusal; a submission photo named as a prize picture; 304; headers; the
61st wrong code; past it a listed event, a code opened before, and an unlisted right code that is in the key memory; no row
in `auth_throttle`; 503 when full and when the store fails, and the place is given back; **a signed photo answers 200 while
the door is full**; no store. Outsider and cross-tenant.

**Measured** (2026-12-24, the real app with both test databases on this 12-core machine while other builders kept its load
near 70, pictures of about 110 KB, 101 MB a round): 61 guests open the page together, 15 pictures each. Every one of the
3,660 pictures was answered 200, no 503.

| Round | All answered after | Median | p95 | Slowest |
|---|---|---|---|---|
| 1, nothing remembered, 6 connections a guest | 4.6 s | 3.2 s | 4.1 s | 4.3 s |
| 2, 6 connections a guest | 4.9 s | 2.2 s | 4.3 s | 4.7 s |
| 3, 6 connections a guest | 8.2 s | 2.4 s | 6.7 s | 8.0 s |
| all 915 asked at one moment | 7.8 s | 5.1 s | 6.1 s | 6.5 s |

61 cards and 61 quest lists asked at one moment: all 200, median 2.2 s, p95 3.2 s. The load of the machine moves these
numbers more than the door does; they show that a hall's rush is served without refusals, not how fast it is in Riyadh.

## 4. Prize pictures (0210)

- `ALTER TABLE reward ADD COLUMN image uuid`, `FOREIGN KEY (image, event_id) REFERENCES media_object (id, event_id) ON
  DELETE SET NULL (image)` (as `sponsor.logo`): an image of another event cannot be named, even by a direct write. A
  partial index on `image`. `GRANT INSERT (image), UPDATE (image) ON reward TO questify_app` (the table has column
  grants); row-level security stays the wall between tenants.
- `event_image_refs` also names `reward.image`, of removed rewards too (their reservations are still collected). Without
  this the clean-up deletes the picture after a day.
- `shop_rewards` and `my_redemptions` return `image` (a reward's stored picture; null for rank prizes and quest items).
  The shop rules stay word for word. Members read the picture through the existing event image door. A prize **held for
  review** keeps its name on the pickup pass, as today, but not its picture: a report can be about the picture.
- **Save.** `image: uuid | null` in the create and edit bodies (strict, as the rest); left out keeps it, null clears it.
  `nameImages` runs in the save's transaction with purpose `picture` when the save sends an id. A new refusal
  `image_unknown` (422, field `image`) is caught **outside** the transaction, as the quest builder does, so the save rolls
  back whole. It is a value, not a throw, so a change set shows it on its item. `auditView` gets `image`, so the audit log
  and the change-set comparison show the change.

**Tests.** Save, keep, clear; another event's image, a logo as a prize picture, a reserved image: 422 and nothing saved;
through a change set: the item's problem; a prize picture a day old survives `media_sweep_images`, a cleared one does not;
deleting the image row clears the column; the shop, Home's goal and the pickup pass show it; a direct write of another
event's image fails on the key; a player and another tenant's team cannot write it.

## 5. Player answers (0212 and TypeScript)

**`own_held_answers(target_event uuid)`**, definer, `STABLE`: submission id, quest id, both titles, sent at, `waiting`, and
points = the submission's points × the boost at that moment (the formula of `own_pending_points`, so the lines add up to
Home's "waiting" number). Only for the caller's own **active** seat with an active account.

Built: it also answers the quests whose answer was **refused with no second try** (`waiting` false). `submit_quest` closes
those (`QD409 closed`), but their state stays "open", so "the first in the trail's order" would have named such a quest for
the rest of the event. One row for each quest and no row limit (the first draft's 200 could have left a waiting quest out).

**The next quest (R7, ADR-845)**, `quests/up-next.ts`, a pure function: among the quests that are open now and that no
answer holds: the pinned one; else the open flash quest that ends first; else the first in the trail's order; else null.
Built: a "meet someone" quest whose meetings of the day are used up is passed over too; nothing can be done there until
tomorrow. Home and `GET /v1/events/:id/quests` call it with the same list (switched-off types already out), the same pinned
id and the same clock. The quests answer gets `upNextId` and, for each quest, `waiting`. `state` stays as it is, so
nothing else that reads it changes.

**History.** Every entry gets `title: {ar, en} | null`: null when the line has no name; a name in one language only fills
both. `reason` stays for older readers. Answers in review come **first, on the first page only**: `id:
"pending-{submission}"`, `kind: "pending"`, `points`, `scoreDelta` and `balanceDelta` 0 (nothing has moved), `reason:
{type: "quest", ...}`. The cursor counts ledger lines only, so paging neither skips nor repeats, and a pending id is not a
cursor.

**Quiz.** `quizStep` answers `score` and `balance` on every step, read after the step in the same transaction from the
caller's own seat in the quest's event (`play_event_id('quest', id)`). **Completion.** `eventId` in the answer of `POST
/v1/quests/:id/complete`: the engine already returns it.

**Tests.** Another player's answers, a pending member, a left one and a banned one: nothing; a boost; an approved answer, one
the platform closed and one that may be sent again leave the list; the lines add up to `own_pending_points`, past 200 too. The rule as a table of cases, and one database test that
Home and the list name the same quest in each case. Paging across the pending lines. The quiz's numbers equal Home's after
the last answer, on a replay, and for a player in two events. A code of another event answers that event's id.

## 6. Achievements and characters (0213)

- `achievement_tiers() RETURNS jsonb`, definer: `{achievement id: [{tier, target}]}`, bronze to gold, straight from the
  catalog; null for anyone who is not a signed-in player with an active account (built: the plan had it open to any seat). The server adds it to `GET /v1/me/achievements` and `GET /v1/me/rewards`. `own_achievements()` and
  `own_level_rewards()` stay as they are: the released code reads the second with a closed shape, so a new field there
  would answer 500 during a deploy and after a rollback. The shared shapes name `tiers` (they are open since
  `2a268b2d`, but the rewards door answers only what its shape names). Public profiles stay as they are.
- **Character check.** `item_visual_key_check`: a title has no picture; a character is `chest`, `sand-cat`, `oryx` or
  `horse`, an organizer's souvenir (`souvenir-…`) only `chest`; a frame is one of the 20 as today. `visualsOf("character")`
  offers the console the same four, `chest` first. The 13 new frames need nothing here: the keys exist and the app has all
  20 pictures since `4f6dfb77`.
- **Three items:** `character-sand-cat` (قط الرمال · Sand cat), `character-oryx` (المها العربي · Arabian oryx),
  `character-horse` (الحصان العربي · Arabian horse).
- **Levels 9, 15 and 21**, each only when it still gives its seeded title (a level an admin changed is left alone; the
  character then waits in the catalog). In one migration, with the tables locked up front in 0164's order and a 10 s lock
  limit: owners' title rows become `source = 'questify'`, `source_level = NULL` (`owned_item_guard` off for that one
  statement, then `ENABLE ALWAYS` again, as 0164); the level names the character; `backfill_level_items()` gives it to
  everyone who had reached the level, without deleted accounts. A worn title stays on: `player_equipment` points to the
  same row. New players get the character from the existing trigger. The three titles stay in the catalog for the console.

**Tests.** An upgrade test on a database that has every file before 0213, with players at, above and below each level, one
wearing the title, one deleted, and one level changed by an admin; then a new player reaching level 9; the guard still
refuses a change; the check refuses each wrong pair; the console offers four pictures; a souvenir cannot take an animal.
`tiers` on both routes.

## 7. Passport stamp logos (0214, FR-709)

- `own_events` (now plpgsql, same rows, order and limit) gets `logo boolean`: the event's current stored logo exists and
  the event is not suspended. The public passport gets nothing: it shows no logo and no event id today.
- `own_stamp_logo_key(target_event uuid) RETURNS text`, definer: the caller's active account, a seat that `own_events`
  lists (not pending, declined or a rehearsal), then `event_brand_key(ev, 'logo')`. It works after leaving and after the
  event is archived, because the stamp is the player's; not while suspended. It opens the logo and nothing else of the
  event.
- `GET /v1/me/passport/:eventId/logo` (`player`): the same signed link as the event image door, as JSON `{url,
  expiresAt}`, or a 302 for a browser's `<img>` (`accept` holds `image/`). Every refusal is one 404.

**Tests.** Own stamp in an ended, archived and left event; a removed and a banned seat (the list shows both today, so the
logo follows); no seat, a pending one, a rehearsal seat, suspended, no logo, another event's id: 404; the list and the door
agree for each case; the public passport's answer is unchanged.

**Built** as planned. The rule "may this logo be shown" is one closed helper, `stamp_logo_key(event)`, that the list and the
door both ask, so they cannot disagree.

## 8. Copy and template (0215)

- **Template.** `event_apply_template` merges `accent` into the stored branding instead of replacing it. (A template needs
  an empty draft, so there are no prize pictures to keep.)
- **Copy.** After `event_copy_setup` has committed:
  1. `event_copy_pictures(source, target)`, team door: both events through `award_event_of`, the target a draft. It
     reserves one row of the target event for each **distinct** stored picture that the source's logo, banner and copied
     rewards name (at most 102) and answers source key and target key.
  2. The server reads and writes the bytes, two at a time (the media pool has 4 connections), outside any transaction, at
     most 6 s in all (the web waits 15).
  3. `event_copy_pictures_done(source, target, ids)`, team door: marks those rows stored and used, with the source row's
     size, and names them where the target still has nothing: `branding.logo`, `branding.banner`, and `reward.image` of
     `copy_id(reward, target)`. A picture somebody uploaded meanwhile wins. Then the event is read again for the answer.
- **Whose upload is it?** Nobody's: `uploaded_by_staff` is null, so a copy never uses up the staff member's 30 uploads in
  10 minutes (the audit entry `event.duplicate` says who copied). A new column `media_object.copied_from` (the source
  image, `ON DELETE SET NULL`) with a unique index on `(copied_from, event_id)` makes a second run reserve nothing new.
- A failure at any point leaves the event as a copy is today, without that picture; the sweep takes the unused rows and
  bytes (reserved after 30 minutes, stored and unnamed after 24 hours). The log line has the two event ids and counts. No
  id is ever named before its bytes exist.
- Quest, map, sponsor and home-page pictures are not copied, as today (not in this task).

**Tests.** The copy has its own rows and keys, the bytes match, the source is untouched and can be deleted; one picture on
two rewards is copied once; a store that fails or is slow: the event is made, nothing is named; a second run adds no row;
the staff member can still upload 30; the answer shows the copied logo; an event of another organizer, an editor outside
the scope, a target that is not a draft: refused. A template on a draft with a logo and banner keeps both and takes the
accent.

**Built, with four differences:**
- **No `copied_from` column.** The copied picture's id is `copy_id(source image, target event)`, as for every other row of a
  copy, so a second run finds its rows by id and reserves nothing new.
- **Found on the way: most copied rows could not be opened.** `copy_id` gave a bare md5 as an id. The routes check ids with
  `z.uuid()`, which wants a version and a variant digit; only one md5 in eight has them by chance, so most quests, rewards and
  categories of a duplicated event answered 400: not editable for the team, not playable for players. `copy_id` now sets the
  two digits (version 3, "name-based"). Rows copied before keep their ids; the report has the query that counts them.
- **A suspended source and a prize held after a report give no picture**, as they show none today.
- **Not more than six seconds** (`COPY_PICTURES_MS`), two pictures at a time; whatever is not there by then is left out and
  logged as `event.copy_pictures` with ids and counts only.

## 9. A quest's four facts (0216; ruling R29, FR-221, FR-222)

Added by the coordinator after the plan review. The organizer may say where a quest is in words, how many minutes it takes,
how hard it is, and give one tip. All four are optional; nothing changes for a quest without them.

- **Columns on `quest`,** all null, no default (ADR-861): `place_ar`, `place_en` (1 to 60 characters), `minutes` (1 to 240),
  `difficulty` (`easy`, `medium`, `hard`), `tip_ar`, `tip_en` (1 to 200), each with its CHECK and its column grant (read,
  insert, update for the API role; row-level security stays the table's).
- **Names in the answers.** `placeName: {ar, en} | null`, `minutes`, `difficulty`, `tip: {ar, en} | null`. The ruling says
  `place`, but a quest already has a `place`: its pin `{lat, lng, radiusM}`, which the builder, the quest list and every
  installed app read. An app that finds words there would measure a distance to nothing. So the words are `placeName`
  everywhere, also where no pin is sent.
- **Write.** `POST` and `PATCH …/quests`: left out keeps, `null` (or two empty texts) clears, texts trimmed like the
  description. The audit entry holds them (`placeNameAr`, `placeNameEn`, `minutes`, `difficulty`, `tipAr`, `tipEn`). A planned
  change carries them, because it runs the same body, merge and audit view. **An open planned change saved before this
  release must not turn "stale" only because its saved picture of the quest lacks the new fields:** a field the saved view does
  not know counts as not set (the same held for a prize's `image` since 0210).
- **Carried** by `event_copy_quests` (a duplicated event) and by a template's quest (`placeNameAr`, `placeNameEn`, `minutes`,
  `difficulty`, `tipAr`, `tipEn`, all optional; a text in both languages or not at all). There is no "duplicate a quest" door.
- **Reported content.** A player reports what they see, and the console shows the reported title and text. The place and the
  tip join that text (`report_snapshot`), or a bad tip would look like a report about nothing. Not of a quest that is locked for
  the reporter: they did not see them, and the report comes back in their own data export (0217, found by the code review).
- **Read.** The builder's quest and the answer of a create or an edit; `GET /v1/events/:id/quests` (all four);
  `GET /v1/events/:id/home`, the next quest (`placeName`, `minutes`); `GET /v1/public/events/:joinCode/quests` (`placeName`,
  `minutes`).
- **A hidden quest** is not listed, so it gives nothing. **A locked quest** is listed with its title and gives none of the
  four: the database door itself leaves them out (`member_event_quests`, on the lock it already works out for that player).
  In the public list a quest counts as locked when it would be for somebody who joins now: its category has not started,
  opens after another one (also after a hidden one or one for some players only, 0217), or an earlier quest of its order comes
  first (`category_rule_lock` without a player). The next quest is never a locked one.
- `member_event_quests` is still `LANGUAGE sql`; restated, it becomes PL/pgSQL (rules.md). It is the read behind Home and the
  quest list, so I compare every row of the old and the new body on a filled database, and measure both.
- The next-quest rule stays as it is (ADR-845); minutes and points are not weighed against each other.

**Tests.** Builder: set, keep, clear, trim, each limit, the audit entry, another tenant's team, an outsider. A planned change
that sets them, and one saved before 0216 that is still ready. Copy and template carry them. The list, Home and the public
list with the facts; none for a quest locked by its order, by its category's start, by an earlier category and by a community
goal; a hidden quest and a private event give nothing. The reported text holds them and stays inside the table's limit.

**Built (0216).** As planned. `member_event_quests` was compared with its old body on every call of seventeen test files (559
tests, the order of the rows too) and on a filled event: no row differs. Measured on 64 quests in 8 categories, 1,000 members
and 21,333 completions, old and new in turn in one session: median 138 ms before and 125 ms after, in the other order 182 and
147 ms (a busy machine; the two are comparable with each other only). `report_quest_text` is the one new helper, closed to
everyone. A planned change saved before a release that adds a field reads the missing field as not set (`withLaterFields`).

**Built (0217), after the code review.** A member could report a locked quest and read its place and tip in their own data
export. `report_snapshot` now takes the reporting member (`reader`) and leaves both out while `category_lock` says the quest is
locked for them; the console passes none and reads the quest whole. The public list no longer shows facts in a category that
opens after another one, because a player who has it locked could read them there.

**Built (0218), after the re-check.** A quest whose type is switched off (share, meet, game) is in no list, but a player who had its
id, from a sponsor's tag or a session, could still report it and read its texts in their export. `member_sees_quest` now knows the
three switches, so reports, sponsors and event notices leave it out; `member_sessions` still names its title. The function is asked
once for every member an event notice goes to, so it was measured old and new in turn, for 2,000 members on a busy machine: 257 and
252 ms for the usual types, 259 and 575 ms for these three (0.16 ms a member; a fan-out call has 1,000).

## 10. Docs, release and rollback

`docs/API.md`, `docs/DATA_MODEL.md` and `docs/SECURITY.md` change in the commit that changes the behaviour. Requests for
other areas go in my report: the web forwarder drops `accept`, so the browser build never gets image links; the web's
share picture should pass `x-forwarded-for` as its card read does; the app's `Avatar` must draw the three characters.
Every added answer field is optional for readers. Rollback of the code alone is safe: the old code ignores the new
columns, no function it reads with a closed shape has changed (section 6), and the added functions are unused. 0213 is
data: rolling it back is not needed, the old app shows a letter for a character it has no picture for. The RUNBOOK gets a
short entry with this.
