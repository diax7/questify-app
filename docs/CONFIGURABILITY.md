# Configurability — Questify

> What can change from a dashboard or the console without a store release, and how it works. Stage 6,
> 2026-10-17. Rules: ADR-004, ADR-007, ADR-093, ADR-094.

## The one rule

**Configuration changes data. It never adds behavior.** Every feature the dashboard can switch on is
already inside the reviewed app and is switched on in the review demo event (ADR-007, ADR-009, NFR-022). A new
quest type, a new mini-game, a new screen, a new native capability or a new visual theme is a code
change and a store release (Apple 2.5.2 and 2.3.1(a)).

## Three levels

| Level | Who changes it | Where it is stored | Examples |
|---|---|---|---|
| Platform | Questify admin (console) | `platform_setting`, `translation` | Feature off-switch for everyone, tuning numbers, text matrix, banner, maintenance mode, item/achievement/gem prices, SMS/email/push templates, legal documents, word lists, help content |
| Event | Owner and editors (dashboard) | `event.config`, quest/category/reward rows | Features on/off for this event, renamed words, layout and bar items, branding (logo, banner, accent), quests, shop, announcements |
| Player | The player (app) | `player`, `consent`, device settings | Language, notification channels, profile parts, equipped items |

A lower level cannot override a higher one: a feature switched off platform-wide cannot be turned on
for an event.

## How the app gets its configuration

1. On launch and when returning to the app, the app calls `GET /v1/config` (event-scoped when inside
   an event) and receives one composed document: **shipped defaults ← platform settings ← event
   overrides**. The response has an `ETag`; unchanged config costs one tiny request.
2. The document is checked against the shared schema. If it is invalid or cannot be read, the app
   keeps using the **last configuration that worked** (F-282, ADR-094).
3. Texts come from a **translation bundle** per language: key → value. A missing or empty key falls
   back to the text shipped inside the app, so a blank save can never leave a hole.
4. The document declares a **minimum app version per feature**. An older app ignores a block it does
   not know, so a new setting never breaks an old install.
5. Changes go live to everyone at once. There is no draft, rollback or A/B testing (ADR-093). What
   limits the damage: validation on save, protected items, an audit entry for every change, and the
   last-working copy on the phone.

## As built (T-007)

- **The registry is code.** `packages/shared/src/config/registry.ts` lists the features and tuning numbers the reviewed app
  contains. A key is added in the same change that builds the feature (FR-1504); a save naming anything else is refused.
- **Composition** (`composeConfig`): a feature is on when the platform has it on **and** (it is not an add-on **or** Questify
  unlocked it for the event) **and** the event has not switched it off. A lower level can only narrow a higher one. A
  platform "off" message is shown only while the platform has it off. Numbers outside their safe range are never used; the
  default is used instead.
- **Saving is strict, reading is tolerant.** `validatePlatformSettings` and `validateEventConfig` refuse unknown features,
  out-of-range numbers, blank messages, bad versions and unknown fields, and report every problem at once. Reading stored
  data drops whatever is malformed, so one damaged value never stops an app getting its configuration.
- **Who writes what.** A Questify admin: platform settings and unlocks (database rules and the service both check). An
  organizer: only the feature switches inside their own event's config. Unlocks live in `event_entitlement`, not in
  `event.config`.
- **Caching.** The server keeps a reading for 15 seconds; a save on that copy clears it at once, other copies catch up within
  15 seconds. The ETag is a hash of the document, so it changes exactly when the document does.
- **Still to come:** the admin screens and routes that call these saves (T-703, T-602), the translation bundle (T-008),
  maintenance mode and the banner (built, T-703b: the `maintenance` and `banner` blocks of `platform_setting`).

## As built (T-711): feature layers (FR-1826, FR-1827)

- **Three layers per event** (ADR-105): the platform's switch, which a Questify admin may override for one organizer (a row in
  `organizer_feature_override`, On or Off, the 16 event-level features; the console organizer page); Questify allowing the event (an add-on's
  unlock in `event_entitlement`); the owner's own switch in `event.config.features`. A lower level can only narrow a higher one.
