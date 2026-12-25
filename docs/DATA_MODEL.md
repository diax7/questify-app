# Data Model — Questify

> What the app stores, how it relates, and what is sensitive. The migrations (`apps/api/migrations`)
> are the truth for columns, types and rights; this page says what each table is for and which rules
> it keeps. User-facing texts are stored per language.

## Quiz values and the change log (migration 0203, ADR-842)

Migration 0203 adds `member_quiz_values(uuid)`. The stable function returns visible quiz identifiers and base maxima only, after active membership, category audience and visibility checks. A saved quiz attempt fixes the rate and question count. Its search path is fixed. Public execution is revoked and the app role may call it. No enrollment, payout or ledger rows are rewritten.

The event change log uses a scoped read of existing staff audit records, recovered bilingual titles and safe fields. The route adds no store for identity data and no write access. See ADR-842.

## Entities

```mermaid
erDiagram
  ORGANIZER ||--o{ ORGANIZER_MEMBER : has
  STAFF_USER ||--o{ ORGANIZER_MEMBER : is
  ORGANIZER ||--o{ EVENT : runs
  EVENT ||--o{ CATEGORY : contains
  CATEGORY ||--o{ QUEST : contains
  EVENT ||--o{ ENROLLMENT : "joined by"
  PLAYER ||--o{ ENROLLMENT : joins
  ENROLLMENT ||--o{ QUEST_COMPLETION : completes
  QUEST ||--o{ QUEST_COMPLETION : "completed as"
  ENROLLMENT ||--o{ LEDGER_ENTRY : "points record"
  EVENT ||--o{ REWARD : offers
  ENROLLMENT ||--o{ REDEMPTION : reserves
  REWARD ||--o{ REDEMPTION : "claimed as"
  PLAYER ||--o{ XP_ENTRY : earns
  PLAYER ||--o{ PLAYER_ITEM : owns
  ITEM ||--o{ PLAYER_ITEM : "is held as"
  EVENT ||--o{ STAFF_ASSIGNMENT : staffs
  PLAYER ||--o{ STAFF_ASSIGNMENT : "works as"
  ENROLLMENT ||--o{ FLAG : "raises"
  PLAYER ||--o{ AUTH_SESSION : "signs in with"
  PLAYER ||--o{ DEVICE : uses
  PLAYER ||--o{ CONSENT : gives
  EVENT ||--o{ EVENT_SESSION : schedules
  EVENT_SESSION ||--o{ SESSION_REGISTRATION : "booked by"
```

Operators are **players** with an event role (`STAFF_ASSIGNMENT`), not a separate account type
(the personal operator QR of ADR-057 identifies the player). Organizer owners, editors and Questify
admins are **staff users** with their own email-and-password accounts (ADR-078).

## Core entities

### player
| Field | Type | Constraints | PII | Notes |
|---|---|---|---|---|
| id | uuid | PK | no | |
| username | text | unique after folding (`username_fold`: case, أ/إ/آ→ا, ة→ه, ى→ي); CHECK: 3–30 Arabic letters without marks, Latin letters, digits, `_` (migration 0016) | yes (public) | The @username (gamer tag); written only by `create_player` and `rename_player` (the word lists, the change limit and the history), never by the API role directly. Every name kept in `username_history`. NULL exactly when the account is deleted (`player_tombstone` CHECK, T-217) |
| avatar | text | one of `falcon`, `fox`, `camel`, `owl`, `lantern`, `explorer-hat` (CHECK, the same list as `AVATARS`) | yes (public) | Questify's default avatars (FR-117); the player changes it freely. Others see the character the player wears instead, if they wear one (`worn_avatar`, 0256) |
| phone_e164, email | | moved to `player_contact` (migration 0005) | **yes** | Only the player and Questify admins can read them; organizers cannot (see below) |
| birth_year | smallint | nullable | yes | Age gate (13+); set only at sign-up, never changed by the API role |
| city, interests | | moved to `player_preference` (migration 0070, T-407) | yes | Private to the player; see "Marketing consent, interests and city" below |
| character_id, frame_item_id, title_item_id | uuid | FK | no | Avatar parts |
| locale | text | `ar`/`en` | no | |
| xp, level | | moved to `player_xp` (migration 0039, T-401) | no | Lifetime; see "Questify XP" below |
| status | enum | active, banned, deleted | no | Bans stick after deletion (ADR-084). `deleted` is a tombstone: only `erase_player` makes it (T-217) |
| created_at, deleted_at | timestamptz | | no | |

### username_history, username_word (migration 0016)
`username_history (player_id, username, reason signup|rename, changed_at)`: every name a player had, written by a
trigger on `player`; append-only for every role (`erase_rows` deletes a deleted player's rows under the erasure flag, T-217); no grant to the API role; the
change limit counts `rename` rows only. `username_word (word, match word|part, language)`: the lists that refuse
usernames (ADR-119), stored folded and letters only (a CHECK refuses anything else), no grant; read inside
`create_player` and `rename_player` through `username_blocked(name)`.
Migration 0177 (ADR-817): `join_answer.name_blocked boolean` (false by default): a Full name answer that holds a list word,
set by a trigger as the answer is written and by `name_flag_sweep` (a paged sweep the lifecycle tick runs) after a list
change, marked by a statement trigger on `username_word` and `full_name_allow`; no backfill (the migration leaves the sweep
pending); `public_full_name` gives no flagged name. `full_name_allow (word, language)`: name words
the full-name check skips (real names that hold a list entry; an Arabic one also with ال بال وال لل before it and ي يه ه
after it), no grant. `full_name_recheck`: the sweep's one row (`pending`,
the last answer key), no grant.
Migrations 0178, 0180 and 0181 (Q-754, ADR-817) read a word of a full name in more forms before it is compared: without its usual
prefixes and endings, and with look-alike letters and signs folded. `full_name_allow` holds the real names the rule would refuse. Some
entries of `username_word` are there for full names only: do not drop them as redundant. The exact rules stand in the functions and
in their corpus (`test/db/full-name-corpus.ts`).
Migration 0185 (FR-1779, ADR-817): `full_name_allow` is also edited from the console (`admin_name_allow_add`,
`admin_name_allow_remove`, read by `console_name_allow`), the word stored as `full_name_fold` reads it and its language taken from
its letters. `full_name_probe (name)`: the corpus' abusive names (`test/db/full-name-corpus.ts`), read only by the add door,
which refuses a word that would let one of them through; no grant.
Migration 0118 (T-704): `reason` gains `admin` (a rename by `admin_rename_player`, not counted by the change limit), and
`username_retired (fold PRIMARY KEY, retired_at)` holds a name an admin took away, folded, with no player id;
`username_blocked` refuses a retired name to everyone (ADR-420). No grant.

### player_admin_action (migration 0118, T-704)
`player_admin_action (id, player_id, admin_id, kind rename|reset_sign_in|contact_reveal, reason_code, note, from_username,
to_username, created_at)`: what Questify did to an account, with the internal note (10 to 300 characters) and, for a rename,
both names (ADR-419). Append-only for every role; `erase_rows` deletes the player's rows under the erasure flag. No grant:
written and read only by the console's admin doors. The audit log holds the same actions with ids and codes only.
`player.tokens_valid_after` (timestamptz, NULL until the first reset): a token created at or before it is refused by
`player_session_owner` and `rotate_player_refresh` (ADR-421); set only by `admin_reset_player_sign_in`, `admin_ban_player` and
`contact_return_confirm` (0243).
Migration 0243 (ADR-859): `kind` gains `give_back_contact`. Migration 0122 (T-709c): `kind` gains `revoke_tiers` and `restore_tiers`. Migration 0120 (T-705): `kind` gains `ban` and `lift_ban`; `player.ban_action_id` points at the ban in force (its reason
code is what the player is shown; a CHECK keeps it on banned rows only; erasure clears it first). `player.status` is written
only by `admin_ban_player` and `admin_lift_ban` (the API's role has no UPDATE on it, ADR-429). BEFORE INSERT guards on
`ledger_entry` and `xp_entry` pay a player who is not active nothing (PB423; refunds, removals and lowerings
pass, ADR-430).

### player_block (migration 0120, T-705)
`player_block (blocker_id, blocked_id, created_at, PRIMARY KEY (blocker_id, blocked_id), CHECK blocker <> blocked)`: a
player's own block list (FR-1415, ADR-431), 500 at most. No grant: written by `block_player` and `unblock_player`, read by
`own_blocks` and, through `blocked_by_me`, by the masked reads (rankings, results, Questify boards, public profile) and
`meet_refusal`. `erase_rows` deletes the rows of an erased account in both directions.

### staff_email_change and team_alert (migration 0130, T-701b)
`staff_email_change (id, staff_user_id, organizer_id, requested_by, identity_check, reason, old_email, new_email,
token_hash, stop_hash, code_hash, attempts 0-5, resends 0-3, last_sent_at, created_at, expires_at (+60 min), applies_at,
state pending|held|confirmed|cancelled|stopped|expired|send_failed|email_taken, completed_how password|waited,
disputed_at, closed_at, hold_notice_at (0169))`: an owner's sign-in email change (ADR-490..492). One open (pending or held)
per account. `hold_notice_at` records the notice to the old address; a waited apply without it closes `send_failed` (ADR-815). The
confirm and stop tokens are HMACs of the change id under the auth key; only their SHA-256 is stored, the code as an HMAC
bound to the change. Addresses live only here, erased 180 days after closing (`owner_email_purge`, the lifecycle tick,
which also expires a pending change past its hour). Rows go with their account (`ON DELETE CASCADE`). No grant.
`team_alert (id, kind urgent_report|email_change_dispute, target_kind, target_id, event_id, report_id, change_id,
organizer_id, dedupe, state queued|sending|sent|failed|uncertain|skipped, attempts 0-3, lease, lease_until, created_at,
finished_at)`: Questify's own ids-only outbox, written by the `report_team_alert` trigger (the first urgent report of a
target's open episode) and `owner_email_stop` (a dispute), claimed by the team alert worker, deleted 30 days after it
finished. No grant. `content_report` gains `urgent` and `due_at` (set by the `report_urgency` trigger at insert: live
event, 1 hour; else 24 hours). `platform_setting` key `moderation` holds `alertEmail` and `appealEmail`, written only by
`admin_set_moderation_addresses`.

### content_report and content_hold (migration 0121, T-705b)
`content_report (id, reporter_id, event_id, target_kind, target_id, snapshot, reason, note, marked, status
open|actioned|dismissed, outcome, handled_by, handled_at, created_at)`: a player's report (FR-1411, ADR-433). `target_kind`
is `quest|reward|announcement|category|session|sponsor|event|username`; `target_id` is the row (a player's id for a
username); `snapshot` keeps what it said then (4 KB at most; of a quest also its place and tip, unless it is locked for the reporter: 0216, 0217); `event_id` is NULL only for a username reported outside an
event. One open report per reporter and target (partial unique index). No grant: written by `report_content` (the calling
player), read and closed by the console's doors, deleted 180 days after handling (`purge_handled_reports`, the lifecycle
tick). `erase_rows` deletes the reports about an erased username and sets `reporter_id` NULL on the account's own.
`content_hold (id, kind quest|reward|announcement, target_id, organizer_id, event_id, reason_code, note, was_visible,
held_by, held_at, released_at, released_by, release_note)`: an unpublish by Questify (FR-1414, ADR-434), one live hold per
target. The team reads its own event's holds (policy on organizer and event scope); only `admin_unpublish` and
`admin_republish` write. `reward.held_at` (no update grant) marks a held reward; a trigger keeps a held quest's `visible`
false; `announcement.skip_reason` gains `held`.

### player_acceptance (migration 0017)
`player_acceptance (player_id, document terms_of_use|privacy_policy|community_guidelines, version, method
signup|sign_in|reaccept|submission, accepted_at)`, primary key (player, document, version): which version of each
player document a player accepted and how (FR-1705, FR-1706). Sign-up and sign-in copy the versions the code
request carried (`player_login_challenge.terms_version` and `privacy_version`, NOT NULL, so no challenge, and so
no player, exists without them), at the challenge's time; re-acceptance and the guidelines go through
`accept_player_documents(documents jsonb, how text)` (`how` is the `method`: `reaccept` or `submission`),
bound to the calling player. Forced RLS: a player reads only their
own rows; no write grant to the API role; append-only for every role (`erase_rows` deletes them under the erasure flag, T-217).
Players created before 0017 have no rows and are asked again.

### Account deletion (migration 0038, T-217, ADR-175 to ADR-178)
- **Tombstone:** a deleted player keeps `id`, `status = 'deleted'`, `deleted_at`; `username` and `birth_year` NULL,
  `avatar` the default. Enrollments stay (active and pending ones become `left`, a ban stays), with the ledger,
  completions (`device_id` cleared), frozen `result_place` and `final_rank` rows, `achievement_earned` tiers (T-403),
  `questify_award` rows and their XP entries (T-403b), the streak rows
  (`event_streak_day`, `questify_streak_day`, `questify_streak_reward`, T-405), the ranking boards (`xp_board`, T-408)
  and handed-over redemptions; they name no one.
  Deleted: contacts, sessions, refresh tokens, username history, acceptances, fingerprints, join answers, the
  player's flags, operator assignments; `ledger_note.reason` of their entries cleared. `bulk_award.reason` stays (Q-144).
- `player_fingerprint (player_id, fingerprint, created_at)`: the keyed fingerprint (`deletionFingerprint`, an HMAC
  under a key only the API holds) of every contact the account ever held, written by `sign_in_player`, `create_player`
  and `confirm_contact_change` from the challenge's `contact_fp`. No grant; definers only.