- **Composition:** `platformForOrganizer` lays the organizer's overrides over the platform settings; `composeConfig` then reads
  the result as before, so the apps and every door that reads the composed configuration follow. The SQL rules
  `feature_enabled`, `flash_on`, `shop_on` and the Cheers reading do the same through `platform_feature_on`. With no override
  every answer is unchanged. For `boosts`, `community`, `meetSomeone` and `miniGames` (T-711b, ADR-540) the override acts
  where the platform switch acts, on new things only: no boost or goal saved, no scheduled goal started, no round, meet pass
  or meet scan (`games_on`, `meet_on`, the settle's may-start); a running boost pays to its end, a boost saved earlier pays
  when its window opens (without its start push while the layer is Off), a running goal settles and pays, a started round
  finishes. The owner's event switch keeps its stronger effect (ADR-233, ADR-226).
- **The owner sees** (`GET …/events/{id}/features`, `eventLayersOf`): the features the platform leaves on for the organizer,
  each on, off or (an add-on not unlocked) locked. A feature that is off is not listed, so no switch is drawn; a locked add-on is
  a card with Ask Questify, which records a request (T-711b, FR-1827: Requested, then the switch once an admin allows it on
  the console home, or Not approved with Ask again after 24 hours); the Contact page link stays. The server refuses a switch-on that a layer keeps off (403
  `feature_not_allowed`); switching off is always allowed.

## As built (T-303): share quests switch

- `shareQuests` (not an add-on) joins the registry. The owner turns it off per event (`PUT …/share-quests`); off hides
  every share quest from every player read through one helper (`src/quests/switched-off.ts`) and refuses paying one.
  The database also checks the event's own switch in `share_quest`.

## As built (T-307): flash quests and double points switches

- `flashQuests` and `boosts` (not add-ons) join the registry. The owner turns each off per event (`PUT …/flash-quests`,
  `PUT …/double-points`). Flash quests off (the event's or the platform's, both read by the database) hides every flash
  quest and refuses it at every door at once, and none can be launched. Boosts off for the event stops every boost
  paying at once; off for the platform, no new boost is saved while running ones finish (ADR-233).

## As built (T-409): Questify invitations

- `invitationCampaigns` (platform level, **off by default**) joins the registry and ships in `/v1/config` (the app shows
  nothing for it, FR-740). The database reads the same key (`invitation_on()`, off when absent). Off: owners cannot
  request a campaign (403 `feature_off`) and the tick neither starts nor claims anything, at once; settle keeps counting
  joins, publishing and purging. The RUNBOOK says when it may be turned on.
- `MSEGAT_PROMO_SENDER` (environment): the registered promotional "-AD" sender; without it SMS cannot be approved.
- Code constants until T-703's tuning: 50 to 100,000 messages a campaign (and at least 50 matched players to send), at
  most 3 interests, one invitation per player per 7 days, the 24-hour rule for an eligible event, rounds of 5, a
  60-second lease, a 15-minute channel hold, counts rounded to 10, the joined window of 30 days, rows kept 90 days, the
  open door's 1,200 tries a minute per address.

## As built (T-501): push notifications

- `pushNotifications` (platform level, on by default) joins the registry and ships in `/v1/config`. The database reads
  the same key (`push_on()`, on unless set to false). Off: the worker claims nothing and queued pushes expire unsent, at
  once; the fan-out keeps writing the center, and registration, mutes and settle go on. No event switch; the event's topic
  defaults (T-510) are four rows of data on the Announcements page, not a feature key: a topic an event starts off is held back
  for players who have not chosen it, and a player's own choice always wins.
- The four mutable topics (`announcements`, `rank`, `community`, `reminders`) are the player's own choice (FR-1115);
  which kind belongs to which topic is a `notice_kind` row, not a setting.
- Code constants until T-703's tuning: 1,000 enrollments a fan-out call (2,000 until T-501e, ADR-354 (9)), 500 personal notices a call, 200 rows a claim
  and at most 100 from one notice, waves of 50, a 60-second lease with a 2-second margin, 10 seconds per request, 3 tries
  in a lease (after 1 s and 2 s), 8 attempts in all, the breaker's 10 failures and 30 seconds doubling to 15 minutes, the
  15-minute account hold, the guard's 20 answers and half ambiguous, 20 registrations an hour, settle every 10 minutes,
  center rows 180 days, outbox rows 7 days, devices 60 days unseen or 7 days after an invalid mark.
- Code constants of the personal pushes (T-501d, ADR-353) until T-703's tuning: the due scans every 60 seconds and 500
  notices a scan, the ending push 15 minutes before a reservation ends for holds over 30 minutes, each kind's time to
  live (24 hours for decisions, 7 days for answers and prizes, 2 hours for ready, 1 hour for ending). Decisions,
  answers and prizes have no topic: the app cannot mute them (the phone's own setting can).
- T-501b's client constants (code, ADR-351): the APNs provider token re-signed every 40 minutes; the FCM access token
  renewed 5 minutes before it ends; 50 streams per connection (fewer when the server says so); a request written only
  with 200 ms left; a connection closed after 4 quiet minutes or after a lost stream, a replaced connection dropped
  after 15 s and a closing one after 2 s; an FCM quota hold from 60 seconds up to 15 minutes. The provider
  accounts are deployment settings (`APNS_*`, `FCM_SERVICE_ACCOUNT`), not admin data: they are secrets.

## As built (T-408): the Questify-wide ranking switch and its seasons

- `questifyRanking` (platform level, on by default) joins the registry and ships in `/v1/config`. Off,
  `GET /v1/questify/ranking` answers 404 `ranking_off` at once (the database reads the same key,
  `questify_ranking_on()`, on when absent) and the app hides the ranking (T-408b); the boards keep being written, so
  turning it back on is exact. Until T-703's switches page, a Questify admin flips it through the settings service.
- Seasons are not configurable (ADR-323, Q-292 "Automatic monthly"): each Questify month is a season, starting at 04:00
  Riyadh time on the 1st; no reset, length or prize settings.

## As built (T-406): the daily games' switches, cadence and XP

- `dailyChallenge` and `dailyWord` (platform level, on by default) join the registry and ship in `/v1/config`. Off,
  that game reads `null` in `GET /v1/me/daily` and its doors refuse at once (`daily_unavailable`); a play left
  unfinished pays nothing. The database reads the same keys (`daily_feature_on`, on when absent). Until T-703's
  switches page, a Questify admin flips them through the settings service.
- The cadence per kind (`daily` or `weekly`, weekly at launch) is data in `daily_cadence`, set from the console for the
  next Questify day (`PUT /v1/admin/daily/cadence`).
- The XP amounts are `platform_setting` key `xp` fields `dailyFinishXp` (0–400, default 20), `dailyRightXp` (0–200,
  default 10) and `dailyWordXp` (0–1000, default 50); no row is added (each field defaults when absent). T-703/T-709's
  editor must keep the same ranges.

## As built (T-405): the daily streak switch and the streak settings

- `dailyStreak` (platform level, on by default) joins the registry and ships in `/v1/config`. Off, no Questify day is
  counted, `/v1/me` and the sync answer `dailyStreak: null` and no milestone is paid, at once; a streak restarts after it
  is switched back on (FR-420). The database reads the same key (`daily_streak_on()`, on when absent). Until T-703's
  switches page, a Questify admin flips it through the settings service. No event switch.
- The milestones are data in `questify_streak_milestone` (3→50, 7→100, 14→150, 30→250, 60→300, 100→400, 200→500,
  365→750 XP), edited by migration until T-703/T-709 add an editor.
- The event day streak is not in `event.config`: its on/off, bonus (1 to 100,000 points or none), closed weekdays and
  closed dates live in `event_streak`, set only by the event owner (`PUT …/streak`), validated and audited (ADR-299).

## As built (T-310): the help desk switch

- `helpDesk` (not an add-on) joins the registry, on by default. The owner turns it off per event (`PUT …/help-desk`,
  the event settings' Features list); the platform's switch is read by the API from the composed config. Off, the app
  hides only the send form (Get help's two buttons and the quest sheet's "Report a problem with this quest") and the
  server refuses new tickets (`feature_off`); Your requests, Home's "The event team answered you" and the answers stay,
  and open tickets stay answerable.

## As built (T-308): the NFC switch

- `nfcTags` (platform level, not an add-on, on by default): off, the app hides NFC, taps and the operator's write
  routes answer `feature_off`, and every NFC quest completes by its QR. The team's Tags panel stays. No event switch:
  the quest's own NFC method is the organizer's.

## As built (T-309): the stations switch

- `stations` (platform level, not an add-on, on by default): off, station pages show "Not available" and the
  screen-code routes (the device's and the operator's) answer `feature_off`; pairing, the Devices page and Revoke stay.
  No event switch: the quest's own `screen_qr` method is the organizer's. The window is fixed at 30 seconds with 15
  seconds' grace (ADR-240); the old platform tuning `screenQrRotationSeconds` was removed (Q-206).

## As built (T-309b): the kiosks switch

- `kiosks` (platform level, not an add-on yet, on by default; ADR-076's paid add-on gates it later, with activation):
  off, kiosk pages show "Not available" (`GET /v1/device` answers a kiosk `shut: feature_off`),
  `POST /v1/device/kiosk-scans` and `GET /v1/me/live-code` answer `feature_off`, and the app's For kiosks tab says
  "Kiosks aren't available right now"; pairing, the Devices page and Revoke stay. No event switch: the quest's own
  `kiosk` method is the organizer's.

## As built (T-008): texts

- **Shipped texts** are `MESSAGES` in `packages/shared/src/i18n/messages.ts`: every key in Arabic and English, the same
  `{placeholders}` in both. A key is added in the same change that uses it. A test keeps the two languages in step and
  keeps Arabic-Indic digits out. The list is joined from two: `app.ts`, what the app or the shared code names, and `pages.ts`, what
  only the web shows. The app is built without the second (`apps/app/metro.config.js`); `readers.test.ts` fails when it names one of those.
- **The store** (`translation` table) holds only what an admin changed, per language. Saving a blank value removes that
  language's change (back to the shipped text); a key with neither language left is deleted.
- **Save rules** (`validateTranslation`): the key must exist; every placeholder of the shipped text must still be there and no
  other may be added (the message names the missing or extra one); Arabic-Indic digits are written as 0-9; at most 1000
  characters. Both languages are checked and reported together, and nothing is written if either fails.
- **Showing a text** (`createTranslator`): the admin's value when it is usable, otherwise the shipped text. Usable means not
  blank and the same placeholders as the shipped text, so a damaged stored value never reaches a screen. Numbers passed in
  as values are formatted with Western digits in both languages (`formatNumber`).
- **Still to come:** date and time formatting in Western digits (with the first screen that shows a date).
- **A changed key:** when a shipped text gains or loses a placeholder (T-117 put `{currency}` and `{player}` into several),
  an admin's override written for the old text no longer has the same placeholders, so the shipped text shows until the
  admin saves it again. The matrix lists such a text as "Out of date" (it shows the shipped text and the ignored saved one) so it
  can be fixed or reverted.

## As built (T-702): the text matrix

- **Where:** the console's App texts page, `/[lang]/console/translations`, platform admins only. The page has the shipped texts
  itself and lays over them what `GET /v1/admin/translations?show=changed` answers; it saves with
  `PUT /v1/admin/translations/{key}` (the store's own save, ADR-411).
- **Finding:** four tabs say where a text shows (`placeOf` in `apps/web/src/lib/console-texts.ts`): App, Operator mode, Event
  pages, Dashboard, each with how many texts fit. One search looks through the key, the English and the Arabic, the shipped and
  the changed text; the filters are Changed and In one language. Rows are drawn as they are scrolled to.
- **Editing:** one row at a time, in its place; English and Arabic boxes (Arabic right to left), the shipped text over each. A
  placeholder is one piece in the box (`apps/web/src/lib/placeholder-text.ts`): it goes whole or stays, nothing is typed into
  it, and a missing one is put back with a button before the save goes. A blank box, or text equal to the shipped text, returns
  the language to the shipped text; "Back to the shipped text" does it for both, and Undo in the message takes a save back.
  Every save is audited with the admin, the key and before and after. The text is read again right before it is saved or taken
  back: when somebody else changed it meanwhile, nothing is sent, that is said, and what was typed stands over their text.
- **Locked:** a lock stands where others have the pencil, and says why (`barOf` in `apps/web/src/lib/console-translations.ts`).
  "Read-only": legal and consent screens (`isLockedText`; the API refuses them, Q-378), and texts that reach a phone written
  out from the shipped words: push texts, an event's official rules, the lines of the card before joining. "Not shown in the
  app": see "Not covered". A change stored for one of these earlier is shown with the way back to the shipped text.
- **Reaching the phone:** the phone shows its last working copy, then asks `GET /v1/translations` with the ETag on start, on
  return to the foreground and every 30 seconds while in the foreground (`apps/app/src/config/translations.ts`,
  `useOverrides`); a failed or unreadable answer keeps the copy (ADR-412). An event's own labels (T-614) still win in that event.
- **Not covered:** the organizer dashboard and the web console read the store only for the guided setup's `wizard.*` and
  `setup.*` keys (T-605); a dashboard-only text changes nothing on the dashboard (Q-380), so it cannot be changed here. Neither
  can a text of the app's own list that shared code names for a page alone (`PAGES_ONLY`). A text that neither the app nor the
  shared code names has no place in that list: `apps/web/src/lib/unread-texts.test.ts` says which one to delete or to move.

## As built (T-117): the event's words

- **Stored** in `event.config.terms`, only the words the organizer changed; the event page's "Event words" section saves
  the whole set (`PUT …/events/{id}/terms`). Questify's defaults: «نقطة / نقاط», "point / points", the coin; «لاعب /
  لاعبون», "player / players"; «مشغّل / مشغّلون», "operator / operators".
- **Rules** (`validateEventTerms`, shared): a word is given with both forms, or left out; one language is enough for each
  form and stands in both (ADR-898); each form is trimmed, 1 to 30 characters, with no digits, braces, control or bidi
  characters. The icon is one of five images (coin, crown coin, gem, leaf, star); there is no upload (FR-405).
- **The form** opens with what somebody wrote. A word that is Questify's own stands in its empty fields as a hint, so a
  word renamed in one language shows in both and is marked, and never leaves Questify's word beside it.
- **Reading** (`readEventTerms`) is tolerant: each word that is wholly usable is kept, anything else is the default, so
  a damaged value never empties a label. The composed configuration always carries the complete set.
- **Arabic grammar (ADR-058):** a renamed noun is used only where it needs no article, agreement or counting: as a label
  before a colon («جواهر: 120»), as a heading on its own (the players page title is the plural as typed), or after لكل
  in the singular («عدد المرات لكل طالب: 3»). Sentences that would need more were rephrased with no noun. English uses
  the singular for exactly 1 ("+1 gem"), and a label or heading takes the plural with a capital ("Gems: 120").
- **The app** keeps one copy of the configuration per event (`questify.config.<eventId>`, beside the platform's), shows
  the cached words first and then the fresh ones, and Questify's defaults until either exists. An icon it does not know
  shows the coin. A scan paid in another event names the amount with Questify's words, since that event's are unknown.
- **Quest and category (T-311b, FR-942):** stored and read like the other words (`terms.quest`, `terms.category`, defaults «مهمة /
  مهام», «فئة / فئات»). Texts name them with placeholders the translator fills (`{questOne}`, `{questMany}`, `{questOneCap}`,
  `{questCap}`, the same for `category`, `player` and `operator`; ADR-252), so a screen never passes them. Arabic takes a renamed
  noun only as a label or heading, an indefinite object or a construct, and is otherwise rephrased with no noun (ADR-253). Alone as
  the name of a page, a tab, a menu entry or a section it is `{questHeading}`: one Arabic word gets its article there («المهام»,
  «المستكشفون»), a phrase stays as it was typed. The player app and staff mode use them (staff mode loads the event's configuration
  with the player app's cached copy, ADR-254); Questify home keeps the defaults. Every page of an event in the dashboard says them
  too (T-311c, ADR-264: the event layout reads them once; the kiosk page, the public code page and the Event words form keep the
  defaults, Q-227); the big screen (T-504) shows its score in the event's currency word.

## As built (T-403b): Questify quests and campaigns

- **Data, not code (ADR-278):** the Questify team creates always-on quests and seasonal campaigns in the console
  (`/v1/admin/questify`; the page is `/console/questify`, built T-403c). A quest has a title in Arabic and English (1–80 characters, no control or
  bidi characters), a metric from a closed list (events played, cities played, quests completed), a target (1–1000), an
  XP reward (1–10000) and an order; a campaign has a name and a window entered in Saudi time. No new metric, reward kind
  or screen can be added this way (rule 7).
- **Safe edits:** a campaign is published only before it starts; once started its start is fixed and its end only moves
  later; once a quest can pay (active always-on, or its campaign published) its metric and target are fixed and it stays
  active until retired. Titles, XP (later awards only), order and names stay editable. Retiring hides a quest or
  campaign and keeps every award. At most 20 quests per campaign and 50 always-on.
- **Seeded:** attend 3 events and play in 2 cities, 300 XP each, live from the deploy (ADR-279).
- **Audit:** every change is in the audit log with the admin, the ids and the names of the fields changed.

## As built (T-404c): levels only (ADR-760, ADR-764, ADR-765)

- **Tier XP is data:** the `xp` setting's `bronzeXp`, `silverXp` and `goldXp` (0 to 1000, default 50, 150, 300) are edited in the
  console's Amounts tab; a change applies to tiers earned from the save on; 0 pays none.
- **Achievement items are data:** each achievement may unlock one item at a tier the admin picks (the door takes it; the
  console's field is T-404d). A change is refused once a player owns it from that achievement.
- **No currency and no shop:** nothing in Questify has a price (`gems` setting removed, 0163). An event's currency icon may
  still be a gem; that is the event's word for its points (ADR-768).

## As built (T-410): the shop's window after the event

- **Per event, on the dashboard's Rewards page (ADR-336, FR-1018):** the days the rewards shop stays open after the
  event ends, 0 to 30 whole days, default 3 (0 closes it at the end); owner or editor in scope. Before the end any
  value; after the end only a longer window; once closed it is frozen, lengthening included (409 `shop_window_locked`,
  enforced again by a database guard). The dashboard and Home show when it closes in the event's zone (T-410b, built).
- **The close is a rule, not a setting:** nothing is written at the close (ADR-337), and no switch reopens a closed
  shop. The event's `shop` feature switch still hides the shop and Home's window entirely.

## As built (T-606): an event's layout

- **Where it lives:** `event.config.layout`, `{bar: {order, hidden}, home: {order, hidden}}`, composed into the event's
  configuration as the items to show in order (`layout.bar`, `layout.home`; ADR-391). The app reads it with the rest of the
  configuration, keeps the last working copy, and falls back to Questify's own layout for a list that is damaged or leaves
  out a protected item.
- **What can move:** the event bar's Quests and Rewards tabs (order and hide) and Home's blocks (order and hide). Home, the
  scan button (scanner and My QR) and Profile (Settings, legal, account deletion) are always on the bar; the points and
  place, the prizes that wait, and the history and event info links are always on Home. The server refuses a layout that
  hides one (422 `layout_item_protected`) or has more than five bar slots; the dashboard's switch for them is locked.
- **Three places on Home (ADR-873):** `HomePlace` in `packages/shared/src/layout/layout.ts`; the player app and the design center
  both read it.
  - `town`, on the town at the top: `countdown` and `upNext`. An organizer shows or hides them; nothing moves them.
  - `first`, right under the town: `standing` (the player's points and place), then `prizes` (what waits for them). Neither
    moves, neither can be hidden.
  - `list`, below both: every other block and the organizer's cards, in the organizer's order (`isListed`).
- **On a wide page** (a tablet, from 736 points) what stands under the town has two columns, and neither is empty (`apps/app/src/event/halves.ts`):
  the player's own parts start the first and the organizer's list starts the second; the last blocks of the list go under the player's own
  while that column is the shorter one. With nothing of the player's own there, the list fills both, like the columns of a newspaper.
- **The list's own order**, for an event that never saved one: `live`, `goal`, `banner`, `announcements`, `quickLinks`, `page`,
  `streak`, `featured`, `ranking`, `podium` (starts hidden), `sponsors`, `links`. A saved order stays as it is.
- **A block with nothing true to say is not drawn**, whatever the layout says: the community goal only while the event runs, or
  once it was reached and pays; the streak only while the event runs; a door only when it leads somewhere. Hiding `banner` hides
  the event's own banner too.
- **Switches win:** an item whose feature switch is off (Rewards with the shop, Home's ranking and goal, the live moments)
  stays off whatever the layout says; the layout never turns a feature on.
- **Presets:** four approved layouts in code (`LAYOUT_PRESETS`): Questify default, Play first, Prizes first, Essentials.
  Picking one saves its layout; retiring one from the list leaves every event that used it as it was.

## As built (T-610): Home's own blocks

- **Where it lives:** `event.config.layout.content` next to the order: `banner` (up to five slides), `quickLinks` (up to six), `featured`
  (a quest or a reward) and `cards` (up to six text and countdown cards, each in Home's order as `card:<id>`); ADR-395. The composed
  configuration carries the content of the blocks that are shown only.
- **What a player sees:** the banner as one plain banner or, from two slides, a slider that moves on every five seconds (not with reduced
  motion, not after a touch), with dots; quick links as icon buttons (one to a switched-off screen is left out); the featured quest or
  reward from the player's own lists (nothing when it is not there); the podium of the top three (starts hidden; needs the ranking switch);
  a text card; a countdown card that, at zero, hides or shows its message.
- **Allowed taps:** nothing, the agenda, the map, the shop, one quest, or an https web link (asks before it opens). No other scheme.
- **Text:** plain, cleaned and bounded on the server; drawn as text, never as HTML or Markdown; nothing in it is tappable.
- **Presets and Reset to default** arrange Questify's blocks and keep every card and word; the organizer's cards follow the blocks.
- **Not built yet:** pictures in a banner slide or a card (T-610b, Q-149).

## What can be configured

| Area | Configurable | Limits and protections |
|---|---|---|
| Features | Switch any feature off, platform-wide or per event; an off feature is hidden as if absent, with an optional message (F-278) | Switching off a feature never adds one. Store listings always describe everything as on (NFR-022) |
| Texts | Every string in the app as key, Arabic, English, edited live (F-277) | Placeholders (`{player}`, `{quest}`, points) cannot be removed; both languages checked on save |
| Renamed words | Player, operator, quest, category, currency name and icon per event (ADR-058) | Singular and plural required, each in one language at least, which then stands in both (NFR-014, ADR-898) |
| Layout | Reorder home blocks, rearrange the 5-item bar, hide pages, pick an approved preset (ADR-090, ADR-391) | A protected set of bar items cannot be hidden (FR-1750) |
| Branding | Logo, banner, accent colour from an approved palette (ADR-085) | Theme itself is code, not data (ADR-093); colours are tokens so a second theme can be added later (NFR-024) |
| Quests, categories, rewards, sessions, maps, sponsors | Everything an organizer creates | Typed by shared schemas; live edits ask "future only / also past" with confirmation (ADR-063) |
| Tuning numbers | Built (T-703, ADR-451): flag burst count and window, rehearsal cap, readiness look-ahead (server-only, never sent to a phone), live-poll seconds, username change days, days a guest list stays after its event (server-only, ADR-859), edited on the console's Switches page. Still code (Q-410): QR refresh, login-code limits, reservation time, push/SMS limits, "running low" levels (F-279, Q-074) | Each has a safe range and is a whole number; out-of-range saves are refused; a stored number the readers cannot use gives the shipped one |
| Platform messages | Built (T-703b, ADR-470 to ADR-473): banner on Questify home (scheduled, shown by the phone's clock inside its window); maintenance mode, global or per event (F-280, F-281), edited on the Switches page | Maintenance holds the play doors with 503 and shows its message; staff, the console and the config door still work |
| Catalog | Items, achievements, tier XP (F-216) | |
| Questify quests | Always-on quests and seasonal campaigns: titles, metric (closed list), target, XP, order, window (FR-710, FR-711; T-403b) | Condition fixed once a quest can pay; a campaign published only before it starts; caps 20 per campaign, 50 always-on |
| Templates and legal | SMS/email/push templates with CST rules checked on save; terms, privacy, guidelines, DPA as versions with forced re-acceptance (F-288, F-289) | Promotional templates cannot omit opt-out; versions are never edited, only replaced |
| Content | Daily questions, word bank, help/FAQ, word lists (F-261, F-313, F-287, F-290) | A day with no daily word shows no game |
| Intro cards | Edited by admin (ADR-096) | |

## What is not configurable (needs a release)

New quest types and mini-games; new screens and flows; theme and animation code; other celebration
animations (an event chooses how much of the one plays); anything native (NFC behavior, wallet formats). Left out of v1 on purpose (ADR-093):
theme settings as data, gradual rollout, seasonal campaigns of configuration (Questify quest campaigns, FR-711, are
data; Q-246), per-country settings, draft/preview/publish, version rollback, A/B tests.

## Over-the-air updates (Q-033)

EAS Update can ship fixes to the app's JavaScript without store review. Policy (ADR-073): **bug fixes
only, never a new feature or a change of purpose**, and never a way around ADR-007. Anything that
changes behavior goes through the store. Counsel and a read of Apple's current wording confirm this
before the first use.

## Audit

T-402b souvenir rules are organizer data: bilingual public cosmetic names, a shipped frame/chest/title renderer,
one of4 audiences and category/rank parameters. Explicit activation freezes item content and the nonempty eligible
quest set; stop prevents future grants without recall. New behavior/art mechanics still require a release. Private
event attribution is separate from public cosmetic names. Rank rules must activate before confirmed results;
existing snapshots are not reconstructed.100 rules/event, ranks1–100. Configuration uses no remote art/code service.

Every platform and event configuration change writes an audit entry (who, what, before, after, when)
that is never edited (FR-1409, NFR-019).

### T-502 announcement constants (Proposed ADR-358, 2026-10-29)

Code constants until T-703: title 60, full body 500, push/center body 140 code points; schedule 2 minutes–180 days,
due lateness 30 minutes, rolling event caps 3/hour and 10/day. Shared exports bound form/API; migration 0081 is the
authoritative reservation/rate door. Tests tie shared caps to the DB. No runtime channel selector, remote code,
email/SMS configuration. Future configurable caps need the same rolling-window invariant tests.

### T-504 the big screen's scenes (Proposed ADR-365)

The scenes a big screen runs and their order are data: one `big_screen` row per event, edited on the dashboard's Big screen
page by owners and editors (default: ranking, community, poll). The ranking is offered only while the event's ranking switch
is on. The whole feature is the `bigScreen` gated add-on (FR-1729), unlocked per event by a Questify admin. The rotation time
(15 seconds) and the poll interval (3 seconds) are code constants; a per-event time is not built until asked (Q-333).

### T-605 the guided setup's texts (Proposed ADR-390)

The wizard's step names, questions, add-on cards and hints are the keys `wizard.*` (and its buttons `setup.*`) of the shared
catalog, shipped in Arabic and English. The organizer dashboard reads the translation store (`GET /v1/translations`) and lays
a usable value (not blank, same placeholders) over the shipped text, so a Questify admin's edit shows without a release; a
store that cannot be read leaves the shipped texts. Which steps exist, their order and what each step shows are code: the ten
steps of FR-1846. The add-on cards are the registry's gated features, locked until `event_entitlement` holds them.

## As built (T-613): the event info page and one extra page

- **Where it lives:** `event.config.layout.info` is the info page's sections as an order and a hidden set (`about`, `venue`, `when`,
  `schedule`, `faq`, `contacts`, `rules`), and `layout.content` gains the organizer's `about` text, `faq` (up to 12 questions with
  answers), `contacts` (up to 5: an email address, a phone number or an https link) and `page` (ADR-398). No new table, no migration.
- **Reorder and hide:** the Layout page lists the sections like the bar and Home; the owner or an editor drags or moves a row and
  switches it; the preview has an "About the event" screen that follows the draft. The official rules cannot be hidden (the
  server refuses it, 422 `layout_item_protected`); the schedule link starts hidden and shows only while the agenda is on. A section
  with nothing to say draws nothing.
- **The extra page:** a title and up to 12 parts (heading, paragraph, list, link), edited under the Home list ("Extra page"); it
  opens from a Home card with its title. Hiding the card takes the page off the phone and keeps the draft on the server. A part can
  also be a picture (T-613b).
- **The player app** reads `layout.info` and the content from the composed configuration; a damaged entry or part is left out,
  a page with no valid part is no page, and an app that predates the page ignores the new fields.

## As built (T-614): the event's renamed labels

- **Where it lives:** `event.config.texts`, `{ar: {key: text}, en: {key: text}}` (ADR-399), the translation store's own shape, per event. The
  composed configuration always carries `texts`; the app keeps it in the last working copy with the rest and reads it tolerantly
  (`readEventTexts`: only approved keys, a text within the length, no control or bidi override characters, the right placeholders).
- **The approved list is code** (`EVENT_TEXT_KEYS`): Home, Quests, Map, Scan, Rewards, Ranking (`nav.*`), which the bar, the screen
  titles and the shop title share. Any other key is refused (422 `invalid_texts`), so a legal, consent or store-required text can never be
  reworded. The currency word stays in Event words. The player's own page has no title inside an event, so it has no name to change (ADR-879); one that
  an event stored before is dropped when it is read.
- **Rules:** cleaned like Home's words (`cleanBlockText`), 24 characters at most, a value-carrying placeholder must stay and none may be
  added; the event's own word placeholders (`{questCap}`…) may be left out. A blank text falls back to the platform's text, per language.
- **Showing:** `withEventTexts` lays the event's texts over the translator (the player app's `TermsScope`), and the event's words are filled in after, so a label that kept `{questCap}` shows the event's word. Staff mode keeps Questify's text.
- **Dashboard:** the Words tab of the design center, owner and editor; see ADR-399. "Bar names" are the bar's five in the bar's order, "Pages" the one that
  only heads a page (Ranking).

## As built (finish program): the design center

- **One place for how an event looks:** Design in the event's menu, with the tabs Look (`/design`), Layout (`/layout`) and Words (`/texts`). They
  share one draft and one Save bar: going from tab to tab keeps what is not saved, and one press sends each changed part to its own door
  (`PUT …/branding`, `…/terms`, `…/layout`, `…/texts`). What a door refuses is said under its field, on the tab that holds it.
- **Styles:** four in code (`EVENT_STYLES`): Lantern night, Race, Souk, Calm. A press sets colour, coin, arrangement, ranking and celebration
  at once, and Undo brings back what was there. It never touches words, pictures, the organizer's cards or how Quests and the shop are drawn, and
  never hides the Rewards tab or the sponsors: a new event has neither yet when its style is chosen. An event stores what a style set, never its name:
  the style that fits the choices is marked, and "Custom" stands beside the heading when none does. Each card draws the page its style changes most
  (`pageOf`): the podium, the shop, the plain places, the town.
- **The bar's list** (Layout) has the bar's five places in the bar's order (`barPlaces`). Home, Quests and Rewards move; Scan has a lock; Map leads to
  Features, where it is switched. The bar over the list is drawn as the phone draws it, from the right in Arabic.
- **Both languages of a text** stand side by side on Layout and Words, and one of the two is enough (ADR-898). An empty field shows what stands in for it:
  the text of the other language, with a mark that it is written in one only, or Questify's own word. The phone has language keys of its own and follows the
  field somebody writes in; it also opens the page where the text is seen.
- **What the points are called** is written on Words with the event's other words; Look keeps their coin and leads there ("Edit name").
- **On a window without room for the phone**, "Preview" stands in the title's line, which stays at the top while the page scrolls. Closing the phone leads
  back to the same box and the same place on the page.
- **Celebration:** `event.config.layout.looks.celebration`, `calm`, `classic` (default) or `festive`: how much of the one quest celebration
  plays, never another picture or meaning; reduced motion shows the still result whatever is chosen.
- **The phone beside it** is the player app itself, at `/play/event/{id}?preview=1` in a frame without an origin (ADR-864): it has no session,
  storage or network door of its own. The dashboard reads the event and hands it the answers, the draft laid over them, so a choice shows at once.
  Pictures of the event are the only thing it loads by itself, by the signed links the dashboard gives it.
  Its clock stands at the moment "Show" names (the event's start, its middle, its end), and at the real time while the event runs.
- **A new event's last step** (`/events/{id}?step=look`) has the styles, the colour, the logo and the cover beside the same phone. Only there every
  choice is saved as it is made, one door after another, with Undo beside "Saved"; one the server refuses is taken back. Only a draft has this step: on an
  event with players each choice would reach them without a press on Save.

## As built (T-615): how players are named

- **Where it lives:** `event.name_display` (`username`, `full_name`, `both`) and `event.name_audience` (`staff`, `everyone`), columns on the event (ADR-400), set from the "Names"
  section of the Joining page by an owner or an editor. The default is usernames for the staff; a duplicated event starts on it.
- **The full name** is the answer to the event's Full name join field. The setting needs that field, and the field cannot be removed while names are shown.
- **Who is told:** the join card shows one sentence for the audience (staff only; everyone instead of the username; everyone next to it) and the join records it per player.
  Players see each other's full names only where the setting says everyone and they were told so; staff see them by the setting alone.
- **Where it shows:** the event ranking and today's, the revealed results, the big screen's ranking and finale, the station's result and the prize desk. Questify-wide pages stay on usernames.
- **Locked:** widening to everyone is refused once a player who was not told is in; narrowing is always allowed.

## As built (T-713): Questify home's layout

- **Where it lives:** `platform_setting` key `questifyHome`, `{order, hidden, banner}`, composed into `GET /v1/config` as
  `questifyHome: {blocks, banner}` (the blocks to show in order; the banner's slides while the banner block is shown; ADR-510).
  It is the platform's, not an event's: an event keeps `event.config.layout` (T-606).
- **What can move:** eleven blocks (`banner`, `notices`, `code`, `account`, `operator`, `invitations`, `streak`,
  `dailyChallenge`, `dailyWord`, `events`, `quests`). Six are always shown and only move: `notices`, `code`, `account`,
  `operator`, `invitations`, `events` (ADR-511). The console (`/console/home`) and the database door both refuse a layout that hides
  one. A block keeps its own conditions: a streak the platform switched off, or a game with nothing today, draws nothing
  whatever the layout says.
- **The banner:** up to five text slides in both languages; a tap opens nothing or an https link after the player agrees
  (ADR-512). Pictures on the slides are not built yet (Q-472).
- **Saving:** one audited door, reverted through the audit log; a save clears the settings cache. The app draws the last
  working copy first and the fresh one after; a missing or damaged layout is the order the screen always had (ADR-514).

## As built (T-802b): the player intro's cards

- **Where it lives:** `platform_setting` key `playerIntro`, `{order, hidden}`, composed into `GET /v1/config` as
  `playerIntro: {cards}` (the shown cards in order; ADR-610). It is the platform's, not an event's.
- **What can move:** four cards (`join`, `quests`, `points`, `prizes`) in the console at `/console/intro`. None is always shown;
  at least one stays shown (the console, the shared check and the database door all refuse a layout that hides every card).
  The cards' words are the `onboarding.*` texts, edited in App texts (T-702).
- **In the app:** the intro plays the last working copy's order at once, else the fresh configuration if it arrives within 1.5
  seconds, else the shipped four, and keeps that order for the whole run (ADR-611). A name the app does not know is skipped; the
  language step and the endings are not cards and are not affected. After a join, "You're in {event}" stands where the join card
  stands and is hidden with it (ADR-612).
- **Saving:** one audited door, reverted through the audit log; a save clears the settings cache.