- `erased_mark (fingerprint, event_id NULL, kind banned|welcomed, expires_at, created_at)`: what a deleted account
  leaves, no player id. `banned` per event it was banned from (until the event's data goes) and with `event_id` NULL
  for a platform ban; `welcomed` per event whose welcome it got, until the event ends. Read by `erased_marked` in the
  join definers (`not_allowed`), `grant_welcome` (no second welcome) and `platform_marked` in sign-in, sign-up and the
  contact change. No grant.
- `player_deletion_challenge (id, token_hash, player_id NULL, contact_key, code_hash, attempts ≤ 3, expires_at,
  deletion_hash, deletion_expires_at, erased_at, created_at)`: the deletion code (never a sign-in), then the 10-minute
  deletion token; `player_id` NULL when no account uses the contact. Once used (`erased_at`), `player_id` and
  `contact_key` are cleared, so it names neither the tombstone nor the contact. Swept an hour after it ends. No grant.
- `erase_player(deletion, forfeit, request)`: player `FOR UPDATE` → enrollments by id `FOR NO KEY UPDATE` →
  `end_reservation(…, 'erasure', 'system', NULL)` per pending item (`redemption.ended_by` gains `erasure`) → the
  writes; audited `player.delete` with counts. The join definers read the caller `FOR KEY SHARE` first, so a join in
  flight waits for a deletion and then refuses.

### player_contact (migration 0005)
| Field | Type | Constraints | PII | Notes |
|---|---|---|---|---|
| player_id | uuid | PK, FK player | no | |
| phone_e164 | text | unique, +966 only (ADR-030) | **yes** | |
| email | text | unique, lowercase | **yes** | At least one of phone or email |

Kept apart from `player` so an organizer, who can see the players in its events, never sees their phone or email.
Since T-108 (migration 0020) the API's role cannot insert or update it: rows come from `create_player`, and a change
or an added identifier goes through `confirm_contact_change`, and an earlier one returns through `contact_return_confirm` (0243).

### player_contact_challenge (migration 0020)
`player_contact_challenge (id, player_id, token_hash, channel, contact, code_hash, attempts ≤ 3, expires_at 5
minutes, created_at)`: one live challenge per player (a new request replaces it), bound to the player; the contact is
held minutes and swept an hour after expiry. No grant to the API's role: `start_contact_change` and
`confirm_contact_change` only. A confirmed change is audited as `player.contact_change` with the channel and the
kind (added or replaced; returned or removed by a way back, 0243), never the contact.

### player_contact_return (migration 0243, ADR-859)
`player_contact_return (player_id PK, channel, contact, contact_fp, token_hash, action_id, created_at, expires_at 24 hours,
used_at)`: the one open way of a player back to an earlier contact. The contact is in clear only until the way is used, then it
is null; the row goes with the sweep once its 24 hours are over, and with the account. Only the SHA-256 of the link's token is
held. No grant: `admin_contact_return_open` and `admin_contact_return_unsent` (support), `contact_return_view` and
`contact_return_confirm` (the link). Every try is audited as `player.give_back_contact`; what a return changed is audited as
`player.contact_change`, by the system, with support's action id. While it is open the player's own data export leaves the
action out (`data_export_support`), so whoever holds the account now does not learn of it before the person confirms.

### Who may write what (column rules, migration 0005)
Row-level security picks rows; column grants and guard triggers close the columns that matter. For the API's role:
- `enrollment.score` and `balance`: **never written by hand.** They are copies of the points ledger; T-105 adds the ledger and the trigger that keeps them in step. A player may enroll only themselves, only in an event they can see, only as pending or active, and may only change their own status to `left`; the event's organizer or an admin changes any status.
- `player.status`: only a Questify admin (since T-217 a player no longer sets their own `deleted`: `erase_player` does, and the tombstone CHECK stops anyone making or reviving one by hand). A new player is always created active.
- `organizer_member`: only the organizer's owner (or an admin) adds members or changes an editor's event limit; an editor may leave; the owner never removes or demotes themselves, and removes an editor only through `remove_member` (0242). Roles change only inside `accept_invite`, never through the API's role. The person who creates an organizer becomes its first owner. Owner checks run in the database (`app_is_owner`).
- `staff_user`: the API may change only `password_hash` (migration 0002).

### staff_user
| Field | Type | Constraints | PII | Notes |
|---|---|---|---|---|
| id | uuid | PK | no | |
| email | text | unique, lowercase (the API normalizes with NFKC, trim, lowercase) | **yes** | Looked up through the `app.auth_email` setting at sign-in |
| password_hash | text | argon2id | **secret** | Never logged or exported |
| platform_role | enum | none, admin | no | One admin role (ADR-079) |
| status, last_sign_in_at | | | no | |

### Staff sign-in tables (T-006, migration 0002)
| Table | Fields | Notes |
|---|---|---|
| staff_login_challenge | id, staff_user_id, token_hash (bytea, unique), code_hash (bytea), expires_at, attempts 0–5, resends 0–3, last_sent_at, consumed_at | Found only by the browser's secret token. `code_hash` is an HMAC bound to the challenge id. A new challenge deletes the user's earlier ones; rows older than a day are swept |
| staff_session | id, staff_user_id, token_hash (bytea, unique), created_at, last_seen_at, revoked_at, user_agent, ip, surface (`dashboard` \| `console`, default `dashboard`; set only by `open_staff_session`, T-810d, migration 0199) | **IP and user agent are personal data**; they live only here and are swept 30 days after the session ends. The API may update only `last_seen_at` and `revoked_at`; a trigger refuses un-revoking |
| staff_password_reset | id, staff_user_id, token_hash (bytea, unique), expires_at, created_at | T-020, migration 0007. Found only by the link's secret token, never listed by user |
| auth_throttle | bucket, key (HMAC), at | Sliding-window counts for failed attempts per email and per address (IPv6 as /64) and for challenges per user. Keys are keyed hashes, never readable. Rows older than a day are swept. The platform send budget's 16 stripes per channel are rows here too (`sms_platform`, `player_email_platform`, key `sha256('questify.sms_platform.<i>')`, T-804b), and so are the right codes an address earned room from (`player_verified_phone_address`, `player_verified_email_address`, once per contact an hour by `player_verified_contact`) |
| platform_send_budget | channel (`phone`, `email`), cap, window_seconds (1 to 86,400), changed_at | The platform send budget as data (T-804b, ADR-690; seeded with Q-093's 5,000 SMS an hour and 1,000 player emails a day). The API reads it only; the owner changes it with one `UPDATE` (RUNBOOK). A trigger stamps `changed_at` when the cap is lowered or the window lengthened, and `take_send_budget` settles (all 16 stripe locks, the channel total checked) for one window after it |

The API role cannot create staff accounts or change `platform_role` / `status` (column grants): accounts come from the owner connection (the `staff` CLI) and, since T-101, from the definer functions `complete_signup` and `accept_invite_new` only.

### The organizer context (T-101, migration 0008)
1. **No staff member, no tenant.** `app_organizer_id()` returns the request's organizer only when the request's staff
   user is a member of it (or the request is a platform admin's). An organizer context without a member staff user
   opens nothing, so a forged or stale organizer id reaches no row. Future non-staff tenant contexts (jobs, operators,
   screens) get their own explicit branch when they are built.
2. **The event limit comes from the membership row.** `app_event_scope()` reads the caller's `event_scope`; NULL
   means every event, and an empty limit is refused (there is no "none"). Every table that names an event checks it
   for organizer members: `event`, `enrollment`, the players reached through enrollments, and the event entries of
   `audit_log`. Organizer-level audit entries (team changes, no event) stay readable by every member: team membership
   is not secret. A limited editor cannot create events (they would fall outside their own limit).
3. A limit names only the organizer's own events (trigger). Policies call the context functions directly, never
   through a sub-select: the event and enrollment rules refer to each other, and PostgreSQL treats any sub-select in
   that cycle as infinite recursion.
4. Organizers are created only by `create_organizer` (signed-in staff) and `complete_signup`, both with the three
   acceptances and an audit entry; the name changes only through `organizer_rename` (0223: the owner, in the seat of that
   organizer, not while it is paused; audited `organizer.rename` with both names). Members join only through `accept_invite` / `accept_invite_new`. Ownership
   moves only in `accept_invite`, and an owner invite is written only by `owner_invite` (0242, ADR-859): both, and `remove_member`
   for somebody who once owned the organizer, take the caller's session hash and ask for a session signed in, or confirmed
   by code, within ten minutes (`reauth_required`, or `QI401` from `accept_invite`). `accept_invite_new` makes the account
   and joins an editor; an owner invite stays open for that account's first sign-in. Who once owned it is read from
   `audit_log` (`organizer.owner.transfer`), which is never shortened. Lock order: invite, owner's membership, the other
   person's.

### Organizer team tables (T-101, migration 0008)
| Table | Fields | Notes |
|---|---|---|
| organizer_acceptance | organizer_id, document (organizer_terms, organizer_dpa, organizer_content_rules), version, accepted_by, accepted_at | Append-only; written only by the creation functions; members read their organizer's rows (FR-1726) |
| organizer_invite | id, organizer_id, email, role (editor, owner), event_scope, token_hash, invited_by, expires_at | One per email per organizer; one owner invite per organizer (the API's role inserts editor invites only, 0242; removing a member deletes the one that waits for them); found by members or by the link's token; swept 30 days after expiry. Email is PII |
| staff_signup | id, token_hash, code_hash, email, password_hash (NULL when the email already had an account), organizer_name, accepted versions, attempts, resends, last_sent_at, expires_at | Found only by the browser's token; swept after a day. Email is PII |

### organizer and organizer_member
`organizer(id, name, slug, status, branding jsonb{logo, banner, accent}, dpa_accepted_at,
created_at)`. `organizer_member(organizer_id, staff_user_id, role owner|editor, event_scope null|ids)`
for optional editor event limits (ADR-077). PII: names and emails of staff (via staff_user).

### event
| Field | Type | Constraints | PII | Notes |
|---|---|---|---|---|
| id | uuid | PK | no | |
| organizer_id | uuid | FK, indexed, RLS key | no | |
| join_code, slug | text | unique | no | In QR and event page |
| name_display, name_audience | text, text | `username`/`full_name`/`both` (default `username`); `staff`/`everyone` (default `staff`) | no | How the event names its players and who sees a full name (T-615, migration 0109, ADR-400). Set by the owner or an editor; a full name needs the event's Full name join field (ND422); widening to `everyone` is refused while a player who was not told is in (ND409). Not copied by a duplicate |
| status | enum | draft, scheduled, live, ended, archived | no | Matches FR-1017 and the code; activation by Questify (ADR-076); rehearsal is a mode of a draft or scheduled event (ADR-080) |
| player_limit_mode, player_limit | enum, int | hard/soft/none | no | |
| add_ons | text[] | | no | Big screen, NFC, kiosks, sponsors, branding, invitations |
| timezone, day_start_hour | text, int | default 4 | no | A real IANA zone (trigger against `pg_timezone_names`, migration 0009; read from its copy `timezone_name (name PRIMARY KEY, loaded_for)`, taken again after each server restart, since 0180; no grant. The retake deletes and refills the copy, so under REPEATABLE READ it can raise 40001 when another session retook it after the snapshot: only the event duplicate runs at that level, and it retries once; a miss that finds the copy's advisory key held answers from `pg_timezone_names` without waiting, `test/db/event-timezone.int.test.ts`) |
| kind | text | physical, virtual, workplace | no | Migration 0009 |
| venue_ar, venue_en | text | ≤ 200 | no | Migration 0009 |
| join_methods | text[] | ⊆ code, qr, link, public_list; ≥ 1; public_list only when access is public | no | Migration 0009 |
| starts_at, ends_at, shop_closes_at | timestamptz | | no | Balance closes after the shop window (ADR-048) |
| config | jsonb + config_version | schema-validated | no | `features` (the event's switches, T-602 adds `shop`, `polls`, `maps`, `agenda`), `terms` (its words, T-117) and `branding` (`{accent}`, one key of the curated list in `packages/shared/src/design/accents.ts`, or absent for Questify green; the logo and banner keys join it in T-602b) and `layout` (`{bar: {order, hidden}, home: {order, hidden}}`, T-606: the event bar's five items and Home's eleven blocks, each list in full order plus the hidden subset; absent means Questify's own order; read tolerantly, so a damaged value never hides a protected item; the approved presets are code, not rows, and an event stores the layout itself, never a preset's name); every write bumps `config_version`. See `CONFIGURABILITY.md` |
| focus_quest_id | uuid | null, or a quest of the same event (FK `(focus_quest_id, id)` → `quest (id, event_id)`); `ON DELETE SET NULL (focus_quest_id)` | no | The quest pinned as Up next (FR-1748); migration 0021 |
| managed_by_questify | bool | | no | ADR-077 |

**The event lifecycle (T-102, migration 0009).** The API's role never writes `status`: column grants leave it out of
INSERT and UPDATE, so a new event is always a draft. Questify activates it (T-210, draft to scheduled); time moves it from
scheduled to live to ended, through `advance_event_lifecycle()`, which the API calls every 30 seconds and which audits
each move as `event.lifecycle` (actor `system`); only the owner ends a live event early (`end_event_early`, audited as
`event.end`). `event_status_now(status, starts_at, ends_at)` gives the status at this moment, so nothing waits for the
tick; it is the only place the rule lives. Out of draft an event always has both times (CHECK). The times guard, judged
on the status now: scheduled keeps a future start; live keeps its start, zone and day start and its end may only move
later; ended keeps everything. Only drafts are deleted (policy), and a deleted event leaves the editor limits that named
it, except a limit's last event, which stays so the editor sees nothing rather than everything.

**Archiving (T-411, migration 0075, ADR-337 (5), ADR-341).** The lifecycle tick's last step,
`archive_ended_events()` (definer, the API's role only, no argument), moves an `ended` event to `archived` when
`archive_due(event)` holds: the shop is closed (`shop_state`), 30 days have passed since the end (`open_ticket`'s
sending window, ADR-248, so archiving never cuts it short), no `redemption` of the event is `reserved` (shop holds,
rank prizes, quest items), `event_result.revealed_at` is set or `ends_at + 60 days <= now()`, and no `ticket` of the
event is `open` (either queue). Up to 100 a run, oldest end first, `FOR UPDATE SKIP LOCKED`, the rule checked again by
the UPDATE after the lock; audited as `event.lifecycle` (`system`, `{status: ended}` → `{status: archived}`). Indexes
`event_due_to_archive (ends_at) WHERE status = 'ended'` and `redemption_reserved_event (event_id) WHERE status =
'reserved'`. Two BEFORE INSERT guards, `redemption_event_open` and `ticket_event_open` (an event ticket only), read the
event `FOR KEY SHARE` and refuse an archived one with the door's own refusal (`RS403 closed`, `RF409 not_ended`,
`QN403 ended`, `HT403 sending_closed`): a door in flight either makes the step skip the event or waits and is refused.
`event_archived_final` (BEFORE UPDATE OF `status`) refuses leaving `archived` for every role (`QE409 archived`).
Archived is read-only for organizers (`event_archived`) and closed to joining and new tickets; the player still reads
the event list, Home, the recap, the passport, the public stamp, results, the points record, My rewards and tickets.

**Activation and limits (T-210, migration 0027, ADR-140 to ADR-142).** `event` gains `player_limit_mode` (none, soft,
hard), `player_limit` (1 to 1,000,000; NULL exactly with none), `activated_at` and `activated_by`; none is in the API
role's grants. `event_activation_request(event_id PK, organizer_id, state pending|rejected, requested_by, requested_at,
note, decided_by, decided_at)` and `event_limit_alert(event_id, organizer_id, level 80|100, players, reached_at; PK
(event_id, level))` are read by the event's team within their limit and by admins, and written only by definers:
`request_event_activation` and `withdraw_event_activation` (the owner), `activate_event`, `reject_event_activation` and
`set_event_player_limit` (an active platform admin, confirmed by `app_admin_id()`), each audited. **Seats** are
accepted players, enrollments active or banned (T-218, ADR-168: pending and declined take none); the
statement triggers `enrollment_seat_limit_insert` and `enrollment_seat_limit_update` (T-221, migration 0146, ADR-630;
they replace the row trigger `enrollment_player_limit`) count each event's seats once per statement that seats players
(transition tables), refuse the whole statement past a hard limit (`QL409`, serialized per event by a transaction lock,
READ COMMITTED only) and record the 80% and 100% marks once, with the count at the crossing. `event_seat_count(event)` gives the count to the team and admins.
**Join requests (T-218, migration 0036).** The join definers, `decide_join_request`, `accept_all_join_requests` and
`enroll_operator` take the event's seat lock through `free_seats(event)` before the enrollment row and decide on the
free seats counted under it (`full` is an answer, never a raised error). `join_requests(event, after, page)` lists the
pending rows, then the declined ones, each oldest first, for the team in scope (cursor over `(declined, joined_at, id)`);
`pending_join_requests(event)` counts the pending ones; index `(event_id, joined_at, id) WHERE status = 'pending'`.

**Targeting (T-220, migration 0037, ADR-170 to ADR-173).** `event_join_field.options` (jsonb, custom fields only,
2 to 20 `{id, ar, en}` with ids `^[a-z0-9]{1,12}$`, checked by `join_options_valid`) makes a choice field: its answer
is an option id (`check_join_answers`). A trigger refuses options on a field that already has answers, and removing an
option (or clearing them) that an answer or a rule names (`QT409` answers or rules). `event_guest.tag` (1 to 30
characters, optional, matched case-insensitively). `category` and `reward` gain `audience_kind` (`answer` or `tag`),
`audience_field_id` and `audience_values` (1 to 20; tags kept lower case), written only by `set_audience(event, kind,
item, rule kind, field, values, request)` (owner or editor in scope, event row `FOR NO KEY UPDATE` like the field save,
audited with ids and counts); the field key is NO ACTION, so a targeted field cannot be deleted while a draft event's
delete still cascades. `in_audience(enrollment, kind, field, values)` (internal: no rule, a rehearsal enrollment, the
matching answer, or a tag on a guest entry matching the player's phone or email) filters `member_event_quests`,
`shop_rewards` and `set_goal`, and refuses in `record_completion` (`QN403 not_for_you`, every completion path) and
`reserve_reward` (`RN404`); `public_event_quests` leaves targeted categories out. `audience_counts(event)` gives the
team the reach of each rule as counts. `join_write` keeps a returning player's earlier answers.

**Goal (T-213, migration 0033, ADR-161).** `enrollment.goal_reward_id` is the reward a member pinned as their goal
(FK with the event to `reward`, `ON DELETE SET NULL (goal_reward_id)`); written only by `set_goal(event, reward)`
(the caller's active enrollment, a reward active in that event's shop; RN404 otherwise), in no API write grant. A
view preference: it touches no points, stock or reservation; a rehearsal account's pin goes with its enrollment.

**Rehearsal (T-211, migration 0032, ADR-157 to ADR-160).** `event_rehearsal(event_id PK, organizer_id, code
XXXX-XXXX unique (capitals and digits without I, O, 0, 1), code_set_at, first_play_at, erased_at, erase_counts jsonb,
live_wiped_at)`: one row once the team opens the rehearsal card; read by the event's team within their limit and by
admins, written only by definers (`open_rehearsal`, `rotate_rehearsal_code`, `erase_rehearsal`, the wipe); deleted with
the event. A rehearsal account is an enrollment with `joined_via = 'rehearsal'` (made only by `join_rehearsal`, at
most 25 an event, no seat, no welcome; a guard keeps it one and keeps a real one real). `ledger_entry.rehearsal` and
`bulk_award.rehearsal` mark rehearsal rows. `wipe_rehearsal(event, reason, request)` deletes the rehearsal accounts with
their completions, ledger entries (with notes and keys), reservations, flags and join answers (rehearsal `bulk_award` rows stay, with no notes, so a retried key replays
instead of running live; their quest key is `ON DELETE SET NULL (quest_id)`), recomputes
each reward's `units_out` from the holds that remain, marks the ranking for repair and audits
`event.rehearsal_erased` with the counts. It runs at go-live (`ensure_rehearsal_wiped`, called first by every writer and
by the tick) or on the team's erase before go-live.

### Duplicating an event (T-601, migration 0092, ADR-380)

No new table. `event_copy_setup(source, target, request)` (SECURITY DEFINER; its helpers are closed to
PUBLIC and to the API role) copies the setup of one event into the empty draft the API just made, inside one organizer
(`award_event_of` for both; ED422 one event onto itself, ED409 a target that is not an empty draft). Copied: the event's own settings
(shop, desk and its hours, limits, caps, rules, `config` with switches and words), `event_topic_off`, `quest_item` (active),
`event_join_field`, `category`, `quest`, `quest_first_bonus`, `passport_step`, the focus quest, `reward` (active), `rank_prize`
(active), `event_streak`, `event_session`, `event_map`, `map_pin`, `sponsor`, `sponsor_tag`, `big_screen` (only from an event that holds the add-on, ADR-802). Every copied row has a new id
(`copy_id(old, target)`, an md5 of both; since 0215 with the version and variant digits of a version 3 id, because the API refuses any
other shape: seven of eight rows copied before it keep an id no route accepts) and references the copies; absolute times move by the distance between the two starts. A typed
entry code is replaced by a new random one, a digital reward starts at stock 0, a launched flash quest and a sent poll start unsent. The Home content in
`config.layout.content` (migration 0105) points at the copies: a quest action of a banner slide or quick link and the featured quest or reward take the copy's id; where no
copy exists (a removed reward, a stale or foreign id) the action becomes `none` and the featured card `null`; damaged content is left as it is.
`config.texts` (T-614, ADR-399: the event's renamed bar labels, `{ar, en}` maps of approved keys) is copied with the rest of `config` and holds no id. `config.layout.looks` (T-611, ADR-396) and the info page's `config.layout.info` and content (`about`, `faq`, `contacts`, `page`; T-613, ADR-398) are copied with the rest of `config`; they hold no id. Every other table with an `event_id` is left alone (people and play, secrets and devices, live operation, activation, results); the
database test lists each one as copied or not copied, so a new table must be decided. Audited `event.duplicate`.
**Pictures (migration 0215).** After the copy's own transaction the API copies the bytes of the logo, the banner and the prize pictures:
`event_copy_pictures(source, target)` reserves one `media_object` of the new event for each place that lacks its picture (id
`copy_id(old image, target)`, no uploader, so nobody's upload limit is used; asking again reserves nothing new) and answers the two keys;
`event_copy_pictures_done(source, target, written)` marks the written ones stored and names them, except where somebody uploaded one
meanwhile. Both take `award_event_of` for both events and a target that is still a draft (ED409 `target_not_draft`); a suspended source and
a prize held after a report give nothing. A picture nobody finished is never named, and the sweep takes it after 30 minutes. A map, a
sponsor, a Home icon and a quest's own pictures come without theirs. Lock order: the event row, the rewards, then `media_object`.

### enrollment (a player in an event)
`id`, `event_id`, `player_id`, `joined_at`, `joined_via` (code, qr, link, public_list, operator, invite, rehearsal), answers in
`join_answer` (below), `score bigint` and `balance bigint` (**caches of the
ledger**), `status` pending/active/left/removed/banned/declined (`declined`: the team declined the request, ADR-167),
`waitlisted boolean` (a pending row from a full event's waiting list, FR-1821; cleared by a trigger on any move out of
pending; written by the join definers only). **Unique (event_id, player_id).** `name_notice` (`staff`, `everyone`, NULL; T-615, migration 0109) is who the join card told the player would see their full name, written by `join_name_notice` in the join's own transaction and replaced when a player who left joins again; a full name reaches other players only for `everyone`. Score is points
earned and ranks; balance is earned minus spent (ADR-043).
**Ranking (T-106, migration 0015):** `score_version bigint`, the id of the ledger entry that last changed the score
(set by the ledger trigger; ties go to the lower version, FR-606); index `(event_id, score DESC, score_version)` for
active rows with points (it replaces the earlier ranking index). Who is ranked is one rule in two forms
(`ranking_eligible` for a row, `ranked_enrollments(event)` for an event, tested to agree): points above zero, an
active enrollment and player, and not on the organizer's team by email. `ranking_repair (event_id, marked_at)` holds
the events whose Redis copy may be wrong (no grants; written by definers and by triggers on enrollment and player
status, contact email and team membership; claimed by the repair job). The Redis copy holds enrollment ids, points
and versions only, never a name or contact (ADR-118).
**Today's ranking (T-216, migration 0035, ADR-166):** no table and no ledger change. Today's points are the sum of an
enrollment's `score_delta` over ledger entries created inside the current event day (`event_day_start(event, day)` to
the next day's start, FR-1714); the version is the last such entry's id. `ranked_day(event, day)` (internal) applies
`ranked_enrollments` and today's points above 0. Definers: `ranking_today` (the day now, `multi_day`, `live`, the
reader's own points today; the system or an active player), `ranking_day_entries` (system), `ranking_day_entry_of`
(the caller's own completion, multi-day events only), `ranking_day_top`, `ranking_day_position` (as `ranking_position`
for the whole event: the reader's place, how many are ranked and, since 0264, `next_score`, the points of the player
directly before; null for the first and without a place; the copy says the same). The Redis copy of a
day sits under the key `{event}/{YYYY-MM-DD}`, so a new day starts empty; old days expire with the 30-day lifetime.
**Joining (T-111, migration 0018):** `card_version` (the join card the player accepted, FR-121; NULL before 0018) and
`joined_via` (code, qr, link, public_list). Nobody inserts an enrollment directly but the platform admin: players
join through `join_event(code, via, card)`, which checks the event's state, its join methods and access type (a
private event makes a `pending` member) and decides under a row lock; organizers will invite through their own
definers (T-204, T-218). Anonymous reads go through `public_events`, `public_event` and `public_event_quests`, which
return named columns only (never a quest's `type_config`), and since 0211 `public_event_card(code)` (the event page's
parts as one jsonb, ADR-854; since 0245 also the coin the organizer chose and the kinds of the public quest list) and
`public_event_picture(code, what, target, listed_only)` (the key of a picture that card names). `public_events` answers
the banner's mark and whether there is a logo for the rows of its page (0245; `picture_mark`, closed: the first 12 hex digits of the key's SHA-256), and
`own_event_banners()` for the caller's own events whose code shows it. `own_open_shops()` (0258) names the caller's own events
whose shop is on and has not closed, by the rule of `event_shop`: an active member's alone, and none on hold. They share closed helpers: `public_event_of` (the event a code opens to anyone), `public_quests_of` (the quests
anyone may see: the list and the card's totals), `public_card_rewards` (the first six), `event_brand_key` (a stored `logo`
or `banner` the branding names) and `event_community_shut` (what community goals hold shut, read once for the event). An
event's members read its quests through
`member_event_quests(event)` (migration 0021): an active enrollment of an active player only, visible quests by named
columns, each with how many times the calling player completed it and, since migration 0022, the points they earned
from it (`earned`, the sum of their ledger entries for the quest, so a later points change does not move it). In a category
that starts again each day or week, both count from the start of that day or week (`earned` and the bonus's own sum since
0260: an entry belongs to the day of its completion, whenever it was written, and a bonus to its `bonus_period`). `live_poll`
(0252) marks a vote its organizer opens live, `skipped` (0260) a step the team skipped; both are the same for every member.
The activity history reads `member_activity(event, before_id, page)` (migration 0023): the calling active member's own
ledger entries in the event, newest first, a page of at most 100, each with its quest's title and, since 0252, the reward
a reservation, its return, its hand-over or a purchase is about (`reward_id`, null for every other entry). The API puts
the answers that wait for review before the first page (`own_held_answers`, migration 0212).
**Standing (T-208, migration 0019):** an enrollment's status changes from the organizer seat only through
`set_enrollment_ban(event, enrollment, banned, request)` (the owner; `active|pending|left → banned`, `banned →
active`, audited with statuses only); the player's own way out is `active|pending → left`; the admin keeps direct
changes. Organizers read players only through `event_players(event, after, page, prefix, standing, one)`, which returns
`enrollment_id, username, avatar, status, score, joined_at` and, since 0256, `frame` (`player_own` no longer has an organizer branch); since 0246
`standing` keeps one status, or with `flagged` the players with an open case, `one` answers a single player, both under
the list's own rule, and a search begins with the player whose whole username it is; since 0250 who joined last comes
first.

### event_exclusion (migration 0019)
`event_exclusion (id, organizer_id, event_id, kind phone|email_domain, value, created_by, created_at)`, unique
`(event_id, kind, value)`, at most 500 an event; phones `+9665XXXXXXXX`, domains lower case with dotted labels
(an `xn--` last label allowed), checked by the table; `(event_id, organizer_id)` references the event, deleted with
it; `created_by` set NULL when the staff account goes (the audit entry keeps who). Forced RLS: the event's team reads;
written only by `add_exclusion` and `remove_exclusion` (the owner). Both forms of the ranking rule leave listed
players unranked (a phone equal, or an email whose domain equals an entry); list changes and a player's phone or
email change mark the event's repair.

### category, quest
`category(id, event_id, title i18n, order_mode any|in_order, completion_bonus, position, collapsed)`.
`quest(id, event_id, category_id, type, title/description i18n, points, verification, caps,
opens_at/closes_at, flash, community_goal, status, qr_version, type_config jsonb, version)`.
**Built so far (T-103, migration 0010):** `category(name_ar, name_en, position)` and `quest(type, title, description,
points, repeat_cap, opens_at, closes_at, visible, position, type_config)`; each later field arrives with its task
(order mode, bonus and unlocks T-304; verification and QR version T-104; flash T-307; community goal T-306; pause as
its own field T-603). Show or hide is `visible`, not a status.
**Category rules (T-304, migration 0044, ADR-201, ADR-202):** `category.order_mode (any|in_order)`, `opens_at`,
`unlock_after → category (id, event_id)` (NO ACTION; no self and no circle, a trigger walks the chain under the event's
lock, at most 30 steps; CU422), `completion_bonus` 0 to 100 000 (0 = none); column grants for the API. The gates live in
`quest_open_check(quest, enrollment, skip_category)` (skipped only for a manual award) through `category_lock`:
`category_not_started`, `category_locked` (the unlock category is in the member's audience and not cleared: something
visible and not closed is undone) and `order_locked` (an earlier visible, not closed quest is not done; a pending
submission is not done). A quest is done with a completion or a quiz finished with no right answers; `category_done`
(strict, for the bonus) needs a visible quest and every visible quest done.
`category_bonus (organizer_id, event_id, enrollment_id, category_id, completion_id → quest_completion | null,
entry_id → ledger_entry, created_at)`, PK (enrollment_id, category_id): one per player and category, written by
`pay_category_bonus` (ON CONFLICT DO NOTHING, under the enrollment lock of the paying definer), never deleted by a
removal; deleted by the rehearsal wipe and on account erasure. No grant.
**First-N bonus (T-313, migration 0062, ADR-260 to ADR-263):** `quest_first_bonus (quest_id PK → quest (id, event_id)
CASCADE, organizer_id, event_id, points 1..100000, slots 1..1000, updated_at)` and `quest_bonus_slot (quest_id →
quest_first_bonus CASCADE, place, organizer_id, event_id, completion_id → quest_completion RESTRICT UNIQUE, entry_id →
ledger_entry RESTRICT UNIQUE, enrollment_id → enrollment (id, event_id) RESTRICT, rehearsal, claimed_at)`, PK (quest_id,
place), UNIQUE (quest_id, enrollment_id), the four claim columns all set or all NULL; a partial index on the free slots.
The ledger kind `first_bonus` (completion and quest set, actor system, never boosted, no XP, balance 0 while the shop is
closed; one per completion and per player and quest). The place shown is the claim's rank by (claimed_at, place). A
removal never frees a slot; erasure keeps it; the rehearsal wipe frees rehearsal slots first; a draft event's delete
takes the bonus. No grant.
**Refresh and hidden categories (T-304c, migration 0046, ADR-204):** `category.refresh (none|daily|weekly)`,
`hidden`, `reveal_version` (column grants). `category_period_start(category, event)` is `-infinity` for none, today's
event-day start for daily, the start of the 7-day block counted from the event's first day for weekly
(`category_resets_at` the next one, null when the event is over by then). "Today" is `event_clock(event)`: now, and once
the event is over its last moment, so a stage stays as it stood then (0262, ADR-901); a draft goes by now whatever dates
it has. `period_count` counts a member's completions of a quest from that start: the
repeat cap, `quest_done` (so the gates and the bonus) and the player's `done` read it; the occurrence stays lifetime
(`quest_completion.occurrence >= 1`, no upper bound). `category_bonus` gains `period_start` (PK now (enrollment_id,
category_id, period_start); a bonus ledger entry names its `bonus_period`, unique per player, category and period): paid once per period, never while a row of this or
a later period exists (a switch back to none never repays). A refreshing category holds only `scan_qr`, `enter_code`,
`challenge` (triggers on both tables, QT422 `refresh`). `category_reveal (organizer_id, event_id, enrollment_id,
category_id, created_at)`, PK (enrollment_id, category_id): written by `reveal_category` (the secret code, format 0x05)
and by a staff manual award of one of its quests (fresh payment only); `sees_category` (audience and, if hidden,
revealed) gates every player reader and `quest_open_check`; an unfound hidden unlock category never locks. Deleted
with its category, by the rehearsal wipe (counted as `reveals`) and on account erasure. No grant.
Passport quests (T-304b, migration 0045, ADR-203): `type = 'passport'`, `type_config = {needed: 1..30}`,
`repeat_cap = 1`. `passport_step (id, organizer_id, event_id, quest_id, name_ar, name_en, position, qr_version,
created_at)`: 1 to 30 per passport, written by the team under row-level security (column grants as quests; the
organizer comes from the event), each with its own signed code (format 0x04). A deferred check keeps at least `needed`
steps; once stamped, `needed` never falls and a stamped step stays (`quest_lock_passport`, the stamp's RESTRICT key).
`passport_stamp (organizer_id, event_id, enrollment_id, quest_id, step_id, idempotency_key, device_id, completion_id,
created_at)`, PK (enrollment_id, step_id): written only by `stamp_step`; `completion_id` is set on the stamp that paid
the passport (`pay_completion` with the key `pass:{quest id}`, method `passport`). Deleted by the rehearsal wipe and on
account erasure. No grant.
`type_config` is validated per quest type by the shared schema. Editing a live quest asks
"future only or also past" (ADR-063) and writes the audit log.

### quest pause, skip and delete; quest_points_change (T-603b, T-604)
**Built (migrations 0097, 0098; ADR-386, ADR-387):** `quest.paused_at/paused_by`, `quest.skipped_at/skipped_by` and
`quest.deleted_at/deleted_by` (staff named without a foreign key; no grant to the API's role: only their doors write them).
A paused quest refuses every new start (QN403 `paused`); a skipped step leaves the category rules; a deleted quest is
hidden and frozen (QX409), is no operator's station any more (0260) and stays named by its completions, ledger and history. `quest_points_change (id, organizer_id,
event_id, quest_id, staff_user_id, from_points, to_points, completions, players, raised, lowered, clamped,
idempotency_key, request_id, created_at)`: one row per call of "also past" (part 1 keyed by the request's key, later
parts `key#2`, `key#3`; players and clamped counted on part 1 only), unique (event_id, staff_user_id, idempotency_key), append-only, forced RLS and no grants. `ledger_entry` gains the kind `adjust` and `points_change_id`
(its header, checked at commit): one compensating entry per kept completion and change, with `completion_id`,
`quest_id`, actor `staff`, score and balance deltas of independent signs, one of them possibly 0, never both; unique
(points_change_id, completion_id). A removal of a quest entry folds its completion's adjusts into both deltas.

### change_set, change_set_item (T-604b)
**Built (migration 0099; ADR-388, ADR-389):** `change_set (id, organizer_id, event_id, created_by, status open|applied|closed,
created_at, finished_at)` and `change_set_item (id, change_set_id, organizer_id, event_id, position 0 to 99, op add|edit|delete,
target quest|category|reward, target_id, body jsonb, before jsonb, status pending|applied|failed|stale, error jsonb,
decided_at)`. `created_by` names the staff member without a foreign key. `body` is the route body of the operation (at most
16 KiB); `before` is the target's audit view when the set was made. Forced row-level security: an owner or editor of the
organizer inside the editor's event limit reads and writes them (a player's or an operator's context has no staff user and
sees nothing); the API's role has column grants only (no DELETE), PUBLIC none. Triggers: an event holds 20 open sets
(`CS429`); a set's owner, event and author never change and it moves from open to applied or closed once (`CS409`); an item
is written into an open set only, its content never changes, and it is decided once while its set is open (`CS409`). Both
tables follow their event's delete (cascade). The four trigger functions (`change_set_limit`, `change_set_frozen`,
`change_set_item_into_open`, `change_set_item_frozen`) are not callable (no grant). An item body
is checked at 16 KiB as `pg_column_size`; the API answers a body that passes its text-length check but is larger as
jsonb with `422 invalid_change_set {field: body}`. `change_set.applying_until` (migration 0166, ADR-800) is an apply's claim on
the set for 5 minutes: while it runs, another apply or a close answers busy; it clears when that apply ends, which leaves a later apply's claim held, or when the set finishes.
An item's `applied` decision commits in the write's own transaction, and only while the item is pending. `change_set_release` (migration 0171, the API role's door) lets go of an apply's exact claim for the organizer in context, even when its caller just lost the event and the row policies hide the set.

### quest_completion
**Built (T-105, migration 0012):** `id bigint, organizer_id, event_id, enrollment_id, quest_id, occurrence (1 … the
quest's cap), method (qr|code|my_qr|manual|submission|vote|quiz; later tasks add nfc…), idempotency_key, device_id, created_at`.
**Unique (enrollment_id, quest_id, occurrence)** (one row per time a player completed a quest) and **unique
(enrollment_id, idempotency_key)** (a retry finds the first completion). Composite foreign keys keep the event, the
enrollment and the quest of one tenant; all RESTRICT. `device_id` (an app install id, personal data) lives here, not on
the ledger, so account deletion can clear it. Pending submissions live on `submission`, outside this table, until approved (T-301).

### ledger_entry (event layer; append-only)
**Built (T-105, migration 0012):** `id bigint, organizer_id, event_id, enrollment_id, kind (quest; then welcome, redeem, redeem_return, handover; award and removal since T-207), score_delta, balance_delta,
completion_id, quest_id, actor (player, system, operator since T-205, staff since T-207), operator_id, staff_user_id,
reverses, created_at`. Two deltas so a spend moves only the balance and a removal after spending can move the score
and the balance by different amounts (FR-1601), while score and balance stay the exact sums of this table. A trigger
moves the enrollment's caches on every insert. Append-only for every role, the owner included (ALWAYS triggers on
UPDATE, DELETE, TRUNCATE; NFR-019). Only definers write it; corrections are new entries. The one exception (ADR-157,
migration 0032): a row with `rehearsal = true` (set at insert from its enrollment, never by a writer) may be deleted by
the rehearsal wipe of its own event. A partial unique
index pays a completion once. Plain `completion_id` and `reverses` indexes (0172, ADR-816) serve the foreign keys' own checks and
reads that name no kind, which a partial key cannot. The quest key is `(quest_id, event_id) → quest (id, event_id)` RESTRICT (0174,
validated by 0175), so a quest delete's check reads only its event's rows.

**Manual awards (T-207, migration 0030, ADR-152):** kinds `award` (points by hand: `score_delta = balance_delta > 0`,
no completion, quest or redemption, actor `operator` or `staff`) and `removal` (`reverses` names the credit entry it
takes back, unique: once per entry; `score_delta` and `balance_delta` ≤ 0, each clamped so neither total goes below 0,
FR-1601; actor `staff`; it copies the removed entry's `completion_id` and `quest_id`, so per-quest sums net out).
Actor `staff` with `staff_user_id` (an owner or editor on the dashboard; `(actor = 'staff') = (staff_user_id IS NOT
NULL)`; staff write only `quest`, `award` and `removal`). Credit kinds that can be removed: `quest` (any method),
`award`, `welcome`. A manual quest award is a completion with method `manual`. A removed quest stays used (it counts
toward the repeat cap).

**Completion bonus (T-304, migration 0044, ADR-202):** kind `bonus` (actor `system`, `category_id` set, no completion,
quest or redemption; `score_delta > 0`, `balance_delta` the same while the shop is open, else 0); one per enrollment and
category (a partial unique index). `category_id` is set only on `bonus` and its `removal`. A bonus is its own removable
credit and earns no XP; removing a quest leaves it.

- `ledger_note (entry_id PK → ledger_entry, organizer_id, event_id, reason 1–300 \| null, bulk_id → bulk_award \| null,
  created_at)`: the staff-typed reason beside each `award`, `removal` and manual quest entry (exactly one of `reason`
  and `bulk_id`; a bulk award's reason is stored once on `bulk_award`). Kept out of the ledger because it may name a
  person: insert-only for the API role, and only the database owner may update it (T-217 clears it). Never shown to
  the player.
- `manual_award_key (id, event_id, operator_id → player \| staff_user_id → staff_user, idempotency_key, entry_id,
  enrollment_id, amount, created_at)`, unique per (event, actor, key): the idempotency record of points awards and
  removals, looked up before any other check (a quest award uses the completion's key).
- `bulk_award (id, organizer_id, event_id, staff_user_id, amount 1–100 000, reason, target list\|quest, quest_id,
  count_awarded, count_skipped, idempotency_key, created_at)`, unique per (event, staff user, key) (FR-1712).
- `event.award_cap_each` (default 200, 1 to 100 000) and `event.award_cap_day` (default 500, at least the per-award
  cap, at most 1 000 000): the per-award and per-person-per-day caps for operators and editors, the day being the
  event's day; written only by `set_award_caps` (the owner; audited).
- All written only by definers (`operator_award`, `staff_award`, `remove_award`, `bulk_award`, `set_award_caps`), with
  forced row-level security, no direct grants and nothing for PUBLIC.

**`complete_quest` (definer):** the only writer of completions and quest entries. The player is the request's
`app.player_id`, never an argument; it locks the player's enrollment, answers a repeated key with the first completion,
then checks the enrollment is active, the event live at this moment, the quest visible and open, the proof fitting the
quest's type (QR version, typed code), and the cap, and writes the completion and the entry.
`complete_quest_answer` (definer, migration 0149, one column added in 0151 and one in 0272: whether the event shows its ranking; T-804c, ADR-680) is what the API calls: `complete_quest`, then every
part of the answer from its own function (`own_level`, `own_level_items`, `own_bonus`, `own_quest_item`,
`completion_boost`, `own_first_bonus`, `own_streak_bonus`) and both ranking entries (`ranking_entry_of`,
`ranking_day_entry_of`) in one row; a failed ranking read returns `ranking_failed` and the error's SQLSTATE in `ranking_sqlstate` and never undoes the
completion.
`player_request_gate(hash, is_write)` (definer, migration 0149, ADR-672) is the player guard's one call: the session's
player (`player_session_owner`) and, for a write, whether a new terms or privacy version holds them (`player_legal_held`).
Both revoked from PUBLIC, granted to the API role only.

### Questify XP (built: T-401, migration 0039, ADR-179 to ADR-182; append-only)
- `player_xp (player_id PK → player, xp ≥ 0, level ≥ 1, updated_at)`: the running total and its level, a cache of
  `xp_entry`; made for every player by a trigger on `player`. The XP rows point here, not at `player`, so they never
  wait on `erase_player`'s player lock. A deleted account keeps its rows on the tombstone (no personal data).
- `xp_entry (id, player_id → player_xp, delta ≠ 0, source quest|removal, ledger_entry_id → ledger_entry RESTRICT,
  quest_id, reverses → xp_entry, created_at)`: written only by the `ledger_xp` trigger on `ledger_entry` (`xp_credit`
  for a non-rehearsal `quest` entry, `xp_reverse` for a `removal` of the credited entry). Unique (player_id, quest_id)
  and (ledger_entry_id) for credits, (reverses) for reversals: one credit per quest ever, one reversal per credit. A
  plain index on `ledger_entry_id` (0172, ADR-816) serves the foreign key's check when a rehearsal is wiped.
- `level_reached (player_id, level ≥ 2, xp_entry_id, reached_at; PK player_id, level)`: the first time each level was
  reached; a drop never removes it and climbing back writes nothing (T-402 grants an item per row, FR-721).
- `xp_level (level 1–100, xp_from)` (seeded 30 levels, `50·(n−1)·(n+2)`) and `level_title (level_from, name_ar,
  name_en)` (six titles): data for T-709 to edit. The amount per quest is `platform_setting` key `xp` `{questXp}`
  (1–99999, CHECKed on write; server-only, never in the public config; read with a fallback of 100).
- No grant on any of them; `own_level(completion)` is the detailed owner XP read (the caller's xp, level, range, title
  and the level a completion reached first). `own_level_only()` (migration 0182) answers that read's level alone, null for a
  caller who is no active player; the ranking read's own row takes it (ADR-766).
- Migration 0124 (T-709d, ADR-440): the console edits `xp_level` and `level_item` as one document through
  `admin_xp_table_save` only (row locks: level 1 first, then each level, the changed rewards and the new items, one row per
  statement within one 1 s lock budget, CA503 when it runs out; no table lock, no player row). Index
  `level_reached_level_idx (level)` serves its "anyone reached it" probes. `levels_reach(who, made, total)` is the only
  inserter into `level_reached`: it takes FOR KEY SHARE on each level it writes, in level order, so a reach and a save
  never interleave. `player_xp.level` is a cache: `xp_apply` sets it at the player's next XP, `questify_sync`'s
  `xp_catch_up` (right after its `player_xp` lock) writes the levels a lowering made due (each item once) and
  corrects it; `own_level`, `own_equipment` and `console_player_record` derive the level from XP, while
  `public_player_profile` and `xp_board_row` show the stored level until the player's next sync (Q-399).

### Questify cosmetics (T-402, migration 0063)
- `item(id text PK, kind character|frame|title, name_ar, name_en, visual_key, created_at)`: global catalog; stable
  identity/kind, bounded bilingual names and allowlisted shipped visuals. Six starters remain `player.avatar`.
- `level_item(level PK/FK xp_level, item_id UNIQUE FK item, UNIQUE level/item_id)`: one distinct guaranteed item for
  each level above 1; seeded levels 2–30, level 4 chest character, other even levels frames, odd levels titles.
  Migration 0213 (ADR-845): levels 9, 15 and 21 give the characters `character-sand-cat`, `character-oryx` and
  `character-horse` instead of a title, unless an admin had changed that level's reward. Whoever had such a title keeps it
  (source `questify`) and got the character too. A character's `visual_key` is `chest`, `sand-cat`, `oryx` or `horse`; an
  organizer's souvenir (`souvenir-…`) only `chest`. Migration 0230: the frame of level 16 is named Emerald frame / إطار الزمرد,
  unless an admin has given it another name.
- `player_item(player_id → player_xp, item_id → item, source level, source_level, earned_at, seen_at;
  PK player/item, UNIQUE player/source_level)`: immutable grant provenance with composite FKs to reached level
  and reward mapping. Only seen_at changes; deletion only inside erasure, truncate refused. Earned_at copies reached_at.
- `player_equipment(player_id PK → player_xp, character_id?, frame_id?, title_id?, updated_at)`: each non-null slot
  has an owned-item composite FK and kind validation in the setter. Starter changes clear earned character; NULL
  frame/title clears it. API direct avatar UPDATE is revoked; username/equipment changes share one transaction.
- **What a player looks like (migration 0256).** `worn_avatar(player, starter)` gives the visual key of the character they wear,
  or the starter when none is worn; `worn_frame(player)` the key of their frame, or null. Two internal functions without a
  grant, called by every read that shows a player to somebody else: the big screen's ranking and winners, the kiosk, the
  results, the organizer's lists (players, control room, tickets, answers, open cases, join requests, operators, missed
  items), the operators' reads (scan, search, desk, inbox, a session's door), a meeting, the season ranking and the console.
  What the web reads has the frame as its last column; the operators' reads in the app and a meeting have the picture alone.
  Two scalars, so that a list with a page asks for the rows of its page only. `test/db/worn-look.int.test.ts` lists the few
  functions that read `player.avatar` itself, each with its reason; a new one fails there until its author decides.
- All four tables force RLS with no direct API rights. Own reads, equip and seen marks use active caller-bound
  definers; public reads return a separate DTO, not the owner's profile. Ranking readers expose selected cosmetics only.
- `grant_level_item` runs after each reached insert in the XP transaction; replay/backfill is idempotent, reversals
  retain items. Migration drains player EXCLUSIVE, XP then reached SHARE ROW EXCLUSIVE before DDL/erasure replacement/
  backfill; historical deleted tombstones are excluded. Erasure deletes equipment then grants under the XP lock,
  preserving retained XP/reached. Tests cross old/new upgrade order, XP in flight, equip/seen and erasure both ways.
- Future curve editing (T-709) must maintain complete distinct reward mappings atomically; grant FKs freeze used
  mapping pairs. T-402b extends typed provenance for event souvenirs; T-404c for achievement items, no speculative columns.
- Account/locker/public-profile data remains in memory on the app, never persisted. Passport, achievements and owner
  event history are T-403 (server, below) and T-403c (screens, built; the app reads them through `GET /v1/me/event-history` and `GET /v1/me/achievements`). Source event history is never public.

### Organizer souvenir ownership (T-402b, migration 0064)

- `souvenir_rule` binds organizer/event, one opaque item and typed audience/category/range; draft→active→stopped,
 100-rule cap. `souvenir_target` freezes nonempty same-event finisher quest IDs. Active names/art/identity cannot change.
- `souvenir_receipt` proves rule/event/item and enrollment/event/player; unique rule/player and player/item. No redundant
  direct event FK after enrollment (confirmation locks event→enrollment). Immutable, erasure-only deletion/no truncate.
  player_item gains an exact level/souvenir source union and composite receipt FK, retaining every existing level FK.
  Both source-map writers serialize on the shared item identity.
- `souvenir_work` stores real event/member generation, lease/token and retry metadata. Claim/ack are separate transactions
  from grants; a re-enqueue keeps the earlier ready_at; a worker releases claims its time budget left unevaluated.
  `souvenir_scan` holds one finite pass (ADR-272): created by a non-rank activation or a /process request, it enqueues
  500 real members per batch behind a cursor, waits until the event is live, and deletes itself at the end. Every later
  change reaches the queue through a trigger on the fact the evaluator reads: enrollment join/status/waitlist,
  quest_completion, finished quiz_attempt, terminal game_round (lifecycle expiry included), result_place, staff_assignment
  can_play true or removal, and player reinstated to active. A new qualification source must add its trigger here.
  The evaluator pre-checks without locks and takes no player/enrollment/XP lock for a member owed nothing.
  Private `souvenir_command` records
  actor/event/operation-body fingerprint/result for durable request replay. All6 tables force RLS, no direct API/PUBLIC
  rights; only narrow organizer/system doors. System excludes player/staff/organizer/admin/device contexts.
- Grant order: active player FOR SHARE→enrollment FOR NO KEY UPDATE→rules FOR SHARE→XP FOR UPDATE→receipt/item. SHARE
  serializes normal admin ban UPDATEs. No event/wipe lock after enrollment. Erasure extends0063 cleanup: equipment/items
  before receipts, member work last (after the staff_assignment delete that can enqueue), preserving ticket/other
  erasure steps. No rehearsal lifetime grants or work. Public cosmetic names refuse control and bidi characters in SQL.
  souvenir_rule's event/category references and souvenir_target's quest reference do not cascade: deleting a draft event
  a rule names answers 409 souvenir_data; a category a rule names or a quest frozen as a target answers 409
  souvenir_in_use. The enqueue triggers are named `enqueue_souvenir_on_*` so they fire before `mark_ranking_on_*`.
- Only own locker joins source event names. T-708 must integrate earned provenance into future authorized exports and
  decide transient-work disclosure/retention; no export assembly is built here. T-507c (0143) attaches the sponsor to the owner's locker and recap
  only, through `sponsor_tag` (not the export: the sponsor is the organizer's label, not the player's data).

### reward, reward_code, redemption
Built in migrations 0024 (T-201, T-202; ADR-133), 0025 (T-219, T-203; ADR-134 to ADR-136) and 0029 (T-206; ADR-150,
ADR-151):
- `reward(id, organizer_id, event_id, kind item|experience|digital, name i18n, description i18n, price, stock_total, units_out,
  per_player_limit, opens_at, closes_at, section, tag_new, tag_limited, position, status active|removed, image (0210:
  the prize's picture, below))`. Stock left is
  `stock_total − units_out`; `units_out` moves only inside the definer functions, and a CHECK keeps it between 0 and
  the total. A digital reward's `stock_total` is its uploaded codes: created at 0, raised only by `add_reward_codes`
  (a guard refuses the API role any other change).
- `redemption(id, organizer_id, event_id, enrollment_id, reward_id, price (what was paid), status
  reserved|cancelled|expired|delivered|handed_over, idempotency_key, reserved_until (null only when delivered),
  ended_at, ended_by player|timeout|delivery|handover|operator, operator_id (who handed over or cancelled at the desk),
  collect_until (the player's Collect), offer_by and offer_until (the desk's offer))`; a digital redemption is
  `delivered` at once (ADR-136); a handed-over one keeps its unit out. Collect and offer exist only on a reserved row.
  Never deleted; no role writes it but the definers. The lifecycle tick lists what is past `reserved_until` and not being
  handed over at that moment (`due_reservations`) and returns each by itself (`expire_reservation`; both for the system
  only, 0208, ADR-849).
- `event` gains `pickup_minutes` (default 120), `shop_days_after` (default 3), `shop_rules` i18n and
  `spend_lowers_rank` (default false; the owner's, locked from live on, FR-1847); the prize desk (0029):
  `desk_location` i18n, `desk_lat`/`desk_lng` (both or neither), `desk_hours tstzmultirange` (null: open the whole
  time; 1 to 14 bounded windows) and `handover_confirm collect_first|desk_offer`. `desk_state()` is the one rule for
  open, closed and finished. An item reward needs the desk's place (a guard on both tables).
- The ledger gains `redeem` (balance −price) and `redeem_return` (balance +price), both with `redemption_id`, one of
  each per reservation at most; the `system` actor writes only `redeem_return` (the timeout). `score_delta` is 0, or
  equal to `balance_delta` when the event's option was on and the event live at the spend (ADR-135); a return mirrors
  its own payment's score. A spend that moves the score marks the ranking for a rebuild. `handover` (0029): both
  deltas 0, the handing operator named, one per redemption; an operator's cancel writes `redeem_return` as the
  operator. Score ≥ balance holds for
  every enrollment (quests add both equally); a future balance-only credit would break it, so it must say so.
- `reward_code(id bigint, organizer_id, event_id, reward_id, code_cipher bytea, code_hash bytea, redemption_id unique
  null, created_at)` (**secret**, organizer-uploaded; T-203): the API's AES-256-GCM cipher bound to the reward and an
  HMAC for finding repeats, unique per event. Organizers read only `id, reward_id, redemption_id, created_at`; players
  and outsiders nothing; `add_reward_codes` writes and `reserve_reward` gives the oldest unused code.
  `code_cipher` format (T-810f, ADR-726): `0x51 0x02 keyId ‖ iv(12) ‖ tag(16) ‖ ciphertext`, the AAD being the 3 header
  bytes then the reward id; rows from before T-810f are `iv ‖ tag ‖ ciphertext` (AAD the reward id) under key 1.
  `code_hash` is the HMAC under the sealing key's `mark` key. `add_reward_codes(target, ciphers, hashes, prior_hashes
  DEFAULT '{}')` (0157, ADR-727): `prior_hashes` empty or one 32-byte mark per code under the previous key during a
  rotation; an item whose prior mark is in the event is a duplicate. The owner-only `reward-codes.cjs reseal` rewrites
  `code_cipher` and `code_hash` together under compare-and-set (ADR-728).
  The desk's hold (0031, T-209): `desk_hold(enrollment, event)` answers `paused` (the owner's pause), then `held` (a
  banned player, or an open flag while `event.flag_hold` is on), and `finish_handover` and the desk's offer refuse
  either (`RH409`) **before** the status check, so the desk never learns of a ban. `desk_items` (the lookup, the find and,
  since 0246, `desk_waiting(event, after, page)`: every prize that waits at the desk, oldest first) shows only `active` and
  `hold`, never the status; its `picture` is the key of the reward's photo. `enrollment.redeem_paused_at` (0031) also refuses new
  reservations and Collect (`RP403`, after the replay check).
- **After the event (migration 0074, T-410, ADR-336, ADR-337).** The shop's
  window is `ends_at + shop_days_after` days, and `shop_state()` stays the one definition of open and closed (0 to 30
  days; 0 closes the shop at the end). `event_shop_window_guard` (BEFORE UPDATE OF `shop_days_after`, the API's role
  only, as `event_times_guard`): after the end the days only grow (`SW409 shorter`); once closed, or archived, they
  never change, lengthening included (`SW409 closed`). It judges on `clock_timestamp()`, so an edit whose transaction
  began before the close cannot reopen it; the API's rule (`rewards/shop-window.ts`) reads the same state in SQL and
  maps the guard's DETAIL. With the end frozen by `event_times_guard` and no door writing `status`, the close is
  permanent. **The close is a rule, not a write:** no ledger entry, flag or job; `enrollment.balance` still equals the
  sum of `balance_delta` and is spendable nowhere (only `reserve_reward` spends it and refuses `RS403 closed`); new
  points move the score only (FR-1710). Holds made before the close keep their own `reserved_until` and are handed
  over at the desk; a timeout or cancel returns the points into the closed balance. Unassigned digital codes stay in
  their reward (event-data retention, Q-075). Nothing at the close touches score, `final_rank`, the stamp,
  `player_item`, XP or achievements (FR-751). The event stays Ended until T-411's archive step (above). `reserve_reward` is restated
  in 0074: 0054's rehearsal flag was NULL once the event had ended, so in the days after the end a digital reward was
  delivered with no code and no unit counted, and items skipped the desk's hours; the flag is now never NULL.
- `event_recap(event, switched_off)` (0074, 0263, 0266, T-410, ADR-339): the caller's recap, one row while their membership counts as played for
  the passport (not pending, declined, banned or removed; not a rehearsal account; `left` included; `joined_via` NULL
  before 0018), none otherwise: the event's name, local start date and city, the rank by `own_events`' rule, how many
  lanterns burn, the event's souvenirs in earned order, and from the reveal on `together`, what everybody finished
  (`event_result.quests_done`). Definer, pinned, granted to the API role only; no table.
- `lit_quests(member, event, switched_off)` (0263, ADR-881): how many quests of a member's list were paid at least once,
  by the rule of `member_event_quests` (visible, `flash_shown`, `sees_category`, `quest_done`, no kind that is switched
  off), also for a member who has left. The API counts the same from the list for Home (`home/home.ts`, `lit`). No grant.

### Marketing consent, interests and city (T-407, migration 0070)

- `interest(id ^[a-z][a-z0-9-]{1,29}$, name_ar, name_en, position unique)`: 12 seeded; read through `interest_list()`
  (`GET /v1/interests`); no direct API rights; the console edits it with T-703/T-709.
- `player_preference(player_id PK → player, city_id → city NULL, interests text[] ≤ 8, updated_at)`: written by
  `set_preferences`, read by `own_preferences` and, as ids only, by `marketing_audience`. No public, organizer or console read.
- `event.interests text[] NOT NULL DEFAULT '{}'` (≤ 3): in the API role's INSERT/UPDATE column grants; trigger
  `event_interests_guard` (BEFORE INSERT OR UPDATE OF interests) keeps catalog ids, distinct, in catalog order (`EI422`).
- `marketing_consent(id, player_id → player, channel push|sms|email, granted, method signup|settings|opt_out_link,
  text_version (required when granted), created_at)`: append-only for every role (the erasure flag lets `erase_rows`
  delete); `marketing_state(player_id, channel, opted_in, changed_at)` is written only by the AFTER INSERT trigger
  `marketing_state_apply`; partial index on `(channel, player_id) WHERE opted_in`. Both: RLS forced, no policy, no grant.
- Doors (granted to `questify_app`): `own_marketing`, `set_marketing` (MK422, MK403), `marketing_opt_out` (for the signed
  link), `marketing_audience` (the only door a promotion chooses recipients through), `marketing_consent_history` (admin,
  audited), `own_preferences`, `set_preferences` (PF422), `interest_list`, `own_for_you`. Internal: `marketing_player`
  (row held FOR NO KEY UPDATE), `marketing_adult` (the 19-year gap, ADR-317), `interests_clean`.
- `erase_rows` (restated from 0064) deletes the preference, state and consent rows with the account (Q-289).
- Migration 0073 (T-409): `marketing_consent.language` and `marketing_state.language` (`ar`/`en`, NULL read as Arabic)
  record the language a consent was given in; `set_marketing(channels, how, version, lang DEFAULT NULL)`. The consent rule
  is one plain SQL function, `promo_pool(ch, city, any_of) → (player_id, phone, language)` (active, `marketing_adult`,
  opted in on the channel now, a phone for SMS; no definer, no SET, no grant); `marketing_audience` is restated over it and
  refuses any caller but the system context (MK403). `marketing_adult` lost its SET clause so it inlines.

### Questify invitations (T-409, migration 0073)

- `invitation_campaign(id, organizer_id, event_id → event (with organizer) CASCADE, request_id UNIQUE, fingerprint,
  requested_by → staff_user, requested_at, city_id → city, interests text[] ≤ 3, history none|recent|own, size 50–100,000,
  send_after, state requested|approved|sending|sent|cancelled|refused, channels ⊆ {push, sms} (T-501f, 0079), cap
  50–100,000, send_at, name_ar, name_en (copied at approval; every SMS and push is rendered from them), admin_note 1–500, decided_by, decided_at,
  started_at, finished_at, final_at, end_reason owner|admin|too_small|event_changed|event_over, planned, sent, unknown,
  failed, skipped, cancelled, opened, joined ≥ 0, published_sent, published_opened, published_joined, published_at)`:
  shape checks per state; one open campaign per event (partial unique index); counters only grow. Organizers read only the
  `published_*` copies, rounded in SQL (`invitation_bucket`).
- `invitation_recipient(id bigint identity, link uuid UNIQUE (the bearer token in the message's fragment), campaign_id,
  player_id, channel, state queued|sending|sent|unknown|failed|skipped|cancelled, lease_token, lease_until, error_code
  (a provider code only), skip_reason opted_out|member|event_over|event_changed, created_at, sent_at, opened_at,
  joined_at)`: **personal data** (who was invited); no contact or text stored (the claim reads them fresh through
  `promo_pool`); deleted 90 days after its campaign finished (whatever its state) and at once by erasure. No foreign keys
  (ADR-334): a trigger deletes a deleted campaign's rows. Indexes: queued rows by campaign, channel and id (0173), leases by expiry, rows by
  player and `sent_at` (the 7-day limit). T-501f (0079): each row's `channel` is fixed at the fill, `push` when the
  campaign has push and the player is opted in on push with a pushable device, else `sms`; never two rows or two
  channels for one player. A push row is handed to the push store by `invitation_push_hand` (one `invitation`
  notice, marker `invitation:{row}`, then `sent`; `failed` with `no_kind` when the notice could not be written), and
  its `opened_at` is set when the player opens the notice's center row.
- `invitation_channel_hold(channel PK, hold_until, code)`: one 15-minute hold per channel after an account refusal.
- All three: RLS forced, no policy, no grant. Doors (granted to `questify_app`): `invitation_request`,
  `invitation_cancel`, `invitation_list` (team), `invitation_admin_queue`, `invitation_admin_get`, `invitation_approve`,
  `invitation_refuse`, `invitation_admin_cancel` (admin), `invitation_start_due`, `invitation_claim`, `invitation_ack`,
  `invitation_settle`, `invitation_push_hand` (T-501f) (system context only), `invitation_open` (anonymous, by link). Codes `IV403`, `IV404`, `IV409`
  (reason in DETAIL), `IV422` (field in DETAIL). Lock order: `docs/rules.md`.

### Push notifications and the notification center (T-501, migration 0076)

- `notice_kind(kind PK [a-z_], class personal|event|promo, topic announcements|rank|community|reminders NULL (not
  mutable), membership active|decided|none, before_start, priority 0|1|2 by class, ttl 1 minute–7 days)`: one row per
  kind, seeded by the slice that wires it (0076 seeds none; 0077, T-501d, seeds the ten personal kinds:
  `join_accepted`, `join_declined`, `help_answered`, `help_answered_questify`, `help_solved`, `rank_prize`,
  `submission_approved`, `submission_rejected`, `reward_ready`, `reward_ending`; 0078, T-501e, the six event kinds:
  `flash_quest`, `boost_start`, `poll_sent`, `community_step`, `category_open`, `event_soon`; 0079, T-501f,
  `streak_reminder` (personal, topic reminders), `shop_closing` (event, reminders) and `invitation` (promo)); every
  row must have a template in
  `packages/shared/src/push/templates.ts` and a route in `packages/shared/src/push/routes.ts` (a database test checks).
- **Producers (T-501d, migration 0077):** row triggers with a `WHEN` on `enrollment` (a join decision), `ticket`
  (closed) and `submission` (a reviewer's decision), a statement trigger with transition tables on `event_result` (the
  reveal), and the system door `push_due()` (reservations ready at the desk or ending), each calling only
  `notice_create`; the once-only markers are the notices' `dedupe` keys (`join:{enrollment}:{status}:{time}`,
  `ticket:{id}`, `rank_prize:{event}:{rank}`, `submission:{id}:{status}`, `reward_ready:{redemption}`,
  `reward_ending:{redemption}`). No new column.
- **Event producers (T-501e, migration 0078):** row triggers with a `WHEN` on `quest` (`flash_launched_at` set by
  Launch, `poll_sent_at` set by Send) and `boost` (a boost saved to start at once), a statement trigger with a transition
  table on `community_reach` (one notice per goal per statement, for the highest step reached), and four more scans in
  `push_due()` (a scheduled flash quest's opening, a boost's start, a category's opening after a live event's start, a
  scheduled event's start within the hour); markers `flash:{quest}:{opens_at µs}`, `boost:{id}`,
  `poll:{quest}:{sent µs}`, `community_step:{step}`, `category_open:{category}:{opens_at µs}`,
  `event_soon:{event}:{starts_at µs}`. Indexes for the scans: `quest (opens_at) WHERE flash AND visible AND
  flash_launched_at IS NULL`, `boost (starts_at)`, `category (opens_at) WHERE opens_at IS NOT NULL`, and `notice
  (event_id, kind) WHERE audience = 'event'` (a moved start or opening is pushed again only when moved 15 minutes or
  more, at most twice: `push_repush_ok`). No opening push for a category that unlocks after another. The event
  fan-out takes 1,000 enrollments a call (ADR-354 (9)). No new column.
  `notice_status_ok` now leaves rehearsal accounts out of a live or ended event's notices.
  `sees_category`, `flash_shown`, `member_sees_quest` and `notice_audience_ok` are PL/pgSQL from 0078 with the same
  rules, so the per-member checks keep their plans (ADR-354 (5)). Since 0218 `member_sees_quest` also says no to a share, meet or
  game quest while its type is switched off, by the event, its organizer or Questify: no notice to an event's members, no sponsor
  and no report names it. A member's own notice, such as an approved photo, still arrives.
- **Reminders and promotion (T-501f, migration 0079):** two more scans in `push_due()`: the daily streak reminder
  (`push_due_streak`, 18:00 to midnight Riyadh, players with streak days yesterday and the day before and none today,
  a pushable device and `reminders` not muted; marker `streak:{player}:{Questify day}`) and the shop's closing
  (`push_due_shop`, an ended event whose shop is open and on and closes within 24 hours; marker
  `shop_closing:{event}`, the closing date frozen in `params.date`); the invitation hand-off writes the `invitation`
  notices. Index `questify_streak_day (day, player_id)` for the streak scan. `notice_audience_ok` is now asked for
  every notice at the claim (`push_skip_reason` restated): a streak played since, an invitation's player who joined,
  a shop window extended or a balance gone are skipped. No new column.
- **The hidden-category hint (T-501g, migration 0080, ADR-357):** the kind `category_hint` (event class, topic
  `announcements`, active members, 2 hours) and the team's door `send_category_hint` (calls only `notice_create`; marker
  `hint:{category}:{sha256 of the Idempotency-Key}`, refs the category's id, params the event's name). The reveal is the
  fan-out's: `push_fan_out_batch` (restated, 500 enrollments a call for this kind) writes a `category_reveal` row for each
  member it writes a center row for, in the same statement; `notice_visible` waives `sees_category` for this kind and
  `push_hint_ok` (inside `notice_audience_ok`) decides the recipients: joined at or before the press (`enrollment.joined_at
  <= notice.created_at`), the category still hidden, the member in its audience, not told by an earlier hint of the category
  since they joined. `category_hint_preview` is the count behind the confirmation (the event's exclusion list as an inline
  anti-join, not `excluded_from_event` per row), and `send_category_hint` refuses a press when it is 0 (`PT409`
  `hint_nobody`). A hint whose category was shown before the claim is skipped with the code `category_shown` (0159,
  `push_skip_reason` restated), not `not_member`. No new table or column; `category_reveal` keeps no grant.
- `notice(id bigint identity, kind → notice_kind, organizer_id, event_id → event (with organizer) CASCADE, player_id
  (the one recipient of a personal or promotional notice), audience player|event, refs jsonb (ids only), params jsonb
  (frozen public names `{ar, en}` cut to 40 and dates), dedupe UNIQUE (the once-only marker), fan_cursor (an enrollment
  id), fanned_at, fan_failures (consecutive failed fan-out tries), retry_after (the back-off: 1, 4, 16 minutes, then
  hourly), expires_at, created_at)`: one row per thing that happened, written only by `notice_create` (one
  insert; a mismatch inserts nothing). Indexes: unfanned by audience and id; by player.
- `notification(id bigint identity, notice_id → notice CASCADE, player_id (no foreign key: the fan-out never locks
  players), event_id, created_at, read_at, UNIQUE (notice_id, player_id))`: **the center**, one row per recipient, the
  record of every message whether pushed or not. Indexes: (player_id, id DESC); unread by player.
- `push_device(id, player_id → player, family UNIQUE (the sign-in's refresh family), platform ios|android, token
  (iOS hex lower-case 64–200; Android 20–2048 of `[A-Za-z0-9_:-]`), environment sandbox|production (iOS only),
  language ar|en, app_version, token_set_at, token_version (bumped with each new token or environment), seen_at,
  invalid_at, invalid_code, UNIQUE (platform, token))`: one per
  sign-in on a phone; pushable only while its family holds a live refresh token, it is not marked invalid and it was
  seen in the last 60 days.
- `push_topic_mute(player_id → player, topic, muted_at, PK (player_id, topic))`.
- `push_topic_on(player_id → player, topic, chosen_at, PK (player_id, topic))` (T-510, 0091): a topic the player turned on themselves, the
  mirror of the mute; it keeps an event's default from overruling the choice. A topic is in at most one of the two tables
  (`set_push_topics` moves it). Erased with the account.
- `event_topic_off(event_id, organizer_id → event CASCADE, topic, set_at, PK (event_id, topic))` (T-510, 0091): a topic that starts
  OFF for the event's players; no row means on. Setup, kept by the rehearsal wipe. A push is held back when the player muted the
  topic, or never chose it and the notice's event starts it off (`push_muted(player, topic, event)`, read where a push is planned
  and again at the claim). Written only by `set_event_push_defaults` (owner or editor, audited `push.defaults`).
- `push_send(id bigint identity, notification_id → notification CASCADE, device_id → push_device CASCADE, notice_id,
  target apns:production|apns:sandbox|fcm, priority, expires_at, state queued|sending|sent|unknown|failed|expired|skipped,
  attempts 0–8 (requests written), lease_token, lease_until, token_version (the device's at lease time; an invalid
  answer marks the device only while it still matches), code (a provider code or a skip reason only), created_at,
  sent_at, finished_at)`: the outbox. Indexes: (target, priority, notice_id, id) and (expires_at) where queued, leases by
  expiry, by device.
- `player (deleted_at) WHERE status = 'deleted'`: settle's bounded scan of recent erasures.
- All six: RLS forced, no policy, no grant. Doors (granted to `questify_app`): `push_device_register`,
  `push_device_remove`, `own_notifications`, `own_unread_notifications`, `mark_notifications_read`, `own_push_topics`,
  `set_push_topics` (the calling player), `push_fan_out`, `push_claim`, `push_ack`, `push_settle` (system context only).
  `own_notifications` also says what each row's event is called now (0259).
  Codes `PN401`, `PN403` (`system_only`), `PN422` (field in DETAIL). Retention: center rows 180 days, outbox rows 7 days
  after their end, a notice once it is 180 days old with no center row, devices 7 days after an invalid mark, 60 days
  unseen or once their sign-in ended; erasure deletes the player's personal notices, center rows, sends, devices and
  mutes, and settle removes what a racing fan-out wrote for a player erased in the last 24 hours. Lock order:
  `docs/rules.md`.

### Achievements, Event Passport, event city, final ranks (T-403, migration 0065)

- `city(id ^sa-[a-z0-9-]{2,30}$, name_ar, name_en (1–60, no control/bidi), position unique)`: 20 seeded Saudi cities,
  no `active` flag until the console edits the list (T-703/T-709). Read through `city_list()` (`GET /v1/cities`).
- `event.city_id NULL → city`: in the API role's INSERT/UPDATE column grants (owner/editor under the event policy);
  CHECK `event_virtual_no_city` (`kind <> 'virtual' OR city_id IS NULL`); its own trigger `event_city_guard` (BEFORE
  UPDATE OF city_id, WHEN changed, every role) refuses any change once the event is live, ended or archived (`CY409`).
  Older events stay NULL and count no city.
- `final_rank(event_id → event_result, enrollment_id, rank ≥ 1)`: PK (event_id, enrollment_id), UNIQUE (event_id, rank),
  composite FK to `enrollment (id, event_id)`, index (enrollment_id). Every ranked member's place, written once by
  `confirm_results` with `result_place` in one statement reading `all_places(ev)` once (`current_places` is now its first
  `result_depth` rows). Append-only for every role (`history_append_only`, ENABLE ALWAYS); kept on erasure tombstones.
  `backfill_final_ranks()` (internal, idempotent per event) filled events confirmed before 0065: `result_place` first,
  then the other ranked members after them, under `LOCK TABLE event_result IN SHARE ROW EXCLUSIVE MODE`.
  `ranking_kept(event, size)` (0265; the API role, an active player of the event) is the ranking from then on: the first
  `size` places, the reader's own and the one directly before, each with its points as they stood at `confirmed_at` (the
  winners' from `result_place`, the others' without what the ledger wrote later) and how many places there are; no row
  before the results. Neither the Redis copy nor `ranking_top` is asked while it answers.
- `achievement(id, metric unique events|quests|cities|top10|goals, bronze < silver < gold (1–100000), name_ar/en,
  visual_key ^ach-(first-steps|collector|swift|summit|social|power-up)$, position)`: seeded five (ADR-279: events 1/5/15,
  quests 10/50/200, cities 2/4/8, top10 1/3/10, goals 1/5/15); data T-709 edits, a change never removes an earned row.
  `achievement_tiers()` (0213) answers the three counts of every achievement to an active signed-in player, null to anyone else.
- `achievement_earned(player_id → player_xp, achievement_id → achievement RESTRICT, tier bronze|silver|gold, earned_at)`:
  PK (player, achievement, tier); append-only for every role; kept on the tombstone (no personal data). Written only by
  `questify_sync()`; a jump writes every tier passed, each paying its XP in the same step (T-404c).
- `achievement_revocation(id, player_id, achievement_id, tier, change revoke|restore, action_id → player_admin_action ON
  DELETE SET NULL, created_at)` (migration 0122, T-709c, ADR-439): FK (player, achievement, tier) → `achievement_earned`; a
  tier is revoked while its latest row is `revoke` (`tier_revoked()`). Append-only for every role (the guard lets only
  erasure's SET NULL of `action_id` through); kept on the tombstone. No grant: written by `admin_revoke_tiers` /
  `admin_restore_tiers`; `earned_tier`, `own_achievements` (no next tier for an achievement with a revoked tier), and
  `achievement_items_due` and `achievement_items_give` skip a revoked tier. Thresholds are edited by `admin_achievement_save` (0122: name and
  thresholds, row FOR NO KEY UPDATE, a lowering refused with CA428 unless confirmed).
- Played (ADR-274): a standing quest XP credit (`xp_entry` source `quest`, never reversed) through `ledger_entry →
  enrollment` on a membership passing `played_enrollment(status, joined_via)` (not banned, not removed, not rehearsal),
  the one rule all five metrics use (`standing_credits(player)`, `player_metrics(player)`; lifetime; T-403b added the
  campaign window on `ledger_entry.created_at`, below). `top10`: revealed `final_rank` ≤ 10 on a membership with a standing credit (welcome
  points alone rank a member who never played; that place never counts); `goals`: distinct reached
  `community_goal` with the membership in `community_contributor`.
- `questify_sync()`: unlocked pre-check (`achievements_due`), then player FOR KEY SHARE → `player_xp` FOR UPDATE →
  fresh reads → `INSERT … ON CONFLICT DO NOTHING RETURNING`. Erasure (player FOR UPDATE → enrollments → player_xp) and
  completions (enrollment → player_xp, no player lock after it) form no cycle with it.
- Reads (definers, caller-bound through `profile_player()`): `own_achievements()`, `own_events(played, before_at,
  before_event, page)` (passport and history, (start, id) cursor; since 0214 `logo`: the event has one to show),
  `own_stamp_logo_key(event)` (0214: the key of that logo, for exactly the seats the list shows), `public_player_profile`
  (adds `achievements` tiers and `passport` from `public_passport`, at most 50 stamps where `public_stamp(event)`: public,
  not workplace, ended or archived now; since 0253 each with `logoId`, the logo's own id while the event's public card
  opens, else null), and `public_stamp_logo_key(image)` (0253, for anybody: the key of that logo by its id, null for every
  other id). Internal helpers hold no grant: `played_enrollment`, `standing_credits`,
  `player_metrics`, `achievements_due`, `earned_tier`, `public_stamp`, `public_stamp_logo` (the one rule of `logoId` and
  its door), `public_achievements`, `public_passport`, `all_places`, `stamp_logo_key`.

### Questify quests and campaigns (T-403b, migration 0066)

- `questify_campaign(id, name_ar/en (1–80, no control/bidi), starts_at < ends_at (instants; the console enters Saudi
  time), status draft|published|retired, created_by → staff_user SET NULL, created_at, updated_at)`: a seasonal window.
  Published only while `starts_at >= now()` (MINOR-6). Once published: the start moves only before it starts and never
  into the past, then is fixed; the end moves only later while running; an ended window is fixed; retired is final
  (ADR-280). Offered while `starts_at <= now() < ends_at`.
- `questify_quest(id, campaign_id NULL → questify_campaign (NULL = always-on; set at creation, never moves), metric
  events|cities|quests|interests_set (T-407c, 0071: CHECK `questify_quest_interests_shape` keeps `interests_set`
  always-on with target 1), target 1–1000, title_ar/en (1–80, no control/bidi), xp 1–10000, position 1–1000, status
  draft|active|retired, created_by, created_at, updated_at)`, index (campaign_id). At most 20 not retired per campaign
  and 50 always-on, a count inside `questify_quest_save` (cut 3; the campaign row lock makes the campaign cap exact, the
  always-on one is admin-only). Metric and target are fixed once the quest can pay (active always-on, or its campaign
  published; MINOR-7); active is one-way until retired; a changed `xp` pays later awards only. A draft is retired,
  never deleted (no delete door). Seeded active: attend 3 events and play in 2 cities, 300 XP each (ADR-279).
- `questify_award(id bigint identity, player_id → player_xp, quest_id → questify_quest RESTRICT, earned_at)`: UNIQUE
  (player_id, quest_id); append-only for every role (`history_append_only`, ENABLE ALWAYS); kept on the tombstone.
- `xp_entry` (altered): `source` gains `questify`; `ledger_entry_id` and `quest_id` drop NOT NULL; `questify_award_id
  bigint UNIQUE → questify_award`. CHECK `xp_entry_shape`: `quest` and `removal` exactly as 0039 (both ledger ids set,
  no award); `questify` has `delta > 0`, no ledger entry, no event quest, no `reverses`, the award set. `xp_reverse`
  follows `ledger_entry_id` only, so a removal never takes a Questify award back. T-408's monthly sum includes it.
- Window (MINOR-6): `standing_credits(player, since, until)` and `player_metrics(player, since, until)` bound the
  credits to `ledger_entry.created_at` in `[since, until)` (NULL: unbounded; the one-argument versions call them with
  NULL). A bounded call answers events, quests and cities only (top10 and goals are lifetime).
- `player_metrics(player, since, until)` gains `interests_set` (0071, lifetime only): 1 when the player's
  `player_preference` row holds at least one interest, else 0; the city is never read. Seeded quest "Set your
  interests" (100 XP, position 3; ADR-320). Clearing interests never takes the award back.
- Evaluator: `questify_due(player)` lists active always-on quests met on lifetime metrics and active quests of a
  published campaign met inside its window, from its start until `ends_at + 3 days`, not yet awarded. `questify_sync()`
  pays each after the tiers under the same locks: one award (`ON CONFLICT DO NOTHING`), one `xp_entry` (xp read under
  the lock) and `xp_apply`, so the total, the level, `level_reached` and the level items follow. Its answer gains
  `quests` and `levelUp` (`questify_level_up`: the highest level those entries reached, its title and items).
- Doors: `own_questify_quests()` (player, caller-bound); `questify_admin_list`, `questify_finishes` (0254: how many players
  hold an award for each quest, the review demo's left out), `questify_campaign_save | publish |
  retire`, `questify_quest_save | retire` (console, each re-reads `app_admin_id()` through `questify_admin()`, audits
  `questify.campaign_*` / `questify.quest_*` with ids and changed field names). Internal, no grant: `questify_due`,
  `questify_level_up`, `questify_admin`, `questify_home` (locks a quest's campaign before the quest, refuses a closed
  one), `questify_window_check`, `questify_audit`, `questify_campaign_json`, `questify_quest_json`.
- Migration lock order: `xp_entry` ACCESS EXCLUSIVE then `player_xp` SHARE ROW EXCLUSIVE up front, the order a scan
  takes them, under `lock_timeout = 10s`.

### Levels only: achievement XP and items (migrations 0163 and 0164, T-404c, ADR-760 to ADR-768)

The gem tables, `player_xp.gems`, `questify_quest.gems`, the `gems` setting and every gem door (0067, 0119, 0122) are gone.
Balances vanished with no conversion (ADR-763). `audit_log` keeps its `catalog.gem_shop.*` entries as history.

- `xp_entry` gains `achievement_id`, `tier` and the source `achievement` (`delta > 0`, both set, every other key NULL;
  a partial UNIQUE index on (player_id, achievement_id, tier), so a scan writes no extra index entry; FK to `achievement_earned`). `questify_sync` pays it in the step that writes the
  tier; tiers earned before 0164 pay nothing. `achievement_xp()` reads `bronzeXp`, `silverXp` and `goldXp` of the `xp`
  setting (0 to 1000, 0163's CHECK), falling back to 50, 150, 300; a tier at 0 writes no entry.
- `achievement_item(achievement_id pk → achievement, tier bronze|silver|gold, item_id UNIQUE → item, UNIQUE (achievement_id,
  item_id))`: at most one item per achievement, an item having one source (`souvenir_catalog_guard` covers `level_item`,
  `souvenir_rule` and this table, each write locking the item FOR UPDATE first). Row-level security forced, closed to PUBLIC and
  the API role; written only by `admin_achievement_save`. Seeded: each gold tier unlocks a former shop frame.
- `player_item.source` is `level`, `souvenir`, `questify` or `achievement`. `questify` has no key: items bought before 0164,
  rewritten from `shop`; no door writes it. `achievement` sets `source_achievement_id` and `source_tier`, with FKs to the same
  player's `achievement_earned` row and to `achievement_item (achievement_id, item_id)`. `owned_item_guard` freezes them.
  `player_item_item_idx (item_id)` serves the console's "anyone owns this" checks.
- `questify_sync` gives the items due after the tiers, the quests and the streak (`achievement_items_give`: earned, not revoked,
  not owned; the map rows FOR KEY SHARE, so a door moving the map is waited for and then seen; retroactive; never taken back).
  The unlocked pre-check gains `achievement_items_due`.
- `ranking_top`, `ranking_day_top` and `ranking_rows` answer `level`: derived from the player's XP as `xp_level_of` does, in one
  subquery per answered row (not a call of that function, not a join before the sort), kept for a row the reader blocked. The completion path does not change.
- Doors: `own_level_rewards()` (player, caller-bound, PI401); `admin_achievement_save` takes `item` (CA409 `item_unknown`,
  `item_has_source`, `item_given`); `admin_item_row` and `admin_item_save` lock art once any player owns the item. Internal,
  no grant: `achievement_xp`, `achievement_items_due`, `achievement_items_give`, `admin_achievement_item`,
  `achievement_item_checked`, `achievement_item_write`, `achievement_refuse`.
- Lock order of 0164 (plan review 86): `xp_entry`, `player`, `player_xp`, `level_reached`, `achievement_earned`, `achievement`,
  `questify_quest`, `questify_award`, the three gem tables, `item`, `player_item`, `level_item`, `souvenir_rule`. A dropped foreign
  key takes ACCESS EXCLUSIVE on the table it references, so `level_reached`, `achievement_earned` and `item` are taken at that
  mode from the start. `platform_setting` is only ever in 0163, alone (ADR-762).

### Streaks (migration 0068, T-405, ADR-294 to ADR-303)
- `event_streak(event_id PK, organizer_id, (event_id, organizer_id) → event CASCADE, enabled bool default false,
  bonus_points 1..100000 NULL, closed_weekdays smallint[] ⊆ 1..7 (≤ 6), closed_days date[] (≤ 366), updated_at)`: the
  organizer's settings, one row or none (none: off, nothing closed). Written only by `set_event_streak`.
- `event_streak_day(enrollment_id, day, organizer_id, event_id, days ≥ 1, completion_id NOT NULL UNIQUE →
  quest_completion RESTRICT, entry_id UNIQUE NULL → ledger_entry RESTRICT, created_at; PK (enrollment_id, day);
  (enrollment_id, event_id) → enrollment, (event_id, organizer_id) → event)`: one row per open event day a player
  completed a quest; `days` the streak length that day, `entry_id` the bonus paid with it. Append-only for every role.
  Written for every multi-day event, on or off; never for a rehearsal entry.
- The ledger kind `streak` (CHECK `ledger_entry_streak_shape`: completion and quest of the paying entry, `score_delta > 0`,
  balance 0 or the score, no category, community step, redemption or boost, actor system; UNIQUE (completion_id) WHERE
  kind = 'streak'): never boosted, no XP, removable on its own (`remove_award`); counted by the ranking, today's ranking
  and community points goals; a quest's `earned` (member_event_quests) leaves it and its removal out.
- `questify_day(at)` = `((at AT TIME ZONE 'Asia/Riyadh') − 4 hours)::date`, one day for everyone (T-406 reuses it).
- `questify_streak_day(player_id, day, created_at; PK (player_id, day))`: one row per Questify day with activity. No
  foreign key by design (no player or player_xp lock in the scan path). Append-only.
- `questify_streak_milestone(days PK 2..1000, xp 1..1000)`: seeded 3→50, 7→100, 14→150, 30→250, 60→300, 100→400,
  200→500, 365→750. Append-only (a migration edits it until T-703/T-709).
- `questify_streak_reward(id identity, player_id → player_xp, days → questify_streak_milestone, xp, created_at; UNIQUE
  (player_id, days), UNIQUE (id, player_id))`: a milestone paid, once ever per player. Append-only.
- `xp_entry` gains source `streak` and `streak_reward_id bigint UNIQUE`, (streak_reward_id, player_id) →
  `questify_streak_reward (id, player_id)`; the shape CHECK's `streak` branch: `delta > 0`, only `streak_reward_id` set.
- Writer: the `ledger_streak` trigger (AFTER INSERT ON ledger_entry WHEN kind = 'quest', after `apply_ledger_entry`,
  before `ledger_xp`) calls `streak_record`: on a live multi-day event's open day, one probe ends it when today or a
  later day is counted; else the length from the previous open day's row (`prev_open_day` skips closed weekdays and
  dates), the bonus entry first (enabled, an amount, day ≥ 2), then the day row by a plain INSERT. While
  `daily_streak_on()` (`platform_setting` features.dailyStreak.enabled, on when absent), one Questify day row per player
  and day (`ON CONFLICT DO NOTHING`). Takes no row lock of its own.
- Reads and doors: `set_event_streak` (owner, `ST409`/`ST422`/`RF409`, audited `event.streak_set`),
  `event_streak_settings` (owners and editors), `own_event_streak`, `own_streak_bonus`, `own_daily_streak` (the caller
  only). `questify_sync` pays the milestones (`questify_streak_reward` + `xp_entry streak` + `xp_apply`) after the
  Questify quests; its pre-check gains `streak_due`. Internal: `streak_record`, `streak_day_closed`,
  `prev_open_day`, `daily_streak_on`, `daily_streak_length`, `daily_streak_of`, `streak_due`, `questify_day`.
- Migration lock order: enrollment EXCLUSIVE, event, quest_completion SHARE ROW EXCLUSIVE, xp_entry, ledger_entry ACCESS
  EXCLUSIVE, player_xp SHARE ROW EXCLUSIVE, under `lock_timeout = 10s`; never `platform_setting` or `player`.

### The Questify-wide ranking (migration 0072, T-408, ADR-322, ADR-323)

- `xp_board(board, player_id, xp ≥ 0, xp_version > 0)`, PK (board, player_id); `board` is `all` (lifetime, equal to
  `player_xp.xp`) or a Questify month `YYYY-MM` (`questify_month(at)`: the month of `questify_day(at)`, so a month starts
  at 04:00 Riyadh time on the 1st). A month holds the XP credited in it less the removals of those credits: an entry
  counts on `xp_month_of(entry)`, its own month, or for a removal the month of the credit it reverses, so a month row
  is never negative and a past month changes only when one of its own credits is removed. `xp_version` is the highest
  entry id applied to the row (`greatest`); the lower ranks first on a tie (FR-606). Index `(board, xp DESC,
  xp_version) WHERE xp > 0`. No foreign key (checking one would take KEY SHARE on `player_xp` rows that the daily finish
  and the sync hold FOR UPDATE); rows come only from `xp_apply` and the 0072 backfill. RLS forced, no grant; kept on
  the tombstone. This is the baseline's `ranking_season`: each month board is a season and its archive.
- `xp_apply` (restated) writes both boards after its `player_xp` UPDATE, under that row lock (an UPDATE, or an INSERT
  for a new row). `xp_backfill` (0039, a one-time backfill that bypassed `xp_apply`) is dropped. The backfill fills
  both boards under `xp_entry` ACCESS EXCLUSIVE and aborts unless they equal the ledger.
- `player_inactive_idx` on `player (id) WHERE status <> 'active'`: a reader's place counts the rows ahead from the board
  index alone, then takes off the inactive players among them.
- Doors: `questify_ranking(scope)` (player, caller-bound through `profile_player()`; `PI401`, `QW404` while
  `features.questifyRanking.enabled` is false, `22023` for another scope); `questify_seasons()` and
  `questify_season_top(month)` (admin, `questify_admin()`, `QY403`). Internal: `questify_month`, `xp_month_of`,
  `questify_ranking_on`, `questify_board_of`, `xp_board_row`, `xp_board_json`, `questify_season_board`,
  `xp_board_count`. Ranked: an active player with XP above 0 on that board.

### Daily games (migration 0069, T-406, ADR-306 to ADR-313)
- Periods: `daily_period(kind, day)` (internal) answers `(starts_on, ends_on)`: the day itself under `daily`, Sunday to
  Saturday under `weekly`, cut by the governing cadence row's first day and the next row's (a switch mid-week ends the
  running week the day before, or gives a short first week). The day is T-405's `questify_day` (04:00 to 04:00 Riyadh).
- `daily_cadence(kind challenge|word, from_day, cadence daily|weekly, set_by, created_at; PK (kind, from_day))`: seeded
  weekly for both kinds from 2026-01-04 (a Sunday); a change is written for tomorrow only; a trigger (created after the
  seed) refuses any INSERT, UPDATE or DELETE of a row whose `from_day` ≤ `questify_day(clock_timestamp())`, the owner
  included, and every TRUNCATE.
- `daily_question(id uuid, prompt_ar, prompt_en (trimmed 1–300, no control/bidi), options_ar[], options_en[] (2–4, same
  count, each 1–120), answer 1-based within the options, status ready|retired, created_by, created_at, updated_at)`:
  frozen by trigger once a challenge holding it has started.
- `daily_challenge(id identity, starts_on UNIQUE, sponsor_ar, sponsor_en (both or neither, 1–60), set_by, created_at,
  updated_at)` and `daily_challenge_question(challenge_id → daily_challenge CASCADE, position 1–3, question_id UNIQUE →
  daily_question RESTRICT; PK (challenge_id, position))`: exactly three questions at commit (a deferred constraint
  trigger); a question is used once ever; rows are replaced, never updated; frozen once `starts_on` has come.
- `daily_word(id identity, language ar|en, starts_on, word (normalized), display (as written, hamza kept), set_by,
  created_at; UNIQUE (language, starts_on), UNIQUE (language, word); CHECK word_norm(language, display) = word)`: never
  updated (a replacement deletes and inserts, so a new id), frozen once started. `word_guess_list(language, word; PK)`:
  the valid guesses, CHECK normalized.
- `daily_play(id identity, player_id → player, kind, starts_on, challenge_id → daily_challenge | word_id → daily_word
  (exactly the kind's), created_at; UNIQUE (player_id, kind, starts_on), UNIQUE (id, player_id))`: one play a period,
  one word game whatever the language; no key to `player_xp` by design. `daily_answer(play_id, position 1–3, choice
  1–4, correct; PK (play_id, position))`, `daily_guess(play_id, attempt 1–6, guess, marks 5 of 0/1/2; PK (play_id,
  attempt))`, `daily_finish(id identity, play_id UNIQUE, player_id → player_xp, kind, solved (word), correct 0–3
  (challenge), xp 0–1000; (play_id, player_id) → daily_play (id, player_id); UNIQUE (id, player_id))`. All four
  append-only for every role, kept on the erasure tombstone (no personal data).
- `xp_entry` gains source `daily` and `daily_finish_id bigint UNIQUE`, (daily_finish_id, player_id) → `daily_finish (id,
  player_id)`; every shape branch gains `daily_finish_id IS NULL`, and the `daily` branch has `delta > 0` with only
  `daily_finish_id` set. A 0-XP finish writes no entry. No ledger entry exists for the games.
- Every table forces row-level security with no API or PUBLIC right. Doors (granted): `own_daily`,
  `daily_answer_submit`, `daily_guess_submit`; console: `daily_question_save`, `daily_question_retire`,
  `daily_challenge_set`, `daily_challenge_clear`, `daily_word_set`, `daily_word_clear`, `word_list_change`,
  `daily_cadence_set`, `daily_console`, `daily_question_list`, `word_list_page`. Internal: `word_norm`, `daily_fold`,
  `daily_display`, `daily_letters`, `daily_marks`, `daily_period`, `daily_coverage`, `daily_feature_on`, `daily_xp`
  and the rest (`apps/api/test/security/outsider.int.test.ts` lists them all).
- Amounts: `platform_setting` key `xp` fields `dailyFinishXp` 0–400 (20), `dailyRightXp` 0–200 (10), `dailyWordXp`
  0–1000 (50), each falling back to its default when absent or out of range.
- Migration lock order: `xp_entry` ACCESS EXCLUSIVE, `player` SHARE ROW EXCLUSIVE, `player_xp` SHARE ROW EXCLUSIVE, under
  `lock_timeout = 10s`; nothing else (no foreign key to `staff_user`, so `set_by` and `created_by` are plain ids).

### rank_prize, event_result, result_place (migration 0034, T-214)
- `rank_prize(id, organizer_id, event_id, rank_from, rank_to (1–100), kind item|experience, name i18n, description
  i18n, status active|removed)`: organizers write under row-level security with column grants (`kind` fixed at
  creation; no DELETE). A guard (`rank_prize_guard`) refuses overlapping active ranges for every writer under the
  advisory lock `hashtextextended('rank_prize:' || event_id, 0)`; for the API role it also refuses any write once the
  results are confirmed (`RF409 results_final`), new prizes and range or status changes once the event is live
  (`prizes_locked`), edits of a removed prize, and an item without the desk's place (`DL409`).
- `event` gains `rank_prizes boolean` (default true; locked once live) and `rules_ar`/`rules_en` (plain text, 1–10 000).
- `event_result(event_id pk, organizer_id, confirmed_at, confirmed_by, revealed_at, revealed_by, claim_until,
  quests_done)` and
  `result_place(event_id, rank, enrollment_id, score, score_version, open_flags, rank_prize_id, redemption_id)`: no
  API grant at all; written by `confirm_results` (owner, ended events, against the ids the owner saw, under the event's
  FOR UPDATE lock) and `reveal_results` (since 0250 `claim_until` stays NULL where no place has a prize); read through
  `results_state`, `results_places` (team) and `event_results` (members, after the reveal). A row in `event_result` is
  the freeze: `remove_award` takes the event FOR KEY SHARE before the enrollment and refuses then (`results_final`).
  `results_places` names with each place when its points were reached (`reached_at`, 0267): the moment of the ledger entry
  in `score_version`, which also orders equal points.
- `default_claim_until(event)` (0034, 0268, internal): the last day offered for collecting a prize. The desk's last
  closing while it is an hour away at least, none after that; without desk hours the shop's closing, a day away at
  least; never more than 60 days.
- `event_result.quests_done` (0266, NOT NULL): how many quests everybody finished together, each player's first time of a
  quest counted once (`quest_completion.occurrence = 1`, as `control_done`); written with the row by the trigger
  `event_result_count`, whoever inserts it, and never changed: nothing is paid once an event is over.
- `redemption` gains `rank_prize_id` (exactly one of `reward_id` and `rank_prize_id`; price 0 for a rank prize, never
  `delivered`; unique per prize and enrollment). Its key is `rank prize <its own id>`: a space, which the API's
  Idempotency-Key format refuses, so no player request can name it; replays compare `reward_id` with IS DISTINCT FROM.
  `end_reservation` writes no `redeem_return` and moves no stock for a rank prize; `cancel_redemption` refuses it
  (`RZ409`). Every reader of a redemption's reward reads the rank prize too: `desk_items` (lookup, find; gains `rank`),
  `my_desk_items`, `my_redemptions` (gains `rank`), `flag_detail`, `member_activity`.
- Official rules: `rules_of(event)` (internal), `public_event_rules(code)` (the join card's visibility) and
  `event_rules(event)` (active members) return the data the API's fixed block is written from (ADR-165).

### quest_item, quest_item_miss (migration 0047, T-304d, ADR-205)
- `quest_item(id, organizer_id, event_id, name i18n, description i18n, stock_total 0–100 000, units_out, status
  active|removed)`: organizers write under row-level security with column grants (no grant on `units_out`, no DELETE).
  `quest_item_guard` refuses a new item without the desk's place (`DL409`, the API role only), a removed item coming
  back (`QI409 removed`) and removing one a quest or category still names (`QI409 item_in_use`); `event_desk_guard`
  keeps the desk's place while an active item exists. `quest.item_id` and `category.item_id` (FK `(item_id, event_id)`,
  NO ACTION so a draft's delete cascades) name it; `item_link_guard` (triggers `quest_item_link`, `category_item_link`,
  named to fire before `*_refresh_type`) refuses a removed or other event's item (`QI422 invalid_item`). A link and a
  removal of one event serialize on `pg_advisory_xact_lock(hashtextextended('quest_item:' || event_id, 0))`.
- `redemption` gains `quest_item_id` (exactly one of `reward_id`, `rank_prize_id`, `quest_item_id`; price 0 unless a
  shop reward; never `delivered` unless a shop reward) and its source: `source_completion_id` (a quest's item) or
  `source_category_id` + `source_period` (a category bonus's item, T-304c's period). Unique once per source
  (`redemption_item_completion_once`, `redemption_item_category_once`). Key `quest item <its own id>` (a space: no
  player request can name it). `ended_by` gains `removal`.
- `quest_item_miss(id, organizer_id, event_id, enrollment_id, quest_item_id, source…, reason out_of_stock|claim_closed,
  created_at)`: the same source shape and unique keys; no API grant; written by `give_item` only, read through
  `own_quest_item`, `own_bonus`, `own_category_bonus`, `own_round_bonus` (player) and `quest_items`, `quest_item_misses` (team).
- `quest_items(event)` lists the active items, each with how many were taken and still wait (`redeemed`, `unclaimed`,
  0270, counted from `redemption`); `quest_items_taken(event)` (0270) counts both over every item the event ever had, the
  removed ones too.
- `own_round_bonus(round)` (0252): the category bonus a game's last try brought when it fell short, for the round's own player
  only. Such a round closes its quest without a completion, so `own_bonus` cannot name it; the bonus and the round carry the
  same moment (`created_at = finished_at`, one transaction). No row for a round that passed or was not the last one.
- `give_item(enrollment, item, completion, category, period)` (internal): out of stock or removed → a miss; the desk's
  hours over (`default_claim_until`, else the desk's last window while still ahead) → a miss; else a price-0
  reservation and `units_out + 1` after the insert. `record_completion` and `pay_completion` lock the quest's and the
  category's items in id order (`lock_quest_items`) before the completion, on every completion, and give the quest's
  item when the lifetime occurrence is 1; `pay_category_bonus` writes the bonus row for points, an item or both, the
  ledger entry only for points, then the item. `end_reservation` locks the item before the redemption and returns its
  unit with no ledger entry; `cancel_redemption` refuses any price-0 item (`RZ409`); `remove_award` cancels the
  credit's pending item through `end_reservation` and counts only priced reservations for `AO409`. The rehearsal wipe
  deletes misses before the completions and recounts `units_out`; erasure deletes the account's misses.

### submission
**Built (T-301, migration 0040, ADR-184):** `id bigint, organizer_id, event_id, enrollment_id, quest_id, kind (text;
photo is T-301b), body (1–1000 characters, NFC, trimmed), points (fixed when sent), status
pending|approved|rejected|removed, auto, marked (word-list hit, FR-1628), reason, reason_system (closed by the system:
the player left, code `left_event`), reviewed_by_staff | reviewed_by_operator, review_key, reviewed_at, seen_at,
removed_at, completion_id → quest_completion, idempotency_key, erased_at, created_at`. One pending per (enrollment,
quest); unique (enrollment, idempotency_key); a reviewer's `review_key` unique per reviewer and event. A pending
submission is **not** in the ledger: approval writes the ordinary `quest_completion` (method `submission`, key
`sub:<id>`, reserved: no caller can use the prefix) and `quest` entry, so score, balance (only while the shop is open,
FR-1710), ranking and XP follow; rejection writes nothing. A member who stops being active has their pending ones
rejected by a trigger on `enrollment`; account deletion clears `body` and reviewer reasons (`erased_at`); the rehearsal
wipe deletes them. `reason_key` (0247: `unclear`, `wrong`, `repeat`, `rules`, or null) names the usual reason beside its text, so
every player reads it in their own language; only a reviewer's rejection has one (CHECK), and it goes wherever the text goes
(trigger `submission_reason_key_forget`). A reviewer's approval neither raises nor counts toward a burst flag (an auto-approved one does).
`remove_award` on a submission's quest entry marks it removed (one removal path). `own_held_answers(event)` (0212) names,
for the caller's own active seat, the quests an answer holds: in review (`waiting`, with what it pays, as
`own_pending_points`) or refused with no second try; the next quest (ADR-845) is never one of them. No grant:
`submit_quest`, `own_submissions`, `event_submissions`, `operator_submissions` (both queues say since 0247 whether the quest takes
another one after a rejection), `staff_review_submission`, `operator_review_submission`, `remove_submission`, `mark_submissions_seen` and `submitters_of` (the quest builder's
delete guard). Quest `type` gains `submission` with `type_config {accepts: ["text"], autoApprove, resubmit}` (CHECKed:
text only).
`own_submissions` ends with `photo_key` (0255): the player's own photo, null once it is gone and while a `media` hold is on it.
**PII:** free text may name people; no AI moderation (ADR-071); visible only to the player and the event's team
(FR-205).
**Photos (T-301b, migration 0193, ADR-828):** `kind` is `text` or `photo`; `photo → media_object` (unique, NO ACTION)
and `photo_gone_at` (the photo was deleted). A photo submission may carry a caption in `body` (at most 300 characters);
CHECKs: text has a body, a text submission has no photo, a pending photo submission holds its photo unless the account
or the photo is gone. A rejection, removal or erasure lets go of the photo, and a deleted row deletes it (triggers).
`type_config.accepts` is `["text"]`, `["photo"]` or `["text", "photo"]` (`quest_submission_kinds`), fixed once the quest
has a submission (SA409). `ticket.photo → media_object` (unique, NO ACTION): an event ticket's optional photo, deleted
with the ticket.

### media_object, media_delete (migration 0192, T-301b, ADR-828)
**Built:** `media_object (id uuid, organizer_id, event_id, purpose submission|ticket, key unique, state
reserved|stored|attached, quest_id (a submission's quest, no FK; a replay for another quest is QK422), bytes, width,
height, uploaded_by_player → player, request_key, created_at, stored_at, attached_at)`, unique (uploader, request_key);
a slot still reserved after 20 minutes is given up and a fresh one handed to the same key, so no PUT starts near the
sweep; `key` is CHECKed to equal `o/<organizer>/e/<event>/<purpose>/<id>.jpg`;
event FK ON DELETE CASCADE. `media_delete (id, key unique, organizer_id, due_at, attempts, lease_until, claim, last_code,
created_at)` with no foreign key: a key outlives its row until the bucket confirms the delete. A claim stamps its
token; done and failed touch only rows that token still holds, and `media_stored` on a swept slot re-queues its key
(due now, lease and token cleared), so an object written after the worker deleted it is deleted again. Every `media_object` row
that goes queues its key (BEFORE DELETE trigger). Unattached rows are swept after 30 minutes; every row is purged 365
days after its event ends (interim, Q-075). RLS forced, no grant: the doors are `media_reserve`, `media_stored`,
`media_release` (the caller's own slot) and the system seat's `media_delete_claim`, `media_delete_done`,
`media_delete_failed`, `media_sweep_uploads`, `media_purge_due`. Lock order: submission or ticket → media_object →
media_delete.
**PII:** the photo itself lives in the media database in `riyadh-1` (T-814, below), re-encoded with no metadata; the
rows hold no image, only its key and size.
**Reconcile (migration 0200, T-814):** `media_keys_known(keys)` answers one row `(key, known)` per distinct key asked (at
most 500, system seat only), so the worker can tell a short or odd answer; `media_reconcile_run` (one row, the last start)
and `media_reconcile_claim()` (system seat) give the daily reconcile to one replica in 23 hours. 0200 also revokes
CONNECT on the main database from PUBLIC (granted to `questify_app` and the owner).

### The media database (`questify-media-db`; series m0001, T-814, ADR-839)
**Built:** its own database, its own migrations (`apps/api/media-migrations/m0001_media_blob.sql`, `migrate.cjs
--media`). One table `media_blob (key text PK, content_type, bytes, sha256 bytea, body bytea STORAGE EXTERNAL,
created_at)`: the key CHECKed to the main key shape, the type to agree with the extension, `bytes = octet_length(body)`
and at most 4 MiB, a 32-byte hash. RLS forced, no grant; `questify_media_app` (CONNECT here only) runs `blob_put`
(insert; the same hash again is done, other bytes MB409, a lying hash MB422), `blob_get`, `blob_delete(keys)` (at most
500) and `blob_keys_page(after, older_than, n)`. Nothing else lives here: who owns a key and when it goes is the main
database's (`media_object`, `media_delete`). **PII:** `body` holds player photos; deleted by the worker after the main
row goes, and by the daily reconcile when no main row names it.
**Smaller copies:** a banner, picture or map, and a photo a player answers a quest with (`submission`), wider than 400 px has a JPEG of that width beside it, under its own key with `small` after the
kind (`o/<organizer>/e/<event>/bannersmall/<id>.jpg`; `apps/api/src/storage/small.ts`), and a banner wider than 1,080 px one of that width with
`medium` (`…/bannermedium/<id>.jpg`). Each is a row of `media_blob` and of nothing else: the main database never names it. It is written
before its picture, copied and deleted with it, and the daily reconcile knows it by its picture's key. Without one (an upload from before, a
picture that is no wider) every door gives the picture. After the daily reconcile the same server makes the copies that pictures from
before lack, for at most a minute a day (`apps/api/src/storage/copies.ts`); a picture deleted meanwhile takes them along at once.
**Organizer images (migration 0194, ADR-829):** `purpose` also takes `logo`, `icon` (PNG, `format png`), `banner`,
`picture`, `map` (JPEG); the key ends `.png` or `.jpg` by `format`; `uploaded_by_player` is set exactly for `submission`
and `ticket`, `uploaded_by_staff → staff_user` (ON DELETE SET NULL) for organizer kinds, unique (staff, request_key);
`used_at` is when a save last named the image; unique `(id, event_id)` for the holders' composite keys. Holders:
`event_map.image`, `sponsor.logo`, `sponsor.banner`, `reward.image` (0210) (`(col, event_id) → media_object (id,
event_id)`, ON DELETE SET NULL (col)); ids in `event.config.branding`, `event.config.layout.content` and
`quest.type_config` (`images`, vote `options[].image`, CHECK `quest_images_shape`). Doors: `media_image_reserve`,
`media_image_stored`, `media_image_release` (the caller's own slot), `media_images_use` (inside a save), `event_image_key` (member),
`team_image_key` (team), `member_quest_images`, and the system's `media_sweep_images` (a slot never stored after 30
minutes, a stored image named nowhere for 24 hours; a removed reward still names its picture, for the prizes already
reserved). A duplicated event names none of its source's images: it gets its own copies of the logo, the banner and the
prize pictures (0215, "Duplicating an event").

### quest_vote, quiz_attempt, quiz_answer (migration 0041, T-302, ADR-190 to ADR-195)
**Built:** `quest_vote (organizer_id, event_id, enrollment_id, quest_id, option_id, completion_id unique, created_at)`,
primary key (enrollment, quest): one vote per player, paid as an ordinary completion (method `vote`).
`quiz_attempt (id bigint, organizer_id, event_id, enrollment_id, quest_id, status open|finished|void, points_each,
question_count, timer_seconds, right_count, swept, completion_id, started_at, finished_at, due_at)`, unique (enrollment, quest):
one attempt per player; points per right answer, the question count and the timer frozen at start; a finished attempt
has a completion exactly when it got a right answer (key `quiz:<id>`, reserved like `sub:`). `quiz_answer (attempt_id,
position, question_id, choice_id, correct, closed, served_at, answered_at)`, primary key (attempt, position): a row per
question served, `served_at` written once. Quest `type` gains `vote` (`type_config {options: [{id, text}]}`, 2 to 10)
and `quiz` (`{questions: [{id, text, choices: [{id, text}], right}], timerSeconds}`, 1 to 20 questions, 2 to 6
choices, timer null or 5 to 300 s); both have `repeat_cap = 1` (CHECKed with the counts). Once anyone voted or
started, a trigger refuses changes to ids, counts, order, right answers and the timer (`QL409`, ADR-194). A member who
stops being active has their open attempts voided; the lifecycle tick (`due_quizzes`, then `finish_due_quiz` for each;
0204, ADR-849) and `confirm_results` finish open attempts that are due, with an approval's re-checks. An attempt that
cannot be paid as it stands is voided with a system audit entry `event.quiz_voided` (its error code only); any other
error, and a suspended event, leaves it open for a later run. `due_at` is when the last question's time and grace run
out, written by a trigger on `quiz_answer` (null until then, and without a timer). Account deletion deletes the votes and quiz answers
(attempts stay for the ledger); the rehearsal wipe deletes all three. No grant on the tables: `vote_quest`,
`member_vote`, `quest_vote_counts`, `quiz_start`, `quiz_next`, `quiz_answer`, `member_quiz`, `due_quizzes`,
`finish_due_quiz` (`finish_one_due_quiz` stays for an API older than 0204).
**PII:** a player's choices (store forms: "quiz answers, votes"); counts only for the team.

### Live polls (migration 0052, T-306, ADR-220)
**Built:** a live poll is a vote quest whose `type_config` has `live {choices: one|several, results:
after_vote|at_close|never, minutes 1..1440}` (`quest_vote_shape`; `several` exists only inside `live`). `quest.poll_sent_at`
(no column grant; `quest_poll_sent_live`: only a live poll has one). `quest_vote` is now one row per chosen option:
primary key (enrollment, quest, option), `completion_id` indexed, not unique (the rows of one vote share its one
completion). The window is the quest's own `visible`/`opens_at`/`closes_at`, written by `send_poll` and `close_poll`
(owners and editors, audited `quest.poll_send` / `quest.poll_close`) to the millisecond; `quest_live_poll_guard` keeps
the API's seat from showing a draft poll, giving it a window, changing a sent poll's window or adding `live` to a
visible vote (`PL409`); `quest_lock_played` keeps `live` on a sent or voted vote and its choices and minutes once
sent. Live polls are left out of `category_done`, `category_cleared` and `category_lock`'s in-order check (a
category of only live polls is cleared, never done). Readers: `member_poll`, `poll_results` (`PR403` by policy),
`quest_vote_counts` (with `voters`), `live_state` (the live read; empty for anyone not an active member),
`event_has_live` (the API's 3 s cache; T-306b replaced `event_has_open_poll`). Index `quest_live_idx ON quest (event_id) WHERE type = 'vote' AND
type_config ? 'live'`. The rehearsal wipe puts sent polls back to draft and counts `votes` per player and quest.

### community_goal, community_step, community_reach, community_contributor, community_payout (migration 0053, T-306b, ADR-222 to ADR-226)
**Built:** `community_goal (id, organizer_id, event_id, title_ar/en 1..80, measure points|completions|players,
quest_id | category_id (not both; only for completions and players; RESTRICT), target (1..1e9 points, 1..1e6
otherwise), starts_at, ends_at (at least 1 minute), paid_to contributors|everyone, status scheduled|running|reached|
missed, settled_until, settled_value, progress, progress_at, final_at, created_at)`, cascading with its event;
`community_step (id, event_id, goal_id, threshold, is_goal, reward points|moment|nothing, points 1..100000,
moment_ar/en 1..280)`, unique `(goal_id, threshold)` and one goal step, cascading with its goal;
`community_reach (step_id PK, event_id, reached_at, progress)`; `community_contributor (goal_id, enrollment_id PK,
event_id, first_at)`; `community_payout (step_id, enrollment_id PK, event_id, status due|paid|skipped, skip_reason
inactive|no_play|results_final, entry_id, created_at, done_at)` with partial indexes on due rows. The children carry
`event_id` through composite keys to their goal or step and enrollment (the organizer comes through the goal);
reach, contributor and payout rows are RESTRICT. Row-level security forced, PUBLIC revoked, no grant on all five.
`ledger_entry.community_step_id` (RESTRICT), kind `community` (actor `system`, `score_delta > 0`, `balance_delta IN
(0, score_delta)`, nothing else named; a removal copies the step), `ledger_entry_community_key UNIQUE
(community_step_id, enrollment_id) WHERE kind = 'community'`. The tick's doors (system context, `CS403` otherwise):
`community_tick_goals` (0208: at most 200, the one whose count waited longest first), `settle_goal` (READ COMMITTED only,
`CI500`; VOLATILE), `community_due_events` (0208: the events that owe rewards, the longest waiting first),
`pay_community_batch`, `community_health`, all without suspended events (0114, 0208); the settle point
`community_settle_point` reads `pg_stat_activity` for the API role's and the owner's sessions (`CV500 settle_blind` when
one is unreadable). Team doors: `save_community_goal`,
`delete_community_goal`, `community_goals`, `community_paying`, the owner's `settle_community` (`CS409
community_settling`). `confirm_results` answers `RF409 community_paying` (HINT `{goals, due}`); `remove_award`,
`member_ledger` and `member_activity` know the kind; `live_state.community` comes from `member_community`; the
trigger `event_community_off` finishes running goals when the event's `features.community` turns false. No community
row names a rehearsal account (rehearsal rows never count; `everyone` leaves them out), so the wipe is not restated.
**PII:** who took part in a goal and was paid (rows stay as the enrollment's tombstone after erasure; an erased
player's due row is skipped `inactive`).
**Unlocks (migration 0054, T-306c, ADR-227 to ADR-229):** `community_step.reward` takes `unlock`, with exactly one of
`unlock_quest_id`, `unlock_category_id`, `unlock_reward_id` (composite keys to the step's own event, NO ACTION; none on
another kind), each under a partial unique index across every step (a target is locked once). A target is locked while
a step names it and that step has no reach row. Internal gate: `quest_community_lock` (the quest's own step, then its
category's), `category_community_lock`, `reward_community_lock`, `community_lock_missed` (no reach and the goal final
or missed), `quest_lock_missed`, `community_lock_note` (what a player is told, never the target), `category_rule_lock`
(the category rules without the community check). `category_lock` checks the community lock first, so
`quest_open_check` refuses it at every door (an owner's or editor's manual award skips it; `record_completion` refuses
an operator's); `category_done`, `category_cleared` and the in-order rule leave missed-locked quests out;
`reserve_reward` answers `RW403 community_locked`; `send_poll` `PL409 community_locked`; the member sheets serve
nothing (`member_game` QN403); `member_event_quests` and `shop_rewards` carry `community_lock` notes;
`public_event_quests` (since 0211 through `event_community_shut`, the three rules in one read) and
`operator_award_quests` leave locked quests out; `member_community` names a step's target only
to a member who sees it. A `BEFORE DELETE` trigger on `event` deletes its goals first, so a draft event holding goals
can be deleted. `event_community_off` (restated) ends scheduled goals missed too. No new table, no grant change.

### Flash quests and boost (migration 0055, T-307, ADR-231 to ADR-233)
**Built:** `quest.flash` (builder's column grant) and `quest.flash_launched_at` (no grant: `launch_flash` and the wipe):
a flash quest is never a live poll, a shown one has both times at most 1,440 minutes apart, only a flash quest has a
launch time (`quest_flash_not_live_poll`, `quest_flash_window`, `quest_flash_launched`; the 1-minute minimum is launch's
and the builder's), index `quest_flash_idx (event_id) WHERE flash`; `quest_flash_guard` keeps the API's seat from moving a
launched or started flash quest's window (`FL409 window`). `boost (id, organizer_id, event_id, category_id, multiplier
= 2, starts_at, ends_at (after the start, at most 1,440 minutes), rehearsal, created_by → staff_user SET NULL,
created_at)`, cascading with its event, RESTRICT on its category; indexes `(category_id, starts_at)` and
`(event_id, starts_at)`; row-level security forced, PUBLIC revoked, no grant. `ledger_entry.boost_id` → boost RESTRICT,
only on `quest` and `removal` entries (`ledger_entry_boost_kinds`), indexed where set; `ledger_stamp_rehearsal` refuses a
real entry naming a rehearsal boost (`LB500`). Internal: `flash_on` (the event's and the platform's switch),
`boosts_on`, `flash_shown`, `boost_in_force` (the one rule for payers and readers), `quest_boost`, `team_flash`,
`boost_editable`. Doors: `launch_flash`, `end_flash`, `save_boost`, `delete_boost`, `end_boost`, `event_boosts` (team),
`completion_boost` (player). `pay_completion` takes `device` and `fixed_at` with no default; `record_completion` (now, never
for `manual`), `pay_submission` (`created_at`), `finish_quiz` (`started_at`), `finish_game_round` (`issued_at`),
`stamp_step` and `pay_meeting` (now) write the doubled amount and the boost. Readers restated with `flash_shown`; the
category rules leave flash quests out; `member_event_quests` (`flash_closes_at`, `boost`), `member_activity` and
`member_ledger` (`multiplier`) are dropped and created; `live_state` has `flash` and `boosts`; `event_has_live` a 15-minute
tail. The wipe deletes rehearsal boosts after the rehearsal entries and puts rehearsal launches back to draft; the
event's `BEFORE DELETE` trigger deletes its boosts too.

### nfc_tag and nfc_tap (migration 0056, T-308, ADR-234)
**Built:** `nfc_tag (id, organizer_id, event_id, quest_id, uid bytea (4 to 10), label (0 to 40), locked,
status active|revoked, written_by → staff_assignment SET NULL, written_at, revoked_at)`, `(quest_id, event_id)` →
quest RESTRICT (the builder answers `tags_in_use` while an active tag remains; `quest_delete_nfc_tags` deletes the
revoked tapless tags and detaches the revoked tapped ones, `quest_id` NULL only when revoked), unique `(event_id, uid) WHERE status = 'active'`. `nfc_tap
(completion_id PK → quest_completion CASCADE, organizer_id, event_id, tag_id → nfc_tag RESTRICT, uid_ok (NULL: not
checked), created_at)`. Both: row-level security forced, PUBLIC revoked, no grant. `quest_verification_known` takes
`nfc` on scan quests only and only with `quest_qr`; `quest_completion.method` takes `nfc`; `flag.kind` takes `nfc_copy`
(`flag_nfc_open`, evidence `{completions}`). `record_completion` restated with `nfc`; doors `tap_quest` (player),
`prepare_nfc_tag`, `register_nfc_tag`, `operator_nfc_tags` (operator), `quest_nfc_tags`, `move_nfc_tag`,
`revoke_nfc_tag`, `revoke_quest_nfc_tags` (team); internal `nfc_writer`, `raise_nfc_flag`, `team_nfc_tag`. Tags are
not touched by the rehearsal wipe (their taps go with the completions); the event's `BEFORE DELETE` trigger deletes
its taps and tags first.

### device_request and paired_device (migration 0057, T-309, ADR-239, ADR-240)
**Built:** `device_request (id, secret_hash bytea 32 unique, code_hash bytea 32 unique, kind station|kiosk|screen,
client (0 to 60: a browser and system name only), expires_at (10 minutes), created_at)`: a browser waiting to be paired;
no tenant columns. `paired_device (id, organizer_id, event_id, kind, quest_id (null only for a big screen), label (1 to
40), client, secret_hash unique, previous_hash unique (the secret replaced at activation, accepted only while
previous_until is ahead), previous_until, activated_at, status active|revoked, paired_by_operator → staff_assignment SET
NULL, paired_by_staff → staff_user SET NULL, paired_at, revoked_at, last_seen_at)`; an active device names exactly one
who paired it; `(event_id, organizer_id)` → event CASCADE, `(quest_id, event_id)` → quest CASCADE (setup, not
evidence). Both: row-level security forced, PUBLIC revoked, no grant. `BEFORE DELETE` triggers on `staff_assignment`,
`organizer_member` and `staff_user` revoke what that person paired (audited `device.revoke`, reason `operator_removed` /
`member_removed`), do nothing when there is nothing, and delete instead when the device's event is already gone (an
event delete cascading). A new event limit on a member does the same for their devices on the other events (0240, reason
`member_scope`). `quest_verification_known` takes `screen_qr` on scan quests only and never with `quest_qr`;
`quest_completion.method` takes `screen_qr` (index `quest_completion_screen_idx` for the one-pay-per-window rule).
`record_completion` and `complete_quest` restated. Doors: `open_device_request`, `renew_device_request`,
`device_session`, `activate_device`, `device_view`, `screen_code_for_device` (the device), `operator_claim_device`,
`operator_devices`, `screen_code_for_operator` (operator), `team_claim_device`, `event_devices`, `revoke_devices` (team),
`preview_device`, `revoke_device` (either); internal `screen_window_of`, `screen_window`, `screen_window_ok`,
`device_alive`, `current_device`, `screen_quest_state`, `device_paused`, `device_operator`, `device_request_of`,
`device_claim_check`, `make_device`, `device_json`, `revoke_devices_of`. `app_device_id()` reads `app.device_id`, set only
by the API's device guard. Devices are kept by the rehearsal wipe.

### photo_wall, submission.on_screen (migration 0195, T-504b, ADR-830)
**Built:** `submission.on_screen boolean NOT NULL DEFAULT false` (CHECK: a photo only) and the unique key
`submission (id, event_id)`. `photo_wall (submission_id primary key, event_id, organizer_id, position 1..20, picked_by →
staff_user SET NULL, picked_at)`, unique `(event_id, position)`, `(submission_id, event_id)` → `submission` CASCADE,
`(event_id, organizer_id)` → `event` CASCADE. Row-level security forced, no grant; written by `set_photo_wall`, cleared
by `own_photo_on_screen` (off) and the trigger `submission_wall_forget` (the photo let go). `photo_wall_ok` is checked at
every read. `content_hold.kind` and `content_report.target_kind` take `media` (the `media_object` id). The data export's
submissions carry `onScreen`. `big_screen.scenes` may hold `photo`.
**Migration 0196 (photo followups, functions only):** the team's queue readers (`queue_rows`, `event_submissions`,
`operator_submissions`) carry `on_screen`; `export_submissions` carries each row's `kind`; `quest_images_ok` answers
false, never null (a game's `images: {}` is refused by the CHECK); `media_image_release` gives back a `reserved` slot
only, never a stored image.
**Migration 0197 (invitation claim, functions only):** `invitation_claim_at` and its door `invitation_claim` return each
claimed row's `campaign_id` as a last column (not personal data), for the tick's `invitation.sms_parts_over` warning.

### big_screen (migration 0083, T-504, ADR-365)
**Built:** `big_screen (event_id primary key, organizer_id, scenes text[], updated_at, updated_by → staff_user SET NULL)`, `(event_id,
organizer_id)` → `event` CASCADE; `scenes` is the picked scenes in display order (`big_screen_scenes_ok`: only `ranking`,
`join`, `community`, `poll`, `photo`, `sponsors`, each once, 0 to 6). Row-level security forced, PUBLIC and the API role revoked; written only by
`set_big_screen`, read by `event_big_screen` (the caller's event, AN404) and, through `big_screen_plan`, by `device_view`. No
row means `ranking, join, community, poll, sponsors`. Kept by the rehearsal wipe (setup, as the devices). No personal data. Doors: `event_big_screen`,
`set_big_screen` (team), `screen_ranking`, `screen_community`, `screen_poll` (a paired big screen; each takes no argument and
reads `current_device()`'s event only); internal `feature_enabled`, `big_screen_on` (the gated add-on, FR-1729), `big_screen_scenes_ok`,
`big_screen_plan`, `big_screen_json`, `screen_event`, `screen_shut`. `device_view` restated: `scenes` and the screen's
`feature_off`. `screen_ranking` is restated in 0106 (T-611, ADR-396): a row holds the `score` only when `config.layout.looks.ranking.scores` is "shown" or not
stored; otherwise place, username and avatar. Same grants; no new function. Since 0256 `avatar` is the character the player wears and
`frame` stands beside it, here and in the winners (`screen_finale`).
**Migration 0221 (ADR-855, functions only):** up to six scenes and the new default list; `screen_scene_offered(event, scene)` (internal)
says which are offered now (the ranking while it is on; `join` while a QR or a link may be used and the event is not over; `sponsors` while
the event has one), so a saved list keeps a scene that is not offered and shows it again later. New doors `screen_join` (the event's code, or
why there is none) and `screen_sponsors` (names, tiers and the storage key of a stored logo of this event, which the API signs). `screen_ranking`
restated with `recent` (quests finished in the last ten minutes, up to 10,000, over `quest_completion_event_recent_idx`), `device_view` with
`join` (null for a suspended event or a paused organizer), `set_big_screen` with the `BS422` details `join_off` and `no_sponsors`.

### finale (migration 0084, T-307b, ADR-369)
**Built:** `finale (event_id primary key, organizer_id, starts_at, goal_id, updated_at, updated_by → staff_user SET NULL)`, `(event_id,
organizer_id)` → `event` CASCADE, `(goal_id, event_id)` → `community_goal` `ON DELETE SET NULL (goal_id)`. Row-level security forced, PUBLIC and
the API role revoked; written only by `set_finale` and `clear_finale` (owner, audited `finale.update` / `finale.clear`, ids and the time only). No
personal data. Kept by the rehearsal wipe (setup, as `big_screen`). Doors: `event_finale`, `set_finale`, `clear_finale` (team, through
`award_event_of`), `screen_finale` (a paired big screen; no argument; reads only `event_result` and `result_place`, and a place only once
`event_result.revealed_at` is set); internal `finale_json`, `finale_revealed`, `big_screen_running`, `screen_view_shut`. `device_view` restated:
`scenes` is `big_screen_running` (the picked list, the finale last, or the finale alone from its time on or once the event has ended) and
`shut` is not `event_ended` for an ended event while a finale is set. SQLSTATEs `LF403` (not the owner), `LF409` (`started`), `LF422`
(`startsAt`, `goal`, `goal_done`, `goal_window`). Migration 0085 restates `set_finale` so `startsAt` may be at most 23 hours after the event ends (a
paired screen closes 24 hours after the end, `device_alive`), and `ranking_on` as `feature_enabled(ev, 'ranking')`.

### cheers_moment and cheer (migrations 0090 and 0207, T-509, ADR-377)
**Built:** `cheers_moment (event_id primary key, organizer_id, started_at, ends_at, started_by → staff_user SET NULL, counted_to, counted)`, one row per event,
`(event_id, organizer_id)` → `event` CASCADE; live while `ends_at` is in the future (`cheers_live_until`, which also needs the event live, the
big-screen add-on and both Cheers switches). `cheer (id bigint identity primary key, organizer_id, event_id, enrollment_id, reaction, created_at)`,
`(event_id, organizer_id)` → `event` and `(enrollment_id, event_id)` → `enrollment`, both CASCADE; `reaction` is one of `cheers_reactions()`
(heart, applause, fire, star, party); indexes `(enrollment_id, created_at)` for the limit and `(event_id, id)` for the screen. Row-level security
forced, PUBLIC and the API role revoked on both. A cheer is personal data (it names the enrollment, for the limit only): it goes with the
enrollment and the event, the rehearsal wipe removes it, and the next `start_cheers_moment` clears the last moment's cheers; `cheers_moment` is
setup and kept by the wipe. Doors: `event_cheers`, `start_cheers_moment`, `stop_cheers_moment` (team, through `award_event_of`; start and
stop are owner only), `send_cheer`, `member_cheers` (the caller's own active enrollment), `event_has_cheers` (an event-level yes or no for the
API's 3-second cache), `screen_cheers` (a paired big screen; no argument). Internal `cheers_reactions`, `cheers_per_minute` (30),
`cheers_live_until`, `cheers_json`, `cheers_member`. `big_screen_running` restated: a live moment is the screen's only scene. SQLSTATEs `CH403`
(not the owner), `CH404`, `CH409` (`cheers_off`, `not_live`), `CH422` (`minutes`, a reaction), `CH429` (the DETAIL is the seconds to wait).
Audit actions `cheers.start`, `cheers.stop`.
The running total (0207): `counted` holds how many of each reaction the moment got up to the cheer numbered `counted_to`, so the scene counts only
what came after it. `cheers_add_up()` (granted to the API role, run by the lifecycle tick) moves it to the newest cheer older than 30 seconds, for
every live moment no other run holds. The total stands only while that cheer still exists, so whatever clears the cheers clears it too; without the
job the scene is slower, never wrong. Internal `cheers_totals(moment, upto)`. The cheers of a player deleted during the moment may stay in its number.

### kiosk_scan; the kiosk method (migration 0058, T-309b, ADR-242, ADR-244)
**Built:** `kiosk_scan (completion_id → quest_completion CASCADE primary key, device_id → paired_device SET NULL,
organizer_id, event_id, created_at)`, index `(device_id, created_at)`: which kiosk paid a completion. No personal data.
Row-level security forced, PUBLIC revoked, no grant; written only by `kiosk_complete_quest`. It goes with its completion
(the rehearsal wipe); erasure keeps completions and so keeps it; a deleted device (its quest's or event's delete) leaves
it with no device. `quest_verification_known` takes `kiosk` on scan quests only, with any other scan method;
`quest_completion.method` takes `kiosk`; `quest_completion_screen_idx` is replaced by `quest_completion_window_idx`
(`method IN ('screen_qr', 'kiosk')`). `record_completion` restated: a `kiosk:` key only with the kiosk method and the
kiosk method only with one (QK422, null-safe), the kiosk method on a scan quest that offers it, its live code's window
judged as the screen QR's, one pay per player per method within 45 s. A kiosk completion has no install id
(`device_id` NULL) and the ledger's actor `player`. Doors: `kiosk_complete_quest`, `kiosk_scan_subject` (the kiosk),
`live_code_window` (player); internal `device_quest_state` (`screen_quest_state` now reads it for a station);
`device_view`, `device_json` (`scans`) and `operator_devices` (`kioskQuests`) restated. `device_view` again in 0248: `terms`, the event's own
words and coin, for a station and a kiosk as for a big screen.

### survey_response; challenge and share quests (migration 0042, T-303, ADR-196 to ADR-199)
**Built:** `survey_response (organizer_id, event_id, enrollment_id, quest_id, answers jsonb, completion_id unique,
created_at)`, primary key (enrollment, quest): one response per player, paid as an ordinary completion (method
`survey`); `answers` holds only the answered questions (`{questionId: choice id | rating | text}`), each checked by
`submit_survey` against the quest's config. Quest `type` gains `challenge` (`type_config {}`, `verification` always
`['my_qr']`: only an operator's station scan or a manual award completes it), `survey` (`{questions: [{id, text, kind
choice|rating|text, required, choices}]}`, 1 to 20) and `share` (`{message: {ar, en}, link?}`, an https link);
`survey` and `share` have `repeat_cap = 1`. `quest_completion.method` gains `survey` and `share`. A survey's structure
locks after its first response (`QL409`). Share quests follow the event's `config.features.shareQuests` (on unless
false): `share_quest` refuses (`QF403`) and `member_share` hides while it is off; the API also applies the platform's
switch. Account deletion and the rehearsal wipe delete the responses (completions stay). No grant on the table:
`submit_survey`, `member_survey`, `survey_summary` (owners and editors: counts, averages, newest 50 texts, names not
shown), `share_quest`, `member_share`.
**PII:** a player's survey answers (deleted with the account); the team never sees who answered.

### A quest's four facts (migration 0216; FR-221, FR-222)
**Built:** `quest.place_ar`, `place_en` (1 to 60 characters: where it is, in words; the pin is `place_lat`, `place_lng`,
`place_radius_m`), `minutes` (1 to 240), `difficulty` (`easy|medium|hard`) and `tip_ar`, `tip_en` (1 to 200), each with its CHECK
and its column grant, all NULL when the organizer gave none. `member_event_quests` answers them only for a quest that is not
locked for this player; `public_event_quests` answers the place and the minutes, and not for a quest that is locked for somebody
who joins now (`category_rule_lock` without a member) or whose category opens after another one (0217). Copied by `event_copy_quests` and by `template_add_category` (keys
`placeNameAr`, `placeNameEn`, `minutes`, `difficulty`, `tipAr`, `tipEn` of a template's quest, each optional). A report of a quest
keeps the place and the tip after the description (`report_quest_text`, at most 380 characters in a language: the description
gives way), but not of a quest that is locked for the reporter (`report_snapshot` with its `reader`, 0217): the report is in the
player's own data export. The console reads the quest as it is now, whole. An open planned change saved before a release that adds a field reads that field as not set, so it stays ready.

### completion_position; quest places and the venue pin (migration 0048, T-303b, ADR-206 to ADR-208)
**Built:** `quest.place_lat`, `place_lng` (`numeric(9,6)`) and `place_radius_m` (20 to 2000): all three or none, on
`scan_qr`, `challenge` and `location` only, required for `location`. `event.venue_lat`, `venue_lng` and
`venue_radius_m` (100 to 20000, default 1000), optional. Quest `type` gains `location` (verification always
`['quest_qr']`: its QR is printed and rotated as a scan quest's; it may sit in a refreshing category);
`quest_completion.method` gains `location`. `completion_position(completion_id PK → quest_completion ON DELETE
CASCADE, organizer_id, event_id, enrollment_id, accuracy_m, mocked, venue_distance_m, created_at)`: one row per
completion that came with a usable reading (well formed, at most 2 minutes old), written by `record_completion`
(`keep_position`). **No coordinate is stored anywhere**: the reading reaches the database only as an argument and
leaves as the venue distance rounded to 10 m (NULL without a pin), the reported accuracy and the mocked mark
(nothing at all in a virtual event, whose app never sends a scan's reading either); distances live only here and in what `flag_detail` computes, never on `quest_completion`. No grant
and no policy: only the definers write and read it. Erasure deletes the account's rows; the rehearsal wipe's
completion deletes cascade to them. Helpers: `position_of`, `distance_m` (haversine, 6371008 m), `check_in_check`,
`location_tuning()` (far margin 1000 m, 15 m/s, minimum gap 300 m, beside 0031's `flag_tuning`).
**PII:** the accuracy, mocked mark and rounded venue distance of a player's scans (deleted with the account).

### meet_pass and meeting (migration 0049, T-303c, ADR-209 to ADR-211)
**Built:** quest `type` gains `meet` (no verification: no quest QR, no My QR; `type_config.dailyCap` 1 to 50 by the
check `quest_meet_cap`; the builder also refuses a daily cap above the repeat cap); `quest_completion.method` gains
`meet_scan` (the scanner) and `meet_shown` (the shown player). `meet_pass(id, organizer_id, event_id, quest_id,
enrollment_id, device_id, token_hash bytea(32) UNIQUE, created_at, expires_at = +60 s, ended_at)`: one shown code, kept
only as the SHA-256 of its 128-bit token; at most one open per player and quest (a new one ends the old); used or
replaced sets `ended_at`; a player's codes older than a day that no meeting names are deleted at their next issue; the
quest FK cascades (a deleted quest takes its unused codes). `meeting(id, organizer_id, event_id, quest_id,
scanner_enrollment, shown_enrollment, pass_id UNIQUE, request_key, scanner_completion, shown_completion, created_at)`:
unique per unordered pair and quest (expression index), unique `(scanner_enrollment, request_key)` (the replay), both
completion FKs `ON DELETE CASCADE`; written after both payments. Both completions are keyed `meet:<pass id>`
(`record_completion` reserves `meet:`). `pay_completion` takes an 8th argument, the device. The daily cap counts the
player's own `meet_scan`/`meet_shown` completions since the event day's start (`meet_today`). Definers:
`issue_meet_pass`, `meet_pass_state` (the code's own player only), `meet_player` (both payments, ADR-211's lock order).
No grant and no policy on either table. `member_event_quests` adds `daily_cap` and `met_today` for meet quests.
Erasure deletes every meeting with the player on either side and their codes (the other player's completion stays and
still counts towards their caps); the rehearsal wipe deletes the rehearsal accounts' codes, and their meetings go with
their completions. The shown side counts for the shared-device flag but not the burst.
**PII:** who met whom (deleted with either account); a code's device id (deleted with the account).

### game_round (migration 0050, T-305, ADR-212 to ADR-215)
**Built:** quest `type` gains `game` (no verification); `type_config {game memory_match|slide_puzzle|catch|tap_rush
(catch and tap rush added by migration 0051, T-305c, with their six `game_level` rows), level
easy|medium|hard, attempts 1..10 | null, cooldownMinutes 1..1440 exactly when attempts is null}` by the check
`quest_game_shape`, `repeat_cap = 1` by `quest_game_once`; `quest_completion.method` gains `game`; `flag.kind` gains
`minigame` (one open case per account, evidence `{rounds: [{round, game, level, reason, at}]}`, the newest 50).
`game_round(id, organizer_id, event_id, enrollment_id, quest_id, game, level, seed integer, params jsonb, points,
device_id, issue_key, engine_version, status open|passed|short|refused|abandoned|expired, issued_at, deadline_at,
finished_at, result_key, result jsonb, reason, unlikely, completion_id UNIQUE)`: one issued round, everything a replay
needs frozen at issue (the level's numbers from the database's own `game_level`, equal to `levels.ts`); `deadline_at` is
the time limit plus 10 minutes; at most one open per player and quest; unique `(enrollment_id, issue_key)` and
`(enrollment_id, result_key)` (the replays). The inputs are never kept; `result` holds the replayed numbers only. A
passing round's completion is keyed `game:<round id>` (`record_completion` reserves `game:`). Definers:
`start_game_round`, `game_round_for_replay` (the caller's own round), `finish_game_round` (the verdict, the clock check,
one payment; since 0205 a result sent after the end counts when `issued_at` plus its last input lies before the event's end and
the quest's close, `game_played_in_time`, Q-180; since 0257 its answer says `closed`: passed, or no try left and no round open, and since 0260 also done to its cap in another way, as by a manual award,
as `game_spent` judges a stage), `member_game`, `due_rounds` and `close_due_round` (the sweep, 0204; it leaves a
round open on the same terms as a quiz); a status trigger on `enrollment` abandons open rounds.
`quest_done` counts a game quest whose attempts are all used without a pass (an open round past its deadline counts as
closed); its config is locked once a round exists (`quest_lock_played`). `member_event_quests` adds `game_left` and
`game_passed`. No grant and no policy. Erasure deletes the account's rounds; the rehearsal wipe deletes the rehearsal
accounts' rounds (counted as `games`).
**PII:** the rounds a player played and their results (deleted with the account); a round's device id.

### Operator tools: practice scans and station today (migration 0060, T-311, ADR-249 to ADR-251)
No table. `operator_practice_scan(quest, player, version)` (`SECURITY INVOKER`, granted) runs `operator_complete_quest`
with a fresh `practice:` key inside a PL/pgSQL block that then always raises, so the subtransaction undoes every row
and lock the door took; it returns `(outcome, points, occurrence, refusal, refusal_detail)` and writes nothing of its
own. `practice_wipe_owed(quest)` (definer, granted) is true only for an operator of the quest's event whose go-live
wipe is owed; the practice then answers `PW409` instead of running and discarding the wipe. Identity numbers a
practice used are skipped (gaps). `operator_station_today(event, quest)` (definer, granted) counts `quest_completion`
rows of one station quest in the event's day and the last hour on `quest_completion_quest_idx`; OP403, OQ404, OS403.

### flag, ticket, audit_log
`flag(id bigint, organizer_id, event_id, enrollment_id, kind shared_device|burst|far_from_venue|impossible_speed|minigame, device_id (shared_device only),
evidence jsonb, status open|cleared|confirmed, resolution cleared|points_removed|banned, note, raised_at, last_seen_at,
resolved_at, resolved_by staff_user)` (migration 0031, T-209, ADR-153 to ADR-155): raised by a trigger on every new
`quest_completion` (not `manual`), inside its transaction. Same phone: one case per account and install id, ever, for
every account of the event seen on it (under a lock on the event and device); burst: 10 scans within 5 minutes
(`flag_tuning()`), one open case per account, counting again only after its last resolved one. Location kinds (migration 0048, T-303b): `far_from_venue` from a kept reading (mocked, or less its accuracy beyond the venue radius plus 1 km; never in a virtual event), `impossible_speed` from quest places (two counted scans at placed quests at least 300 m apart edge to edge, faster than 15 m/s); one open case per account and kind, evidence `{completions}`. No grant to the API
role: the team reads and closes cases through `event_flags`, `flag_detail` and `resolve_flag`; a ban
(`set_enrollment_ban`) closes the player's open cases. `event.flag_hold` (default on) and `enrollment.redeem_paused_at`
are written only by `set_flag_hold` and `set_redeem_pause` (owner, audited). **PII:** `device_id` and `evidence` go
with the account (T-217).
`ticket(id bigint, player_id, organizer_id, event_id, enrollment_id, quest_id (SET NULL when the quest is deleted), kind
question|problem, queue event, body (1 to 1,000), marked, status open|closed, outcome answered|solved, reply,
answered_by_staff | answered_by_operator, answer_key, closed_at, player_seen_at, idempotency_key, created_at)`
(migration 0059, T-310, ADR-246 to ADR-248): one request and at most one answer (ADR-105); `queue` and the nullable
event columns are laid out for T-312's Questify queue. Sent by `open_ticket` (an active member; 3 open and 10 in 24
hours per player and event, under the enrollment lock; closed 30 days after the event's end), answered by
`staff_answer_ticket` (audited, no text) and `operator_answer_ticket` (recorded on the row), read by the sender through
`own_tickets` / `own_unread_tickets` (never who answered), by the team through `event_tickets` and by operators through
`operator_ticket` and `operator_inbox` (inside their quest limit, never their own). RLS forced, no grant and no policy.
**PII:** the text and the reply. Deleted with the sender's account (`erase_rows`), by the rehearsal wipe (counted as
`tickets`), and 90 days after the later of the event's end and the sending (`purge_ended_tickets`, the lifecycle tick,
1,000 a run; Q-210).
`audit_log(id bigint identity, at, actor_type admin|staff|system, actor_id, organizer_id, event_id, action,
target_type, target_id, before jsonb, after jsonb, request_id)` (migration 0006, T-004): append-only for every
role, the database owner included (triggers set to fire always); `before` and `after` are each under 256 KiB (64 KiB until migration 0108). No foreign keys, so an entry outlives the event it
describes. The API may insert only in its own name and cannot set `id` or `at`; an organizer reads its own entries
(including a Questify admin's support work in its events), an admin reads all. No client address and no email: the
request id links an entry to the server log. `before`/`after` hold only the top-level keys that changed and never a
secret or contact detail (refused in code, which rolls back the change too). What is deleted leaves its name in `before`,
for the event's history (FR-1029): a quest, a category and what is removed from the shop, and since 0269 a map, a session,
a sponsor, a community goal and a souvenir (`nameAr`, `nameEn`).
T-312 (migration 0061): kinds `question, problem, prize, report_player` (the event team's, with the event) and
`app_problem, suggestion` (Questify's, never an event); `queue` `event | questify`; `reported_enrollment_id` (→ the
reported member of the same event, SET NULL when a rehearsal wipe deletes it); the device facts of an app problem
(`app_version`, `platform`, `os_version`, `device_model`: no identifier); the latest escalation (`escalated_at`,
`escalated_by_staff`, `escalation_note`) and send-back (`returned_at`, `returned_by_admin`, `return_note`);
`answered_by_admin`. CHECKs: the kind fixes the event columns and Questify's kinds stay in its queue; an event ticket
is in Questify's queue only while its latest hop is an escalation; a return only after an escalation; one answerer;
Questify answers only in its queue and the team only in the event's. One open report per reporter and reported
(partial unique index). Retention: 90 days after the latest of the event's end, the sending, the escalation, the
send-back and the closing; an event-less ticket 90 days after its closing, never by age while open (Q-220). New
personal data: the reported member, the device facts, the notes (staff writing about a player): never in logs, audit
rows or push text.

## Other entities (one line each)

| Entity | Purpose | PII |
|---|---|---|
| player_session, player_refresh, player_login_challenge (built: T-105, T-107, migration 0013) | Access tokens (1 hour, `refresh_family`), rotating refresh tokens (180 days, never past `family_started_at` + 365 days, the family's sign-in, copied to every row of the family, migration 0154, T-810b; a family per device, at most 10 live; reuse ends the family), one-time code challenges (the phone or email, its keyed hash for lookup, the code's HMAC, 3 tries, 3 resends, 5 minutes; the signup token's hash for 15 minutes after a right code for a new contact). No grant on the challenge and refresh tables: definer functions only. Swept: challenges an hour after expiry, ended or used tokens 7 days after; device + push token + integrity result later | The challenge holds a phone or email for minutes; tokens are stored hashed |
| username_history, player_fingerprint, erased_mark | Old names; one-way hash of phone and email, so bans survive deletion (ADR-084; see "Account deletion") | Hash only |
| player_admin_action, username_retired (T-704) | What Questify did to an account: reason code, internal note, old and new name (deleted at erasure); retired names, folded, with no player id (kept) | Stays in Saudi Arabia; never in the audit log, a push or an error |
| player_block (T-705) | Who a player blocked (two player ids and when); deleted at erasure in both directions | Stays in Saudi Arabia; never told to the blocked player; the blocked name is kept out of access logs |
| content_report (T-705b) | Who reported what, the reason, an optional note, what the item said then (a username for a player report); deleted 180 days after handling; at erasure, reports about the account are deleted and its own reports no longer name it | Stays in Saudi Arabia; the console audits ids and counts only; the reported name travels in a body, never a URL; the team's ticket carries a fixed text |
| marketing_consent, marketing_state (built, T-407, migration 0070) | Per-channel promotional opt-ins: an append-only dated log (channel, yes or no, method, wording version, time) and the state it writes; see below | Yes (erased with the account) |
| legal_version, player_acceptance, help_article | Versioned legal documents and who accepted which (see "Legal versions"); help articles | Acceptance linked to player |
| staff_assignment | An operator of one event (T-204): the player, abilities (FR-908, all seven by default), `can_play` (FR-906), the invite it came from; `staff_assignment_quest` holds the quest limit (no row: every quest; a row stays when its quest is deleted and then allows nothing, until the owner chooses anew, 0261). Written only by owner definers; removal deletes the row (audited) | Links a player |
| item, level_item, player_item, player_equipment | Built T-402 (0063): catalog, distinct level rewards, ownership and equipped slots; see above | Ownership/equipment linked to player; erased with account |
| achievement, achievement_earned, achievement_item, achievement_revocation, questify_streak_day | Achievements, what they give, and the daily streak; see above. An Event Passport stamp is not a table: it is read from the enrollment | Linked to player |
| daily_word, word_guess_list (built, T-406, migration 0069) | Daily word per language and period, valid guesses per language (ADR-097, ADR-310); see above | No |
| notice_kind, notice, notification, push_send, push_device, push_topic_mute (built, T-501, migration 0076) | Push kinds, one notice per thing that happened, the center (one row per recipient), the outbox, one device per sign-in, muted topics; see above. `announcement` and `campaign` stay T-502's and later | Center rows, devices and mutes yes (erased with the account) |
| event_session, session_registration | Agenda sessions and bookings, door check-in (ADR-095) | Registrations yes |
| event_map, map_pin, sponsor, survey_response, survey_share | Maps, sponsor profiles, survey answers (the questions live in the quest) and the speaker's link | Answers yes |
| translation | One row per key an admin changed: `key`, `ar`, `en` (each null when that language uses the shipped text), who and when. A row with neither language is deleted. Anyone using the app may read; only a Questify admin writes (since migration 0116 the insert, update and delete policies ask `app_admin_id()`, which re-reads that the account is still an active platform admin; T-702) | No |
| platform_setting | One row per block: `features` (per feature: enabled, message, minAppVersion), `tuning` (numbers, whole), `maintenance` (`{global?: {ar,en}, events: {<event id>: {ar,en}}}`) and `banner` (`{message, startsAt, endsAt}`, `{}` for none) (migration 0134, T-703b: the write policies name these four keys; each of the last two holds only its own fields; both rows exist from the migration, empty, so a first save locks a row; migration 0158 seeds `features` and `tuning` the same way, empty, so two first saves of different keys of one block no longer overwrite each other (an audit entry's `before` for a first save is `{}`, not null); `play_event_id(kind, ref)` finds the event of a quest, step, category, reward, session, desk sale, game round or join code for the API role only). Anyone using the app may read; only a Questify admin writes; never deleted. Records who changed it. Migration 0145 (T-802b): key `playerIntro` = `{order, hidden}` over the four intro cards, written only by `admin_player_intro_save`. Migration 0137 (T-713): key `questifyHome` = `{order, hidden, banner}`, written only by `admin_home_layout_save` (the generic writer's policies name `features` and `tuning` alone; 0134 widens them by `maintenance` and `banner` only; migration 0161 restates `home_text_checked`: a slide text also refuses U+200B to U+200F, U+061C and U+FEFF, and whitespace alone is stored as empty, so a required title of whitespace is refused). Migration 0125 (T-703): `rehearsal_cap()`, `flag_tuning()` and `readiness_soon()` read `tuning` keys `rehearsalCap`, `flagBurstCount`, `flagBurstMinutes` and `readinessDays` through the internal `platform_tuning_int(key, fallback, low, high)` (no grant), and use the shipped number when the stored one is missing, not whole or out of range | No |
| review_demo | The App Review demo (T-710, FR-1406, ADR-560): one row (`id boolean` true), created by the console's Create, never by a migration. `organizer_id`, `event_id` (FK, RESTRICT), `contact` (Questify's reviewer SIM, `+9665…`), `contact_key` and `contact_fp` (the keyed lookup key and fingerprint a challenge stores, recomputed at Prepare), `player_id` (the current reviewer account, a tombstone after a deletion until the next sign-in or Prepare), `code_hash` (the fixed code's keyed hash, purpose `reviewer-code`), `window_until`, `prepared_for/at/by`, `created_by/at`. Forced RLS, no grant: definers only | No |
| review_demo_player | Every account the demo made (`player_id`, `role` reviewer or fictional), tombstones included. Read by the confinement triggers (`enrollment_review_demo_guard`, `staff_assignment_review_demo_guard`: a demo account only in the demo event and nobody else in it, `RD404`), `xp_apply` (no `xp_board` row ever) and `promo_pool` (never promoted); `start_contact_change` answers `locked`. Forced RLS, no grant | No |
| organizer_feature_override | Questify's override of a platform feature switch for one organizer (`organizer_id`, `feature`, `enabled`, `set_by`, `set_at`; key `(organizer_id, feature)`; T-711, FR-1826, ADR-501). `feature` is one of the 16 event-level features (a CHECK that a test compares with the registry; 0141 widened it from 12 to add `boosts`, `community`, `meetSomeone`, `miniGames`, T-711b); no row means the organizer follows the platform. Written only by an active platform admin (`app_admin_id()` in the policies); read by whoever can see one of the organizer's events, as `event_entitlement`, every column but `set_by`, which the API role can write and not read (0167); cascades with the organizer. Read by `platform_feature_on(organizer, feature)`, which `feature_enabled`, `flash_on`, `shop_on`, the Cheers reading and (0141) `games_on`, `meet_on`, the community settle's may-start and the boost-start push call | No |
| feature_request | An owner's Ask Questify request for an add-on of one event (T-711b, FR-1827, ADR-545): `id`, `organizer_id`, `event_id` (cascade), `feature` (a CHECK of the registry's gated features), `status` `open` \| `allowed` \| `declined`, `requested_by` and `decided_by` (staff ids, no FK), `requested_at`, `decided_at`. One open row per event and feature (partial unique index). Ids, one key and times only: no text, names or contact fields. Written only by `request_feature` (the owner; a repeat answers the open row; 24 hours after a decline before asking again); closed by an active admin (the add-on unlock sets `allowed` in its own transaction, Decline sets `declined`; admin policy `app_admin_id()`); read by the organizer's own members and admins. No PUBLIC, no INSERT or DELETE grant | No |
| event_entitlement | Add-ons Questify unlocked for an event (`event_id`, `feature`, `granted_by`). Kept apart from `event.config` because the organizer can edit that column and must not unlock anything for themselves (FR-1729). Visible to whoever can see the event; written only by an admin | No |
| event_activation_request | The owner's activation request: pending, or rejected with the admin's note (T-210). Written only by definers | No |
| event_rehearsal | The event's rehearsal: its code, when it was first played, the last erase and its counts (T-211). Written only by definers | No |
| event_limit_alert | The 80% and 100% player-limit marks reached, once per limit (T-210). Written only by the limit trigger and `set_event_player_limit` | No |
| wallet passes | **Not built** (ADR-091, FR-1758 to FR-1763): no table | |
| username_word | Username and full-name lists. A legal data request has no table of its own: it is an audited action (T-708) | No |
| usage_counter | Per-event SMS, push and player counts for the usage view (ADR-076). **Not built:** T-609's usage view counts from existing rows (see "T-609" under the T-503 section); a counter table waits for SMS and push metering (Q-361) | No |
| event_join_field, join_answer, event_guest (built, T-212, migration 0028) | Up to 5 join fields per event; each member's answers (**PII**, written only by the join definers, read by the event's team, the player and admins; a deleted field takes its answers); guest-list phones and emails (at most 10 000, unique per event), emptied 30 days after the event (0241). `event` gains `join_fields_version`, `guest_list_only`, `email_domains` (≤ 10) and `welcome_points`; the `welcome` ledger kind (one per enrollment, actor `system`) | Yes (answers, guest list) |
| quest_vote, quest_rating | Votes of votes and live polls (a poll is a quest); optional quest ratings | Votes yes |
| community_goal, community_step, community_reach, community_contributor, community_payout | Shared goals, their steps and what they paid (T-306b) | Linked to players |
| rank_prize, souvenir_rule, souvenir_target, souvenir_receipt | Prizes for final ranks with their claim deadline; souvenir rules and what was given | Receipts link to players |
| questify_quest, daily_question | Quests not tied to an event, in their own table (ADR-114; `quest.event_id` is never null); the daily challenge question bank (built, T-406, migration 0069: see Daily games above) | No |
| xp_board | The Questify-wide ranking: lifetime and month boards (T-408, migration 0072) | Linked to player |
| big_screen (built, T-504, migration 0083) | The scenes an event's big screen shows, in order (scene names only) | No |
| finale (built, T-307b, migration 0084) | An event's finale time and the community goal that is its last push (ids and a time) | No |
| device_request, paired_device (built, T-309, migration 0057) | Pairing requests and paired stations, kiosks and big screens (see above); secrets and codes only as hashes | No (a device row names no person; who paired it is staff) |
| operator_invite | Personal QRs, batches with a preset and email invites (T-204): label, abilities, expiry, claimed by, cancelled. The token is the API's signature over the id, never stored; the email is cleared once claimed, cancelled or expired; an emailed invite's label is its masked address (0246) | Claimed person |
| invitation_campaign (built, T-409, migration 0073) | Questify invitations to opted-in players by city, interests and history: the request, the admin's approval with the frozen names, exact counters and their rounded daily copies (see above) | No (counts only) |
| invitation_recipient (built, T-409, migration 0073) | One row per invited player: the state of the message, its link token and when it was sent, opened and joined | Yes (deleted 90 days after the campaign finished, and at erasure) |
| organizer_acceptance | Versioned acceptance of organizer terms, DPA and policy with time | Staff user |
| event_template (built, T-601b, migration 0115) | The starting setups the Questify team supplies (conference, festival, campus, corporate): a name and a description in both languages and a `body` (switches, accent, layout preset, categories with quests, rewards without stock); closed to every role, read by `event_templates()` and applied to an empty draft by `event_apply_template()`; the console edits the rows (FR-1403) | No |
| submission.on_screen, photo_wall | A player's permission for one photo to go on the wall, and the photos the team picked (T-504b) | Linked to submission |

Migrations that changed no table and no answer: 0206 (the functions behind the event card and the join keep their plan, ADR-852) and 0209
(functions that take a whole row of `event`, restated for PostgreSQL 17.12, ADR-861).

## Relationships

- An organizer has many events; an event has many categories, each with many quests.
- A player joins many events through one enrollment per event; an enrollment has many completions
  and many ledger entries.
- A completion belongs to exactly one enrollment and one quest.
- A reward has many redemptions; a redemption belongs to one enrollment.
- XP, items, achievements and Event Passport stamps (a stamp card's own stamps are
  `passport_stamp`, T-304b) belong to the **player**, not the enrollment, so
  they follow the player across events (ADR-044).
- Staff users belong to organizers through memberships; operators are players with an assignment.

## Indexes and keys

Derived from the primary flows:
- `quest_completion`: unique (enrollment_id, quest_id) and unique (idempotency_key); index
  (quest_id, created_at) for the dashboard.
- `ledger_entry`: index (enrollment_id, id) to sum a player; (event_id, created_at) for reports.
- `enrollment`: unique (event_id, player_id); index (event_id, score desc) as the fallback ranking
  when the cache is rebuilding.
- `player`: unique (username), unique (phone_e164), unique (email); trigram index for admin search.
- `event`: unique (join_code); index (organizer_id, status).
- `redemption`: index (reward_id, status), (reserved_until) for the expiry job.
- `push_send`: index (target, priority, notice_id, id) and (expires_at) where queued, for the claim and settle (T-501).
- Every tenant table: index starting with `organizer_id` or `event_id`, and a row-level-security
  policy on the same key.

## Sensitive data

| Data | Why collected | Protection | Retention | Who may read |
|---|---|---|---|---|
| Phone, email | Sign-in, prize contact, consented messages | Encrypted at rest by the managed database; column access limited to the identity module; never in logs or push text | Until deletion; Q-075 | Player; support/admin (read-only, logged, ADR-094) |
| Birth year | Age gate (13+), and whether marketing may be offered (full legal capacity, ADR-317) | Same | Until deletion | Player; admin |
| City, interests | Optional personalization: "For you" and, for opted-in players, targeted promotions (`player_preference`, T-407) | No public, organizer or console read; ids only to the promotional audience door | Until deletion | Player |
| Marketing consent | Proof of each opt-in and opt-out per channel: date, method, wording version (`marketing_consent`, T-407; PDPL IR Art. 11) | Append-only; no contact stored; admin reads are audited | Until deletion (Q-289) | Player; admin (read-only, logged) |
| Invitations received | Which Questify invitation a player was sent and whether they opened it and joined (`invitation_recipient`, T-409) | Never shown to an organizer (rounded daily counts only); no contact or text stored | 90 days after the campaign finished, or until deletion | Player (not shown); admin sees counts only |
| Join answers | Organizer's disclosed fields (PD-17) | Visible only to that organizer's team; listed on the join card | Event data retention (Q-075); deleted with the account | Organizer team of that event |
| Guest lists | Who may join a private event, and whom a tag names (`event_guest`) | Shown masked to that organizer's team; an exact contact can be looked up, 30 an hour | 30 days after the event ended (`guestListDays`, 1 to 180, ADR-859); a deleted account leaves every list | Organizer team of that event |
| The permanent record (T-410, FR-751) | What a player keeps after an event: score, `final_rank`, `souvenir_receipt`, `player_item`, XP and achievements | Untouched by the shop's close; erasure still applies (`erase_rows`) | **Kept: the future event-data retention (Q-075) must exclude them** | The player; the passport's public view (ADR-276) |
| Location readings | Check-ins and fair-play flags, read only while the app is open (ADR-072) | Never stored as a point: rounded venue distance, accuracy and mocked mark in `completion_position` (no API role reads it; T-303b, ADR-206); no tracking history; never in logs | Event data (Q-075, Q-171); deleted with the account | The event's team, as flag lines only |
| Meetings | Meet-someone quests (FR-212, FR-213) | `meeting` and `meet_pass` have no grant and no policy; a code is kept only as a hash; the scanner sees the other's username and avatar, never their id | Event data (Q-075, Q-175); deleted with either account | Nobody through the API (no team read exists) |
| Mini-game rounds | Mini-game quests (FR-1805 to FR-1809) | `game_round` has no grant and no policy; the inputs are never stored; the replay's reason reaches only the event's team, as flag lines | Event data (Q-075); deleted with the account | The player (their own sheet); the event's team as flag lines |
| Photos, free text | Photo and text quests | Private storage, signed URLs; PD-29 report and unpublish | Event retention; Q-075 | Organizer team; reviewers |
| Password hashes | Staff sign-in | argon2id; never exported | Until account removal | Nobody |
| Uploaded prize codes | Digital prizes | Encrypted column, shown only at handover | Until used or event end | Prize desk at handover |
| Login codes | One-time sign-in | Stored hashed; 5-minute expiry; attempt limit | Minutes | Nobody |
| Device and push tokens | Notifications (`push_device`, T-501), device-integrity flags later | One row per sign-in; pushes stop at sign-out at once, the row is removed within minutes (settle); never in a log, an error or an answer; sent only to Apple or Google with the message (data abroad: the token and the fixed text) | Until sign-out, 60 days unseen, 7 days after an invalid mark, or deletion | System |
| Notification center | Every message a player received (`notification`, T-501): ids and the frozen public names only, never a person, an amount or an answer | Read only by the player; erased with the account | 180 days | Player |
| Audit logs | Accountability (NFR-019) | Append-only; on deletion the player's entries are anonymized | Q-075 | Admin |
| Deletion fingerprint | Keep bans after deletion (ADR-084) | One-way hash only | Q-075; counsel Q-051 | System |

## Announcements (T-502, migration 0081; ADR-358)

announcement: UUID id, organizer/event composite FK (cascade with event), bilingual title/full body/cut body,
status (scheduled/sent/cancelled/skipped), send_at, SHA-256 press unique per event, rehearsal, notice_id,
skip_reason, created_by/at, sent_at, cancelled_at. CHECKs bind state/timestamps; a trigger freezes draft, identity,
author and send-time fields and permits a terminal transition only once. notice_id has no FK so notice retention
can purge it; then the dashboard count is null. Indexes: event/send_at/id and scheduled-only due. No direct API or
PUBLIC rights; forced RLS/no public policy. Only five granted definers: announcement_send/cancel/list/preview and
member_announcements. Helpers and push_due_announcement are ungranted; push_due stays system-only. Audit names ids
and state, never text. One event-class announcement kind, announcements topic, active membership, 2 h TTL, refs with
announcement id; params freeze event name/title/cut body in both languages. Existing fan-out writes notification and
push_send. Muting keeps center rows, suppresses push. No contacts or channel table added. History is event data under
Q-075; erasing a player removes their existing push-store rows, not organizer copy. Exact grants/audience/channels
are covered by database, HTTP, outsider and cross-tenant inventories.

Review-84 correction (2026-10-29): send takes the event announcement advisory lock, then the event row FOR SHARE,
then reauthorizes/rereads before replay or lifecycle checks; the event lock lasts through notice/state commit.
Due-send takes event FOR SHARE before announcement FOR UPDATE SKIP LOCKED and rechecks scheduled state after locking;
cancel takes only the announcement row. Lifecycle updates cannot commit between the check and notice write.
Dashboard pending schedules use a separate (send_at, id) ascending keyset cursor: 30 rows plus one DB lookahead,
never an unbounded list. History excludes scheduled rows and remains bounded to the latest 30 rows.

### T-503: the top-10 rank push and the organizer alerts (built, migration 0082, ADR-362, ADR-363)

`rank_top_snapshot(event_id PK, FK event cascade, enrollment_ids uuid[≤10], rehearsal_erased_at, taken_at)`: one row per live
event, ids only; written and read by `rank_push_diff` and `rank_push_events` (system seat only, PN403). Two personal kinds,
`rank_top_ten` and `rank_top_ten_exit` (topic `rank`, active membership, 5 minutes). `organizer_alert_switch(organizer_id,
staff_user_id, alert_type, enabled)`: PK on all three, FK to `organizer_member` cascade (a removed member's switches go; a member
invited again starts ON); read and set only by `own_alert_switches` and `set_own_alert_switches` (AL404 for anyone but the calling
member, AL422 for a body that is not the seven booleans). `organizer_alert`: the outbox, ids only (organizer, event, staff user,
type, once-only key, state queued|sending|sent|skipped|failed|uncertain, code, lease, timestamps), no FK to the member or account,
composite FK to the event (cascade); written by `alert_enqueue` from four triggers (event activation, event_limit_alert, reward
low crossing, `console.ticket_read` audit rows) and the flag scan, which writes one row per member, event and 15-minute window of `raised_at`, newest first (0167); moved only by the system-only `alert_claim`, `alert_ack`,
`alert_settle`. Forced RLS and no grant on all three tables; every function closed to PUBLIC, only the eight doors granted to
the API role.

### T-609: the claim, the quest-item stock source and the usage doors (migration 0104; no table)

`alert_claim` (restated, same arguments and result) first skips the unsendable rows among the 500 oldest queued ones, each with its
reason (`staff`, `member`, `scope`, `switch`), then leases up to `size` rows that pass `alert_skip_reason` wherever they lie in the queue,
so an empty answer means no sendable row is waiting (0082 picked the first rows and checked them after, so a batch of rows to skip
ended the sender's run). `alert_on_item_low` (AFTER UPDATE OF `stock_total`, `units_out`, `status` on `quest_item`, with the reward
rule in its WHEN clause: a crossing into at most max(1, 10% of the total, rounded up) left with a total above 0; a live or ended event
only) calls `alert_enqueue` with type `stock_low` and the marker `item:{id}:{transaction}`. `usage_organizers()` and `usage_events(organizer)`
are read-only definer doors for a platform admin (`app_admin_id()`, US404 for anyone else and for an unknown organizer), granted to the
API's role alone: counts of events, players (enrollments not pending or declined and not rehearsal accounts), invitations sent
(`invitation_campaign.sent`) and alert emails sent (`organizer_alert` in state `sent`, kept 30 days). No counter table, no index, no write.


### Signed-in devices and fresh factors (T-810c, migration 0155)

- `player_sign_in_device`: one row per refresh family. `id` (what the app sees), `player_id`, `family` (unique),
  `platform` (`ios`|`android`|`web`, null until labelled; `web` from the web forwarder, migration 0188), `model` (1 to
  40 of `[A-Za-z0-9 ._()+-]`, from `expo-device`; always null on a `web` row, checked by the table),
  `signed_in_at` (the family's start), `reauth_at`, `ended_at`. Written only by definers; ended rows and rows whose
  family has no refresh row left go in `sweep_player_sign_in` (7 days after the end). Exported as `signedInDevices`
  (live ones; never the family), deleted by `erase_rows`.
- The sweep's indexes (0184): `player_refresh (least(revoked_at, used_at, expires_at))`,
  `player_refresh (replaced_by) WHERE replaced_by IS NOT NULL` (the foreign key's check on each deleted row),
  `player_session (least(revoked_at, expires_at))` (and its partial twin `WHERE refresh_family IS NULL`) and
  `player_sign_in_device (ended_at) WHERE ended_at IS NOT NULL`. `sweep_player_sign_in()` answers how many rows one batch
  removed (at most 500 families and 1,000 codes of each kind); the API repeats it within a 1 s budget.
- `player_reauth_challenge`: one live code per family (`family` unique), keyed hash only, 3 tries, 5 minutes; no
  contact column. Swept an hour after it expires, deleted with the family's end and by `erase_rows`.
- `staff_session.reauth_at`: written only by `confirm_staff_reauth`; the guard refuses moving it back.
- `staff_reauth_challenge`: one per session (`session_id` unique, cascades), keyed hash, 5 tries, 3 resends 60 seconds
  apart, 10 minutes.
- Every family end goes through `end_family` (ADR-717); `revoke_family` is gone. The API role keeps UPDATE on
  `staff_session` only for the looked-up token's row and has no INSERT (ADR-718).

## Agenda and sessions (T-505, migration 0086; ADR-373)

- `event_session(id, organizer_id, event_id, kind talk|workshop|activity, title_ar/en, description_ar/en, place_ar/en (a title in
  one language is enough), speakers text[] (at most 10), starts_at, ends_at (at most 24 h), access open|registration, seats NULL = no
  limit, closes_at NULL = the start, registration_open, walk_ins, reminder_minutes 1 to 1440 (default 15), quest_id (same event; ON DELETE
  SET NULL), points 0 to 100000 (T-505b, migration 0093; 0 = none), created_by/at, updated_at)`. A CHECK ties an open session to no
  seats, no closing time and no walk-ins. No price column exists (FR-1789).
- **Session points (T-505b, migration 0093, ADR-382).** The ledger kind `session` (CHECK `ledger_entry_session_shape`: `session_id`
  and `operator_id` set, actor `operator`, `score_delta > 0` and `balance_delta = score_delta`, no completion, quest, category,
  community step, redemption, boost or `reverses`; `ledger_entry_session_kinds`: only `session` and its `removal` name a session;
  FK `(session_id, event_id)` → `event_session` ON DELETE RESTRICT). UNIQUE `(session_id, enrollment_id) WHERE kind = 'session'`
  is the payment's key; `ledger_entry_session_idx (session_id)` serves the foreign key and the delete check. Paid by
  `session_check_in` with the attendance, at the value read under the session's share lock; never boosted, no XP, no streak day,
  not in community goals' points, outside every operator cap; removable (`remove_award` copies `session_id`). `bulk_award` gains
  `session_id` (FK ON DELETE SET NULL, never with `quest_id`): a bulk award to the session's attendees.
- `session_registration(id, organizer_id, event_id, session_id, enrollment_id ON DELETE CASCADE, player_id, created_at)`, unique per
  session and player. Cancelling deletes the row. It records the player, the session and the time only.
- `session_attendance(id, organizer_id, event_id, session_id, enrollment_id ON DELETE CASCADE, player_id, operator_id, walk_in,
  checked_in_at)`, unique per session and player.
- `session_message(id, organizer_id, event_id, session_id, frozen title/body in both languages, press (SHA-256 of the
  Idempotency-Key, unique per event), recipients, created_by/at)`: the replay and the rate limit of a message to registrants.
- Two notice kinds: `session_reminder` (personal, Reminders topic, 2 h) and `session_message` (personal, Announcements topic, 6 h).
- Forced RLS and no grant on all four tables; every function is closed to PUBLIC, and only thirteen doors are granted to the API
  role (`session_authorize`, `session_save`, `session_import`, `session_delete`, `session_list`, `session_registration_set`,
  `session_message`, `member_sessions`, `session_register`, `session_cancel`, `session_check_in`, `operator_sessions`, and
  `session_bulk_count` from 0093). The
  rehearsal wipe removes registrations and attendance through the enrollment's cascade; the player doors wipe first.


## Maps (T-506, migration 0087; ADR-374)

- `event_map(id, organizer_id, event_id, name_ar/en (60; one is enough), position 1 to 50 (dense), created_by/at, updated_at)`,
  composite FK to the event with ON DELETE CASCADE. At most 50 per event (the door counts under the event's map lock). The picture
  behind a map is T-506b (`image` columns), which needs the storage bucket of Q-149.
- `map_pin(id, organizer_id, event_id, map_id, kind section|booth|quest|amenity, amenity prayer|toilets|food|info|first_aid, name_ar/en
  (60), details_ar/en (500), x and y smallint 0 to 1000 (thousandths of the board's width and height from its top left), quest_id
  (same event; ON DELETE CASCADE), created_by/at, updated_at)`. `map_pin_shape` ties the fields to the kind: a quest pin has a quest and
  no name, details or amenity; a section or booth has a name and no quest or amenity; an amenity has its kind. A unique index gives a
  quest one pin in an event. At most 300 per map (the door counts).
- Forced RLS and no grant on both tables; every function is closed to PUBLIC, and only eight doors are granted to the API role
  (`map_authorize`, `map_list`, `map_save`, `map_delete`, `map_order`, `map_pin_save`, `map_pin_delete`, `member_maps`). The internals
  `map_team_item`, `map_pin_shown` (a quest pin is shown to a member only while they may list the quest: visible, shown, its category
  seen), `map_lock` and `map_event_for_write` have no grant. Nothing here is personal data and nothing needs erasure or the rehearsal wipe;
  "you are here" is computed from the caller's own `quest_completion` rows and stored nowhere.


## Sponsors (T-507, migration 0088; ADR-375)

- `sponsor(id, organizer_id, event_id, name_ar/en (60; one is enough), tier platinum|gold|silver|bronze|partner, booth (40), created_by/at,
  updated_at)`, composite FK to the event with ON DELETE CASCADE. At most 100 per event (the door counts under the event's sponsor lock).
  No contact, link or player column (FR-1304): a database test holds the column list. The logo and banner columns are T-507b (they need the
  storage bucket of Q-149).
- `sponsor_tag(id, organizer_id, event_id, sponsor_id, kind quest|category|reward|souvenir, quest_id, category_id, reward_id, souvenir_id,
  created_by/at)`: same-event composite keys to the sponsor, the quest, the category, the reward and (migration 0143, T-507c) the
  souvenir rule `souvenir_rule (id, event_id)`, all ON DELETE CASCADE (an active or stopped rule is never deleted, so only a draft takes
  its tag); `sponsor_tag_shape` allows exactly the column of its kind; a unique index per kind gives an item one sponsor. The rule, its
  frozen grant identity, the receipts and the recipients' provenance are untouched. `souvenir_presented_by(rule)` (internal, no grant)
  gives `{name, tier}` to `own_locker` (`presented_by`) and `event_recap` (`presentedBy`), the only two reads of a souvenir's sponsor;
  `sponsor_tag_shown` answers false for it, so `member_sponsors` never lists it; `event_copy_extras` skips it; `analytics_sponsor`
  lists the sponsor's non-draft souvenirs with the receipts count. The tag holds no player: no erasure step, no catalog entry.
- Forced RLS and no grant on both tables; every function is closed to PUBLIC, and only six doors are granted to the API role
  (`sponsor_authorize`, `sponsor_list`, `sponsor_save`, `sponsor_delete`, `sponsor_tag_set`, `member_sponsors`). The internals
  `sponsor_team_item`, `sponsor_team_list`, `sponsor_tag_target`, `sponsor_tier_rank`, `sponsor_tag_shown` (a member sees a tag only on a quest
  they may list, a category they see, or an active reward in their audience), `sponsor_lock` and `sponsor_event_for_write` have no grant.
  Nothing here is personal data and nothing needs erasure or the rehearsal wipe. Audits `sponsor.save`, `sponsor.delete` and `sponsor.tag`
  carry ids and the tier, never a name.


## Quest ratings and the speaker's survey link (T-508, migration 0089; ADR-376)

- `quest_rating(organizer_id, event_id, quest_id, enrollment_id, thumb up|down|skip, created_at, updated_at)`, primary key `(enrollment_id, quest_id)`,
  composite FKs to the event, the enrollment and the quest, all ON DELETE CASCADE. **Personal data**: it goes with the enrollment (a deleted account,
  the rehearsal wipe) and with its quest. Only `rate_quest` writes it (the caller's own active enrollment, a completion of that quest, the event's
  `config.features.questRatings` true) and only the caller's own row, or the team's counts, are ever read.
- `survey_share(organizer_id, event_id, quest_id PK, token_hash (64 hex, unique), created_by, created_at)`, composite FKs to the event and the quest with
  ON DELETE CASCADE. Only the SHA-256 of the 256-bit token is stored; a new link replaces the row's hash.
- Forced RLS and no grant on both tables. Doors granted to the API role: `rate_quest`, `member_quest_rating`, `quest_rating_scores`, `survey_share_state`,
  `survey_share_save`, `survey_share_revoke` and `survey_shared_results` (the anonymous one, by hash). Internals with no grant: `quest_ratings_on`
  (true only for an explicit `true`), `rating_member` and `survey_results_core` (the body of `survey_summary`, which 0089 restates with the same answer).
  Audits `survey.share` and `survey.unshare` carry the quest id only, never the hash.

## The live control room (T-603, migration 0096; ADR-385)

- No table. One index on `quest_completion`: `quest_completion_event_recent_idx (event_id, created_at DESC, id DESC)`, which serves the
  feed (the newest rows of one event) and the active-in-15-minutes count without walking other events' completions.
- Three read-only doors, `SECURITY DEFINER`, `STABLE`, `search_path = public, pg_temp`, each opening with `award_event_of` (AN404 for another
  organizer's team, a player, no context, an unknown event, or an editor outside their event limit). PUBLIC holds no EXECUTE; the API role does.
  `control_feed(event, page)` (30 by default, 1 to 100): id, time, quest and its titles, method, username, avatar. No contact detail, install
  id or points. `control_counts(event)`: active members, active members with a completion in the last 15 minutes, active rewards at or under
  the stock-low line (`greatest(1, ceil(10% of stock_total))`, migration 0082), open event-queue tickets plus pending submissions, open flags.
  `control_done(event)`: per quest, the players with a first completion (`occurrence = 1`); the one read that walks them all, so the API keeps
  its answer 30 seconds per event.

## The owner's Inbox (T-616, migration 0110; ADR-401)

- No table. Two partial indexes: `ticket_event_open_idx (event_id, queue, kind) WHERE status = 'open'` (every ticket count of an event is one
  index-only walk of its open requests, in either queue) and `flag_event_open_idx (event_id) WHERE status = 'open'`.
- One read-only door, `event_inbox(event)`, `SECURITY DEFINER`, `STABLE`, `search_path = public, pg_temp`, opening with `award_event_of` (AN404 for
  another organizer's team, a player, no context, an unknown event, or an editor outside their event limit). PUBLIC holds no EXECUTE; the API role
  does. It returns jsonb of counts only: open event-queue tickets by kind (`question`, `problem`, `prize`, `report_player`), open tickets in the
  Questify queue (`withQuestify`), pending non-rehearsal enrollments (`joinRequests.pending`) and `joinRequests.private` (`event.access = 'private'`),
  pending submissions, open flags. Measured on a 50,000-player event: 13 to 17 ms warm, every count an index scan.

## Operator activity and the staff briefing (T-617, migration 0111; ADR-402)

- **No activity store.** `operator_activity(event, recent)` reads the ledger's operator entries (`operator_id`), the operator's reviewed submissions and answered tickets. `SECURITY DEFINER`,
  `STABLE`, `search_path = public, pg_temp`, opening with `award_event_of` (AN404); PUBLIC holds no EXECUTE. The internal helpers `operator_activity_rows`, `operator_activity_recent` and
  `operator_action_of` have no grant. Three partial indexes: `ledger_entry_operator_event_idx (event_id, operator_id, created_at DESC) INCLUDE (kind, quest_id) WHERE operator_id IS NOT NULL`,
  `submission_operator_reviewed_idx (event_id, reviewed_by_operator, reviewed_at DESC)` and `ticket_operator_answered_idx (event_id, answered_by_operator, closed_at DESC)`.
  Since 0246 each of the latest actions also carries the username of whom it was for (null once that account is deleted) and, for a hand-over or a cancel, the prize's names; the counts per operator still name nobody.
- **`reachable` (migration 0165; ADR-790).** `operator_activity` also answers `reachable`: the event's staff assignments whose player account is active, the set `staff_briefing_send` writes a notice for. The function was restated with the same arguments and grant (closed to PUBLIC); no table or column.
- **`staff_briefing`** (organizer_id, event_id, title_ar/en 1-60, body_ar/en 1-140, `press` the Idempotency-Key hash unique per event, `recipients` >= 1, created_by, created_at): the text as sent, the
  replay and the rate limit, and the dashboard's last five. Row-level security forced, no grant, written only by `staff_briefing_send` (owner and editor, `award_event_of`), which also writes one
  `staff_briefing` notice per current staff assignment whose player is active. Not copied by an event duplicate. No personal data of a player.
- **`notice_kind.membership`** gains `staff`: the recipient holds a staff assignment of the notice's event (asked at the fan-out and at the claim by `notice_membership_ok`). The kind
  `staff_briefing` is personal, priority 0, no topic, six hours.

## Go-live readiness (T-618, migration 0112; ADR-403)

- No table, no column, no index. `readiness_facts(event)` is internal (`STABLE`, `search_path = public, pg_temp`; PUBLIC and the API role hold no EXECUTE): one jsonb of flags and counts over rows other pages write, each lookup by `event_id` (event times and activation request; quests: total, playable (published, not paused, skipped or closed, and already open), operator-only (`verification = {my_qr}`), device-only (a non-empty `verification` within `{kiosk, screen_qr}`) and, of those, the ones with no active `paired_device` bound to the quest (`quest_id`) of the kind that serves it (a `kiosk` device for the `kiosk` method, a `station` device for `screen_qr`; a big screen serves no quest); active rewards: in stock (open and not closed), item, experience; the shop switch (`feature_enabled(event, 'shop')`); the desk place; staff assignments; non-revoked paired devices by kind (`stations`, `kiosks`, `bigScreens`); access, guest list and its size; rules text; the `bigScreen` entitlement and the event's switch; the rehearsal (`event_rehearsal.first_play_at`, or a rehearsal `quest` entry while the event is a draft or scheduled, through `ledger_entry_rehearsal_idx`); the accent; the guided setup's decided steps and finish).
- Two read-only definer doors: `event_readiness(event)` (opens with `award_event_of`: AN404 for another organizer's team, a player, no context, an unknown event or an editor outside their event limit) and `readiness_soon()` (opens with `app_admin_id()`: RD404 for everyone but an active platform admin; up to 100 draft or scheduled events with a start within 14 days and an end ahead, soonest first, with the organizer's name). PUBLIC holds no EXECUTE; the API role holds exactly these two. Counts and flags only: no player, name or text.

## Follow-ups batch (migration 0113; docs/FOLLOWUPS.md)

- Two partial indexes on `organizer_alert`: `organizer_alert_sent_organizer_idx (organizer_id) WHERE state = 'sent'` and `organizer_alert_sent_event_idx (event_id) WHERE state = 'sent'`, so the console usage view's `alertEmails` counts (0104) are index-only instead of a walk of the 30 days of the outbox.
- Three functions restated, same arguments, results and grants: `alert_claim` (leases sendable rows first, skips the unsendable among the oldest 500 only when the call leaves room), `rank_push_diff` (the rehearsal erase stamp is read after the new top ten; a member who left the ten and is no longer ranked gets no exit notice) and `operator_activity_rows` (reviews and answers: today's count is a range and the last time one seek on the existing partial indexes, not the operator's whole history).

### event_setup (T-605)
**Built (migration 0100; ADR-390):** `event_setup (event_id PK, organizer_id, current_step smallint 1 to 10, steps text of ten
letters n|d|s, finished_at, updated_by, updated_at)`: where an event's guided setup stands, one row made by the first save and
removed with its event. `steps` has one letter per step in order (not decided, done, skipped); no answer of the wizard is
stored, since each choice is saved where its page saves it. `updated_by` names the staff member without a foreign key.
Forced row-level security: an owner or editor of the organizer inside the editor's event limit reads and writes it (a
player's or an operator's context has no staff user and sees nothing); the API's role has column grants only (no DELETE),
PUBLIC none. Not copied when an event is duplicated.

## Analytics (T-607, migrations 0102, 0222, 0248 and 0273; ADR-392)

- No table, no column, no index. Three read-only definer doors, each behind `award_event_of` (AN404), PUBLIC revoked, granted to the API's
  role: `analytics_participation(event)`, `analytics_quests(event)`, `analytics_economy(event)`, each answering one `jsonb` of counts.
- Reads: `enrollment` of the event (joined = status not `pending` or `declined`; `joined_via` for the source; `joined_at` for the running
  count in the event's zone, by hour up to seven days (0273), by day up to 90, else by week), `quest_completion` by `enrollment_id` (the unique index) for active players, `event_streak_day` for returning
  players, the first-completion index `quest_completion_event_first_idx` (0096) for each quest, `enrollment.score` for earned points, and
  `reward` with `redemption` (`redemption_reward`, `redemption_reserved_event`) for the economy. The points record is never scanned; two
  small reads of `ledger_entry` remain: the event's removals through `ledger_note_event_idx` (a bulk award's notes are skipped; a completion
  whose award was removed does not count as active or toward a quest), and each standing redemption's own `redeem` entry through
  `ledger_entry_redeem_key` (its `-score_delta` is added back to earned, so a purchase made after the end, which took no score, adds nothing).
- Measured on one event of 50,000 players, 35,000 of them active, 525,000 completions, 1,000 removals and 50,000 bulk-award notes:
  participation 370 to 635 ms, quests 143 to 192 ms, economy 27 to 51 ms.
- 0222 adds a fourth door of the same kind, `analytics_activity(event)`: finished quests and their distinct players per hour (per day past
  seven days) in the event's zone, zeros included, the newest 400 steps, without the finishes whose award was removed. It walks the event's
  finishes through `quest_completion_event_recent_idx` (0096): 1.7 s for 600,000 of them on a loaded machine, about a tenth for 60,000.
- 0248: `analytics_activity` reads from one hour before its first step, because an hour that happens twice when clocks go back is one step
  with both; `analytics_authorize(event)` only asks `award_event_of`, so the API can check a caller and then give the answer it shares for 30 s.

## Exports, sponsor totals and the report (T-608, migration 0103; ADR-393)

- No table, no column; three indexes since 0182. Seven read-only definer doors, each behind `award_event_of` (AN404), PUBLIC revoked, granted to the API's
  role: `export_start(event, kind, sponsor, request)` (checks the seat and the sponsor, writes the `audit_log` entry `event.export` with
  the kind and the sponsor only, answers the event's names, zone and, for the players file, the join fields),
  `export_players(event, after_at, after_id, page_size)`,
  `export_completions(event, after_at, after_id, page_size)` (pages of up to 10,000 by `(created_at, id)` on
  `quest_completion_event_recent_idx`; marks a completion whose award the team removed, found through the event's `ledger_note` rows),
  `export_redemptions(event, after_at, after_id, page_size)` (shop rewards; no code),
  `export_submissions(event, after_at, after_id, page_size)` (the text is blank once `erased_at` is set; no reviewer reason), `export_surveys(event)` (`survey_results_core` per survey quest), and `analytics_sponsor(event, sponsor)` (exact
  counts of the items tagged to the sponsor through `sponsor_tag`; the API leaves out the counts under the floor of 5).
- Paged doors (FOLLOWUPS batch 30, migration 0182): players, redemptions and submissions read pages as completions do, by the
  table's own time and id (`enrollment.joined_at`, `redemption.created_at`, `submission.created_at`) after the `(time, id)` the
  last page ended on, the first after `'-infinity'`; each answers `{rows, next}`, `next` the last row's time (UTC, to the
  microsecond) and id (a uuid for players and redemptions, a number for completions and submissions), null on a page shorter than
  asked; the rows are 0103's. Indexes `enrollment_event_joined_idx (event_id, joined_at, id)`, `redemption_event_created_idx` and
  `submission_event_created_idx (event_id, created_at, id)`; the redemption one holds only reward redemptions (`WHERE reward_id IS
  NOT NULL`, migration 0183), the rows the file reads. 0182 also takes completions' `next.id` from the page's last row (0103
  took the page's largest id, which skipped rows of the last time when a later id had an earlier time).
- **The pages are not one snapshot.** Each call is its own transaction, so a file written from many pages can miss or repeat a row
  that changes during the walk. `enrollment.joined_at` is set again on a re-join, so a player who leaves and re-joins while the
  players file is being walked can appear twice: once as `left` (the earlier page) and once as `active` (the later one). A reader
  who needs one row per player keeps the row with the latest `joined_at`.
- No door selects `player_contact`, a phone number, an email address, a device id or a redemption code; the API checks every row
  against a strict schema before a file is written. Join answers are read from `join_answer` by field id.
- SQLSTATEs: `AN404` (event or sponsor not the caller's), `AX400` (unknown kind, a sponsor on a file that takes none, a page size out of 1 to 10,000).

## Prize reservation and the desk sale (T-612, migration 0107; ADR-397)

- `event.reservation_on boolean NOT NULL DEFAULT true` (column grant `UPDATE (reservation_on)` to the API's role, set through the shop
  settings; copied by `event_copy_settings`). Off: `reserve_reward` refuses an item or experience RS403 `reservation_off`; digital rewards
  are unchanged.
- `desk_sale` (an offer, never points): `id`, `organizer_id`, `event_id`, `enrollment_id`, `reward_id`, `operator_id` (player), `price`
  (>= 1, the price shown), `idempotency_key` (1 to 255, `UNIQUE (operator_id, idempotency_key)`), `status` `offered|accepted|declined|
  withdrawn|refused`, `refusal` (SQLSTATE and detail of a refused Pay, 5 to 40), `offer_until` (offer time plus 2 minutes),
  `redemption_id` (UNIQUE, RESTRICT), `created_at`, `ended_at`. Checks: `accepted` iff a redemption, `refused` iff a refusal, `offered` iff
  no `ended_at`. Composite FKs to event, enrollment and reward as `redemption` has. Indexes `desk_sale_open (enrollment_id) WHERE status =
  'offered'` and `desk_sale_reward (reward_id)`. RLS enabled and forced, no policy and no grant: the definers are the only doors. A live
  offer is `status = 'offered' AND offer_until > now()` (`desk_sale_live`); an expired one keeps `offered` and reads as `expired`.
- The spend body is shared: `spend_checks` (every gate of `reserve_reward`, in its order, plus `reservation_off` / DS409 `reservation_on`
  and the desk being open for a sale) and `spend_reward` (the redemption, `units_out`, the `redeem` row, `ranking_repair`, and for a sale
  `status = handed_over`, `ended_by = handover`, the operator and the `handover` row). A sale's redemption key is `desk:<sale id>`;
  `reserve_reward` refuses any client key starting with `desk:` (RK422).
- Doors (definer, PUBLIC revoked, the API's role only): `desk_sale_rewards`, `desk_offer_sale`, `desk_sale_state`, `withdraw_desk_sale`
  (operator, via the hand-over assignment and the verified My QR pair), `accept_desk_sale`, `decline_desk_sale`, `my_desk_handovers` (0271: what the caller was handed in the last day), `my_desk_sales`
  (player; 0167 adds the event's `currency` word, 0252 the `reward_id`). A replayed key past its 2 minutes answers `expired` (0167). `my_held_prizes` (0167): the caller's reserved
  redemptions in an event, soonest deadline first, no price, no code, no LIMIT. Restated: `reserve_reward`, `my_desk_watch`, `operator_desk` (gains `reservation_on`, `shop_on`), `event_shop` (gains
  `reservation_on`), `wipe_rehearsal` (deletes the accounts' sales before their redemptions), `erase_rows` (an erased operator's live
  offers end `withdrawn`; an erased player's sales are deleted), `event_copy_settings`.
- Lock order: assignment (FOR SHARE) -> enrollment -> reward -> desk_sale -> redemption. No event or quest lock.
- SQLSTATEs: `DS409` (`reservation_on`, `desk_busy`, `price_changed`), `DS410` (the offer ended: `declined`, `withdrawn`, `refused`,
  `expired`), `DS422` (`not_desk_reward`), RS403 `reservation_off` / `desk_closed`.

## Platform pages (T-709, migration 0117; ADR-415 to ADR-418)

- **No new table.** One partial index, `push_send_failed (finished_at) WHERE state IN ('failed', 'unknown')`, serves the
  health view's failed-in-24-hours count.
- **Five definer doors, all granted to the API role alone, all checking `app_admin_id()` through `console_admin()` (QE403):**
  `console_health()` and `console_numbers()` (STABLE; counts and flags; every unbounded count reads through `LIMIT 10001`),
  `console_admin_accounts(idle, max_age)` and `console_admin_sessions(account, idle, max_age)` (STABLE; QA404 for a non-admin
  account), and `admin_end_session(session, reason, request)` (VOLATILE; row lock on the session; SU400 for a reason outside
- **Console catalog editors (T-709b, migration 0119):** eight definer doors for the API's role alone, each starting with `console_admin()` (QE403): `admin_templates()` and `admin_template_save(key, doc, revert_of, request)`, `admin_achievements()` and `admin_achievement_save(id, doc, revert_of, request)` (the name only; a threshold is CA400), `admin_level_titles()` and `admin_level_titles_save(doc, revert_of, request)`, `admin_shop_items()` and `admin_shop_item_save(item, doc, revert_of, request)`. `revert_of` is the id of the audit entry a revert undoes (NULL for a save): the door locks the row, then `catalog_revert_doc` reads that entry's `before` and raises CA409 unless it is still the row's latest catalog entry, so a revert never puts an older state over another admin's change; a second admin making the same new template key gets CA409 too. A save locks the row, changes only that row, checks text through `catalog_text` (CA400) and writes one `audit_log` entry (`catalog.<kind>.update` or `.revert`, target `event_template`, `achievement`, `level_title` (id `all`); `gem_shop_item` in entries from before T-404c) holding the edited fields before and after; CA404 for an unknown row. The partial index `audit_log_catalog_idx` finds a row's latest entry, which is what a revert reads. No table, column or grant changed.
  10 to 300 characters; QA404 for a missing, ended or non-admin session; audit `staff.session.force_end`).
- `revoke-admin` (`setPlatformAdmin`) locks every admin row by id and refuses the last active admin.
- **The console's overview and the Admin log (migration 0220):** two more doors of the same kind (STABLE definer, API role
  alone, `console_admin()` first). `console_queues()` counts the six queues that are tables (activation and feature
  requests, invitations, reported items, flags, Questify's tickets) with the oldest time of each, by the same rows their
  pages list, and for the reported items the first `due_at` among the open ones (0249).
  `console_live()` answers the live events that are neither suspended nor the review demo's: how many, and the
  eight with most points entries in the last hour (counted up to 100,001) with their seats. Readiness, daily content and
  health come from their own doors. The partial index `audit_log_admin_idx (id DESC) WHERE actor_type = 'admin' OR
  support_grant_id IS NOT NULL` serves the log and the overview's last entries.

## Feature usage door (T-714, migration 0140; ADR-550 to ADR-553)

- **No new table.** `console_feature_usage(search, after, page_size, feature_keys)` (STABLE definer, API role alone, `console_admin()` first, QE403) answers for a page of organizers (name or slug prefix, keyset by lower(name) and id, 1 to 51: the route shows 50 and asks for one more, 0167) raw counts over each one's 200 latest events: events read and `more`, `organizer_feature_override` rows, `event.config.features` true and false by key, `event_entitlement` unlocks, and for 14 features the events with a row in the feature's table (`event_session`, `paired_device` kind screen and active, `boost`, `cheers_moment`, `community_goal`, `quest` flash / live poll / share / meet / game, `ticket`, `event_map`, `quest_rating`, active `reward`), each an `EXISTS` through an event-id index. No player, staff or contact is read.
- **Two indexes:** `quest_rating (event_id)` (the table had none by event) and the partial `quest (event_id, type) WHERE type IN ('share', 'meet', 'game')`. The layers are laid over the counts in TypeScript (`featureUsageOrganizer`).

## Legal versions and help articles (T-707, migration 0123; ADR-445 to ADR-447)

- **`legal_version`** (id, document, version, body_ar, body_en, note, published_by, published_at; unique (document, version);
  both texts or neither): every published version of the six legal documents. Closed to every role (RLS forced, no grant),
  append-only for every role (triggers refuse UPDATE, DELETE and TRUNCATE). Seeded with 0.1 of each (no text: the pages show the
  drafts in `docs/legal/`). The version in force is the latest by `legal_version_key` (three numbers). Reads: `legal_in_force()`
  and `legal_text(doc)` (public, the API's role); the internal `legal_in_force_rows()`. Doors: `admin_legal_list()` and
  `admin_legal_publish(doc, version, text_ar, text_en, note, request)` (QE403 for all but an active admin; LG400 for a bad value,
  and since 0224 for a text that still holds `{{` (detail `placeholder`); LG409 for a version not later than the one in force; an
  advisory lock per document; audit `legal.publish`).
- **Organizer re-acceptance:** `organizer_legal_missing(org)` lists the organizer documents in force that the organizer accepted an
  earlier version of and not this one (only to a member of that organizer); `accept_organizer_documents(org, documents)` records
  `organizer_acceptance` rows for the versions in force (QE403 unless the organizer's owner; LG412 for any other version; audit
  `organizer.legal.accept`). Players' acceptances are `player_acceptance` as before (migration 0017).
- **`help_article`** (id, position, question and answer in both languages, published, help_group, updated_at): a language is complete or
  empty and one is there. `help_group` (0248) is the topic: `question`, `problem`, `prize`, `report`, `app`, or null for none (CHECK). Closed to every role. `help_articles(with_group)` (public, published ones; the topic only when asked for, since 0251, so the
  release from before reads the answer too), `admin_help_articles()` and
  `admin_help_article_save(id, doc, revert_of, request)` (catalog audit `catalog.help.update` / `.revert`, CA400, CA404, CA409; since 0259
  also CA409 when `doc` carries an `updatedAt` that is not the article's, null for one not there yet).
- **`message_template`** (T-706, migration 0127; key, title and body in both languages, updated_at): four rows seeded with today's copy,
  `login_code_sms`, `promo_sms`, `promo_email`, `promo_push`. CHECKs keep `{optOutUrl}` in both bodies of `promo_sms` and `promo_email`,
  `{code}` in `login_code_sms`, and a title on email and push only. Closed to every role. `admin_message_templates()` and
  `admin_message_template_save(key, doc, revert_of, request)` (catalog audit `catalog.message_template.update` / `.revert`, CA400, CA404, CA409).
- **`support_contact`** (T-706, migration 0127; one row: whatsapp, phone, email, updated_at): international numbers and a plain email
  pattern in CHECKs. Closed to every role. `support_contact_public()` (public), `admin_support_contact()`,
  `admin_support_contact_save(doc, request)` (audit `catalog.support_contact.update`, CA400).
- **`group_push`** (T-706b, migration 0138; id, audience `event` or `promo`, event and organizer, city, interests, title and body in
  both languages, state `sending` or `done`, `cursor_player`, reach, notices, capped, created_by, created_at, finished_at): one
  row per push an admin sends to an event's players or to opted-in players. The audience, the text and the reach are frozen by a
  trigger and a finished row never changes (GP409); the row goes with its event. Closed to every role. `admin_group_push_preview(draft)`,
  `admin_group_push_send(draft, request)` (GP400, GP404, GP409, GP204, GP429, CA400; audit `group_push.send`) and
  `admin_group_push_list()`; `group_push_fan()` (system seat, PN403) writes a page of 500 opted-in players as `group_push_promo`
  notices through `marketing_audience`. Two `notice_kind` rows: `group_push_event` (event class, topic `announcements`) and
  `group_push_promo` (promo class). `promo_push_free(player)` is the weekly cap shared with `invitation_candidates`;
  `notice_status_ok` reaches an event push's real members of a scheduled, live or ended event.

## Console foundation (T-701, migration 0114; ADR-405 to ADR-409)

- **`organizer`**: `suspended_at`, `suspended_by` (staff), `suspension_reason` (10 to 300); CHECK `status = 'paused'` if
  and only if `suspended_at` is set. The API role holds only SELECT on the table now (definers write it).
- **`event`**: `suspended_at`, `suspended_by`, `suspension_reason` (no API write grant); `event_suspended(id)` is true
  when the event or its organizer is suspended; `suspended_ids()` lists them.
- **`support_grant`** (new; forced row-level security, no grant): `id, admin_id, organizer_id, event_id, reason,
  opened_at, expires_at (= opened_at + 15 minutes, CHECK), closed_at, closed_by, close_kind (admin|revoked|expired)`;
  one live grant per admin and event (partial unique index); foreign key to `event (id, organizer_id)`. T-712
  (migration 0135) adds `kind text NOT NULL CHECK (kind IN ('view','edit'))`, no default: a `view` grant opens the
  organizer only in a read-only transaction. `audit_log_support_view_idx (target_id, at) WHERE action =
  'support.viewed'` serves the read log's one-a-minute check.
- **`audit_log.support_grant_id`**: set only by the `audit_a_stamp_support` trigger (never by a writer).
- **Triggers:** `ledger_suspension_guard` (BEFORE INSERT on `ledger_entry`, by kind), `enrollment_suspension_guard`
  (BEFORE INSERT or UPDATE OF status on `enrollment`).

## Legal data requests (T-708, migration 0129; ADR-480 to ADR-485)

No new table. The export is built by `player_data_export(target)` from the tables at the moment it is asked for (helpers
`data_export_account`, `data_export_events` with `data_export_event_play` and `data_export_event_more`,
`data_export_questify`, `data_export_support`; all internal) and never stored. Doors: `own_data_export(request)` (the
player; 3 of their own in 24 hours, counted from `audit_log` under a lock on the player row), `console_player_export`,
`admin_erase_player` and `console_player_pending` (admins), `reapply_erasure` (owner only, after a restore).
`erase_player` keeps its signature; its body is `erase_account(me, key, forfeit, challenge)`, shared by the self, admin
and re-apply paths. The admin and re-apply paths lock the player's deletion challenges (by id) before the player, the
order `erase_player` takes.

- **The tombstone is final:** `player_tombstone_final` (BEFORE UPDATE OR DELETE, ENABLE ALWAYS) refuses any change to a
  row whose status is `deleted`, and its deletion, for every role and in replica mode.
- **Index:** `audit_log_data_request_idx (target_id, at) WHERE action IN ('player.data_export', 'player.delete')`.
- **Device checks (migration 0201, T-812, Q-780):** `player_data_export` restated with a top-level `deviceChecks` section
  after the support sections: `[{platform, result (passed|failed), reasons, checkedAt}]` for every `device_check` row
  whose `player_id` is the account, oldest first; never the install id or another account's check. No new function or
  grant.
- **Notice kind:** `data_exported` (personal, fixed text, opens the center).
- **The record of requests** is the audit log: `player.data_export` and `player.delete` with `source` (`player`,
  `admin`, `reapply`), and for an admin the reason code and the case reference. `console_player_record` answers them as
  `legalRequests` on an account and on a tombstone.

### Personal data catalog

`apps/api/test/db/personal-data-catalog.ts` is the closed list of where a player's data lives: every table reached from
`player` through foreign keys (at any depth), the tables of FK-less player links (`notice`, `notification`,
`invitation_recipient`, `questify_streak_day`, `xp_board`, `rank_top_snapshot.enrollment_ids`, the operator columns
`ledger_entry.operator_id`, `manual_award_key.operator_id`, `submission.reviewed_by_operator`), and `audit_log`,
`player_login_challenge`, `erased_mark` and `staff_user` by name; each with its export section or why it is left out,
and what erasure does (delete, clear, keep). Every FK-less `uuid`, `uuid[]` and `jsonb` column of the schema is
classified as a link, the player's own data, or not a player (`NOT_PLAYER`, with a reason). Stores outside the tables:
the Redis ranking copy (rebuilt from the ledger, `ranking_repair` drops an erased player), the idempotency store
(forgotten after every erasure), the API log (ids only), the rate-limit buckets (keyed hashes that expire) and the push
providers (tokens deleted with `push_device`). The catalog test fails on a new unclassified table or column.

## Questify home layout (T-713, migration 0137; ADR-510 to ADR-514)

No new table: the layout is `platform_setting` key `questifyHome` = `{order: [block], hidden: [block], banner: [slide]}`, read by
the settings service with `features` and `tuning` and composed into `GET /v1/config` as `questifyHome: {blocks, banner}`. A
slide is `{title: {ar, en}, subtitle: {ar, en}, action: {type: "none"} | {type: "link", url}}`. Doors (definer, `questify_app`
only): `admin_home_layout()` and `admin_home_layout_save(doc, revert_of, request)`, both starting with `console_admin()` (QE403).
The save ensures the row, locks it, checks the document (CA400, the detail names the field), writes it and one
`catalog.home_layout.update` or `.revert` audit entry (target `platform_setting`, id `questify_home`) with the layout before and
after; nothing is written when nothing changed; a revert reads the latest entry's `before` under the lock (CA409 when
stale). Internal helpers (no grant): `questify_home_blocks()` (the block list and the protected ones, compared with the shared
package by a test), `questify_home_default()`, `questify_home_repaired()`, `questify_home_in_force()`, `questify_home_checked()`,
`home_slide_checked()`, `home_text_checked()`, `home_only_keys()`.

## Player intro cards (T-802b, migration 0145; ADR-610)

No new table or column (so nothing for the personal-data catalog): the order and visibility of the player intro's cards are
`platform_setting` key `playerIntro` = `{order: [card], hidden: [card]}` over `join`, `quests`, `points`, `prizes`, read by the
settings service with the other keys and composed into `GET /v1/config` as `playerIntro: {cards}`. Doors (definer,
`questify_app` only): `admin_player_intro()` and `admin_player_intro_save(doc, revert_of, request)`, both starting with
`console_admin()` (QE403). The save ensures the row, locks it, checks the document (CA400, the detail names the field: `layout`,
`order`, `hidden`; at least one card must stay shown), writes it and one `catalog.player_intro.update` or `.revert` audit entry
(target `platform_setting`, id `player_intro`) with the layout before and after; nothing is written when nothing changed; a revert
reads the latest entry's `before` under the lock (CA409 when stale). Internal helpers (no grant): `player_intro_cards()` (the card
list, compared with the shared package by a test), `player_intro_default()`, `player_intro_repaired()`,
`player_intro_in_force()`, `player_intro_checked()`; `home_only_keys()` is shared with Questify home's door.

## Follow-ups batch (migration 0160; ADR-735 to ADR-741)

- `rank_top_snapshot.enrollment_ids` may be NULL: a live event whose diff failed before it had a baseline. `rank_push_failed(event)`
  (system seat, PN403) stamps a failed event's snapshot `taken_at = now()` (ids kept) or writes that empty row, so the next tick reads it
  last; `rank_push_diff` treats a row with no ids as no baseline.
- `group_push.fan_failures` (0 to 1000) and `retry_after`: a page that fails is counted and waits 1, 4, 16 minutes and at most an hour;
  `group_push_fan()` skips a send waiting out its back-off and answers `failed`, `code`, `retryAfter` and `parked` (third failure) for a
  failed page. Internal `group_push_page(g)` (0138's page) and `group_push_fan_failed(send, state)`, no grant.
- `cheers_purge(batch)` (granted to the API role, run by the lifecycle tick): deletes the cheers of the oldest moment that ended 3 days ago or
  more and still holds cheers, at most 5,000 a call (one event a call: its lowest ids locked in id order, then deleted by key; the
  function plans with `force_custom_plan`). The moment row stays.
- `streak_scan_quiet (day date PK, quiet_until timestamptz)`: no personal data; row-level security forced, no grant. `push_due_streak`
  (now PL/pgSQL) writes it after a pass that found nobody (quiet for an hour) and returns 0 until then; earlier days' rows go.
- Index `organizer_alert_event_recent_idx (event_id, created_at) WHERE event_id IS NOT NULL`: the 6-hour low-stock cooldown's probe in
  `alert_on_reward_low` and `alert_on_item_low` (same reward or item, by its dedupe prefix).
- `request_feature` checks the organizer and owner on an unlocked read, then locks the event `FOR SHARE`; the admin's unlock takes it
  `FOR NO KEY UPDATE` first. `event_copy_setup` refuses a transaction
  below REPEATABLE READ (ED500 `needs_repeatable_read`). `manual_awards` also answers the `adjust` lines of the event's past points
  changes, one per completion whose points moved (no reason, the staff member who changed the quest); `balanceDelta` shows
  a line that moved only the balance.

## Device integrity (T-812, migration 0198; ADR-833 to ADR-835)

- `device_check (install_id uuid PK, platform ios|android, verdict passed|failed, reasons text[] (short codes, at most 8,
  empty exactly when passed), player_id → player (the account that sent it last), checked_at)`: the latest verdict per
  app install. `app_attest_key (key_id bytea(32) PK, install_id, player_id → player, public_key (SPKI DER), sign_count
  0..2^32-1, development, created_at, used_at)`: an attested App Attest key and its counter. Both: RLS forced, no policy,
  no grant; erased by the `player_forget_device_checks` trigger when the sending account becomes a tombstone. The data
  export lists the account's checks as `deviceChecks` (migration 0201, Q-780); the App Attest keys stay out.
- `flag.kind` takes `device_integrity` (with `device_id`, the install; `flag_device_kind` now pairs `device_id` with both
  `shared_device` and `device_integrity`; `flag_integrity_once` one case per account and install, evidence
  `{platform, reasons, checkedAt}`, refreshed while open). Raised by `record_device_check` for the install's accounts (not
  removed) that scanned in a live event, and by the `quest_completion_integrity_flag` trigger (`WHEN device_id IS NOT
  NULL`, one primary-key read) for a later scan, not for a manual or system-paid completion. `flag_detail` restated from
  0114 with the evidence as one line.
- Doors (granted to `questify_app`, active player seat via `push_player`, PN401 otherwise): `record_device_check(install,
  platform, passed, reasons)` (DI400 without an install), `app_attest_key_add`, `app_attest_key_for` (locks the key's row
  for the assertion), `app_attest_key_count` (only forward). Internal: `integrity_evidence`, `raise_integrity_flag`,
  `raise_integrity_on_completion`, `forget_device_checks`.

## Access records, limited members and guest lists (migrations 0240 and 0241; ADR-859)

No new table or column.

- `support_view_log` takes both kinds of grant, `view` and `edit`, and beside a GET or HEAD the bulk award's preview (`POST
  /events/:eventId/bulk-awards/preview`), the one read that needs a body.
- `manual_awards` reads the staff member through `staff_shown`: points given under a support grant show `questify-support`.
- `organizer_member_scope_devices` (trigger, after an update of `organizer_member.event_scope`) runs the internal
  `revoke_devices_outside(organizer, member, scope)`. `team_claim_device` holds the caller's membership `FOR SHARE` first, so a claim
  and a removal or a new limit wait for each other and no device outlives its member's access.
- `operator_find_player` and `desk_find` take the request id as a fourth argument. A search by phone number writes one
  `operator.player_search` audit row (internal `operator_search_audit`): the assignment, and in `after` the operator's player id, `door`
  (`award` or `desk`), `by` (`phone`) and `found`. Never the number, nor whom it named. Since 0246 `operator_find_player` answers
  `full_name` by `staff_full_name`, as a scan does.
- `purge_guest_lists(batch)` (granted to the API role) deletes up to 10 000 entries a call of lists whose event ended `guest_list_days()`
  days ago or more, the longest ago first; a draft counts by its dates, and an event without dates keeps its list. `erase_rows` (restated
  from 0155) also deletes every guest entry that holds the account's phone number or email.
