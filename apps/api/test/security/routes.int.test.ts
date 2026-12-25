import { createHash, randomBytes } from "node:crypto";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  browserHeaders,
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/**
 * The outsider and cross-tenant suites on the HTTP routes (T-012). Every route must appear in ROUTES with how it
 * keeps one caller out of another's data; a new route fails the first test until that is decided and proven.
 */
const ROUTES: Readonly<Record<string, string>> = {
  "GET /v1/events/:eventId/announcements":
    "caller-bound active membership and rehearsal-only list through member_announcements (announcements)",
  "GET /v1/organizers/:organizerId/events/:eventId/announcements":
    "owner/editor, event limit rechecked by award_event_of (announcements)",
  "GET /v1/organizers/:organizerId/events/:eventId/announcements/preview":
    "owner/editor, event limit rechecked by award_event_of (announcements)",
  "POST /v1/organizers/:organizerId/events/:eventId/announcements":
    "owner/editor, event limit and rate limit in the door; Idempotency-Key, audited, text filtered (announcements)",
  "POST /v1/organizers/:organizerId/events/:eventId/announcements/:announcementId/cancel":
    "owner/editor, same-event row lock and state check; Idempotency-Key, audited (announcements)",
  "GET /v1/events/:eventId/sessions":
    "caller-bound active membership through member_sessions; the player sees only their own registration (sessions)",
  "POST /v1/events/:eventId/sessions/:sessionId/register":
    "caller-bound active membership, same-event session row lock and seat count; Idempotency-Key (sessions)",
  "POST /v1/events/:eventId/sessions/:sessionId/cancel":
    "caller-bound active membership, deletes only the caller's own registration; Idempotency-Key (sessions)",
  "GET /v1/operator/events/:eventId/sessions":
    "caller-bound operator assignment on the event with the scan_quests ability and no quest limit; lists only that event's sessions in the check-in window (sessions)",
  "POST /v1/operator/sessions/:sessionId/check-in":
    "caller-bound operator assignment on the session's event with the scan_quests ability and the scanned player's My QR version (sessions)",
  "GET /v1/organizers/:organizerId/events/:eventId/sessions":
    "owner/editor, event limit rechecked by award_event_of (sessions)",
  "POST /v1/organizers/:organizerId/events/:eventId/sessions":
    "owner/editor, event limit rechecked by award_event_of; Idempotency-Key, audited (sessions)",
  "PUT /v1/organizers/:organizerId/events/:eventId/sessions/:sessionId":
    "owner/editor, same-event row lock; Idempotency-Key, audited (sessions)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/sessions/:sessionId":
    "owner/editor, same-event row lock; Idempotency-Key, audited (sessions)",
  "PUT /v1/organizers/:organizerId/events/:eventId/sessions/:sessionId/registration":
    "owner/editor, same-event row lock and seat count; Idempotency-Key, audited (sessions)",
  "POST /v1/organizers/:organizerId/events/:eventId/sessions/import":
    "owner/editor, event limit; one transaction; Idempotency-Key, audited (sessions)",
  "POST /v1/organizers/:organizerId/events/:eventId/sessions/:sessionId/message":
    "owner/editor, same-event row lock, rate limit in the door; Idempotency-Key, audited, text filtered (sessions)",
  "GET /v1/events/:eventId/maps":
    'caller-bound active membership through member_maps; quest pins only for quests the caller may list, "you are here" from the caller\'s own completions (maps)',
  "GET /v1/organizers/:organizerId/events/:eventId/maps":
    "owner/editor, event limit rechecked by award_event_of (maps)",
  "POST /v1/organizers/:organizerId/events/:eventId/maps":
    "owner/editor, event limit rechecked by award_event_of, per-event write lock; Idempotency-Key, audited (maps)",
  "PUT /v1/organizers/:organizerId/events/:eventId/maps/order":
    "owner/editor, event limit, per-event write lock; Idempotency-Key, audited (maps)",
  "PUT /v1/organizers/:organizerId/events/:eventId/maps/:mapId":
    "owner/editor, same-event row, per-event write lock; Idempotency-Key, audited (maps)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/maps/:mapId":
    "owner/editor, same-event row, per-event write lock; Idempotency-Key, audited (maps)",
  "POST /v1/organizers/:organizerId/events/:eventId/maps/:mapId/pins":
    "owner/editor, same-event map and quest, per-event write lock; Idempotency-Key, audited (maps)",
  "PUT /v1/organizers/:organizerId/events/:eventId/maps/:mapId/pins/:pinId":
    "owner/editor, same-event map, pin and quest, per-event write lock; Idempotency-Key, audited (maps)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/maps/:mapId/pins/:pinId":
    "owner/editor, same-event map and pin, per-event write lock; Idempotency-Key, audited (maps)",
  "GET /v1/events/:eventId/sponsors":
    "caller-bound active membership through member_sponsors; tags only on quests, categories and rewards the caller may see, nothing about any player (sponsors)",
  "GET /v1/organizers/:organizerId/events/:eventId/sponsors":
    "owner/editor, event limit rechecked by award_event_of (sponsors)",
  "GET /v1/organizers/:organizerId/events/:eventId/cheers":
    "owner/editor, event limit rechecked by award_event_of; the add-on, both switches and whether a moment is live, no player (cheers database and HTTP suites)",
  "POST /v1/organizers/:organizerId/events/:eventId/cheers/start":
    "owner of that organizer only (an editor is CH403), event limit rechecked by award_event_of; Idempotency-Key, audited; replaces the event's moment and clears its cheers (cheers database and HTTP suites)",
  "POST /v1/organizers/:organizerId/events/:eventId/cheers/stop":
    "owner of that organizer only (an editor is CH403), event limit rechecked by award_event_of; Idempotency-Key, audited (cheers database and HTTP suites)",
  "GET /v1/organizers/:organizerId/events/:eventId/push-defaults":
    "owner/editor, event limit rechecked by award_event_of (another organizer's event is 404); the four topics, true when they start on, no player (push-topic-defaults, push/defaults)",
  "PUT /v1/organizers/:organizerId/events/:eventId/push-defaults":
    "owner/editor, event limit rechecked by award_event_of (another organizer's event is 404); changes only the topics named for that event, audited push.defaults; a player's own choice still wins (push-topic-defaults, push/defaults)",
  "PUT /v1/organizers/:organizerId/events/:eventId/features/shop":
    "owner of that organizer only (owner route, walked below); changes only the shop switch of that event (test/events/branding)",
  "PUT /v1/organizers/:organizerId/events/:eventId/features/polls":
    "owner of that organizer only (owner route, walked below); changes only the polls switch of that event (test/events/branding)",
  "PUT /v1/organizers/:organizerId/events/:eventId/features/maps":
    "owner of that organizer only (owner route, walked below); changes only the maps switch of that event (test/events/branding)",
  "PUT /v1/organizers/:organizerId/events/:eventId/features/agenda":
    "owner of that organizer only (owner route, walked below); changes only the agenda switch of that event (test/events/branding)",
  "GET /v1/organizers/:organizerId/events/:eventId/features":
    "owner/editor of that organizer (another organizer's event, even a public one, answers 404); the features the platform leaves on for this organizer with on, off or locked, each add-on's latest Ask Questify request (status and time only), no player (test/events/feature-layers)",
  "POST /v1/organizers/:organizerId/events/:eventId/feature-requests":
    "owner of that organizer only (owner route, walked below; RQ403 in request_feature for an editor, RQ404 for another organizer's event); records one Ask Questify request per event and add-on (ids, the key and times, no text), a repeat answers the open one; 409 already unlocked, 429 within 24 hours of a decline; 20 an hour per staff account; audited (test/events/feature-layers, test/db/feature-layers-points)",
  "PUT /v1/organizers/:organizerId/events/:eventId/branding":
    "a member of that organizer, an editor within their chosen events (the database applies the limit); another organizer's event answers 404; one accent from the curated list, nothing else is stored (test/events/branding)",
  "PUT /v1/organizers/:organizerId/events/:eventId/texts":
    "a member of that organizer, an editor within their chosen events (the database applies the limit); another organizer's event answers 404; only the approved bar labels are accepted, cleaned and bounded, with their value-carrying placeholders kept; legal and consent texts are refused whatever is sent (test/events/texts)",
  "PUT /v1/organizers/:organizerId/events/:eventId/layout":
    "a member of that organizer, an editor within their chosen events (the database applies the limit); another organizer's event answers 404; the bar and Home order, hidden set and the written content (plain text, bounded, https-only links) and the looks of the ranking, Quests and Rewards (every choice named, each one allowed), or an approved preset by name; Home, the scan button, Profile and the protected blocks cannot be hidden (test/events/layout)",
  "PUT /v1/organizers/:organizerId/events/:eventId/cheers":
    "owner of that organizer only (owner route, walked below); changes only the cheers switch of that event (test/cheers/routes)",
  "GET /v1/organizers/:organizerId/events/:eventId/quest-ratings":
    "owner/editor, event limit rechecked by award_event_of; counts per quest only, no player (ratings database and HTTP suites)",
  "PUT /v1/organizers/:organizerId/events/:eventId/quest-ratings":
    "owner of that organizer only (owner route, walked below); changes only the questRatings switch of that event (test/ratings/routes)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests/:questId/survey-share":
    "owner/editor, event limit rechecked by award_event_of; a survey quest of that event only; whether a link exists, never the link (ratings database and HTTP suites)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/survey-share":
    "owner/editor, event limit rechecked by award_event_of; a survey quest of that event only; the database keeps the hash of the token, replaces the quest's earlier link, audited; not idempotent on purpose (the token must not sit in the idempotency store)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/quests/:questId/survey-share":
    "owner/editor, event limit rechecked by award_event_of; a survey quest of that event only; the link stops at once, audited (ratings database and HTTP suites)",
  "POST /v1/organizers/:organizerId/events/:eventId/sponsors":
    "owner/editor, event limit rechecked by award_event_of, per-event write lock; Idempotency-Key, audited (sponsors)",
  "PUT /v1/organizers/:organizerId/events/:eventId/sponsor-tags":
    "owner/editor, same-event item and sponsor, per-event write lock; Idempotency-Key, audited (sponsors)",
  "PUT /v1/organizers/:organizerId/events/:eventId/sponsors/:sponsorId":
    "owner/editor, same-event row, per-event write lock; Idempotency-Key, audited (sponsors)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/sponsors/:sponsorId":
    "owner/editor, same-event row, per-event write lock; Idempotency-Key, audited (sponsors)",
  "GET /v1/me/locker": "caller-owned inventory through own_locker (profile-items)",
  "GET /v1/me/blocks":
    "the caller's own block list through own_blocks, bound to app_player_id; current usernames and avatars only (test/players/blocks, test/db/player-blocks)",
  "POST /v1/me/blocks":
    "the caller blocks a player by username through block_player, bound to app_player_id; unknown, erased and self answer 404; 500 at most under the caller's row lock; Idempotency-Key; 60 changes an hour per player (test/players/blocks, test/db/player-blocks)",
  "DELETE /v1/me/blocks/:username":
    "the caller unblocks through unblock_player, bound to app_player_id; the name is replaced in the access log (loggerOptions); Idempotency-Key; 60 changes an hour per player (test/players/blocks, src/app.test)",
  "POST /v1/me/locker/seen": "caller-owned acknowledgment only (profile-items)",
  "POST /v1/reports":
    "the caller reports through report_content, bound to app_player_id and an active account; only what the caller can see in an event they are an active member of, or an active player's username (RP404 otherwise, no oracle); the name in the body, never the URL; 10 an hour and 30 a day counted in the database; Idempotency-Key (test/console/moderation, test/db/content-reports)",
  "GET /v1/organizers/:organizerId/events/:eventId/content-holds":
    "a member reads its own organizer's held items through content_hold's policy (organizer and event scope); another organizer's event answers an empty list (test/console/moderation, test/security/cross-tenant)",
  "GET /v1/admin/reports":
    "active platform admins only (walked below); console_reports re-reads the admin; open targets grouped, audited with counts only; 120 a minute per admin (test/console/moderation, test/db/content-reports)",
  "GET /v1/admin/reports/:kind/:targetId":
    "active platform admins only (walked below); console_report re-reads the admin; reporters' usernames for the admin only, audited with ids only; 120 a minute per admin (test/console/moderation, test/db/content-reports)",
  "POST /v1/admin/reports/:kind/:targetId/resolve":
    "active platform admins only (walked below); admin_report_resolve re-reads the admin, an outcome from the list; closes every open report of the target; Idempotency-Key, audited (ids, outcome, count); 120 actions an hour per admin (test/console/moderation, test/db/content-reports)",
  "POST /v1/admin/holds":
    "active platform admins only (walked below); admin_unpublish re-reads the admin, a reason code and a note (HD400), the target locked so two admins make one hold; alerts the organizer with ids only; Idempotency-Key, audited with the event; 120 actions an hour per admin (test/console/moderation, test/db/content-reports)",
  "POST /v1/admin/holds/release":
    "active platform admins only (walked below); admin_republish re-reads the admin and a note; restores what was there; Idempotency-Key, audited with the event; 120 actions an hour per admin (test/console/moderation, test/db/content-reports)",
  "GET /v1/admin/flags":
    "active platform admins only (walked below); console_flags re-reads the admin; open flags grouped by event, read-only, audited with a count; 60 a minute per admin (test/console/moderation, test/db/content-reports)",
  "GET /v1/players/:username":
    "active-player public DTO allowlist, no account details; stamps of ended public events only (profile-items HTTP, event-passport)",
  "POST /v1/me/questify/sync":
    "writes only the calling player's earned tiers, Questify awards and their XP from their own facts (achievements, questify-quests, test/questify)",
  "GET /v1/me/achievements":
    "the calling player's own achievements through own_achievements, with the catalog's three counts (achievements, achievement-rewards)",
  "GET /v1/me/event-history":
    "the calling player's own memberships through own_events; another player's never show (event-passport)",
  "GET /v1/me/passport/:eventId/logo":
    "the logo of an event on the calling player's own passport through own_stamp_logo_key: the seats own_events lists, not while the event is suspended; every refusal is one 404 (event-passport, test/storage/image-routes)",
  "GET /v1/me/questify-quests":
    "the calling player's own progress and awards through own_questify_quests; the catalog has no tenant (questify-quests, test/questify)",
  "GET /v1/admin/questify":
    "active platform admins only (walked below); the platform-wide catalog, no personal data; the admin checked again (app_admin_id) (questify-quests, test/questify)",
  "GET /v1/admin/questify/seasons":
    "active platform admins only (walked below); read only; month counts, no personal data; the admin checked again in questify_seasons (questify-ranking)",
  "GET /v1/admin/questify/seasons/:month":
    "active platform admins only (walked below); read only; a season's top 10 with usernames, the same rows players saw; the admin checked again in questify_season_top (questify-ranking)",
  "GET /v1/admin/usage":
    "active platform admins only (walked below); read only; counts per organizer (events, players, invitations sent, alert emails), no personal data; the admin checked again in usage_organizers (test/db/usage, src/usage/routes.test)",
  "GET /v1/admin/usage/organizers/:organizerId":
    "active platform admins only (walked below); read only; counts per event of one organizer, no personal data; the admin checked again in usage_events, any unknown organizer the same 404 (test/db/usage, src/usage/routes.test)",
  "GET /v1/admin/translations":
    "active platform admins only (walked below); read only; the shipped texts and what was changed, no personal data (test/translations)",
  "PUT /v1/admin/translations/:key":
    "active platform admins only (walked below); one key of the platform-wide store, legal and consent wording refused; the policy checks the admin again (app_admin_id) and the change is audited with who, key, before and after (test/translations)",
  "GET /v1/admin/readiness":
    "active platform admins only (walked below); read only; up to 100 events starting within 14 days with their organizer and checklist counts, no personal data; the admin checked again in readiness_soon (RD404) (test/db/event-readiness, test/readiness/routes)",
  "GET /v1/questify/ranking":
    "Questify-wide, no tenant; caller-bound through questify_ranking (no player id taken); others shown by username, avatar, XP and level only; low places only to their own player (questify-ranking)",
  "POST /v1/admin/questify/campaigns":
    "active platform admins only (walked below); Idempotency-Key; the admin checked again in questify_campaign_save and audited with ids and field names (questify-quests)",
  "PUT /v1/admin/questify/campaigns/:campaignId":
    "active platform admins only (walked below); Idempotency-Key; the window rules and the admin checked in questify_campaign_save, audited (questify-quests)",
  "POST /v1/admin/questify/campaigns/:campaignId/publish":
    "active platform admins only (walked below); Idempotency-Key; only before the start, the admin checked again, audited (questify-quests)",
  "POST /v1/admin/questify/campaigns/:campaignId/retire":
    "active platform admins only (walked below); Idempotency-Key; the admin checked again, audited; awards stay (questify-quests)",
  "POST /v1/admin/questify/quests":
    "active platform admins only (walked below); Idempotency-Key; the caps and the admin checked in questify_quest_save, audited (questify-quests)",
  "PUT /v1/admin/questify/quests/:questId":
    "active platform admins only (walked below); Idempotency-Key; the freeze and the admin checked in questify_quest_save, audited (questify-quests)",
  "POST /v1/admin/questify/quests/:questId/retire":
    "active platform admins only (walked below); Idempotency-Key; the admin checked again, audited; awards stay (questify-quests)",
  "GET /v1/me/rewards":
    "the calling player's own level, the curve's items and the achievement items through own_level_rewards, bound to the caller and re-checked active (PI401); no parameter, no other player's data; only what the answer's schema names goes out (achievement-rewards, test/questify)",
  "GET /v1/me/daily":
    "the calling player's own games through own_daily; another player's play never shows, a right option only once the caller answered it, a word only once the caller finished it (test/security/daily-players, test/daily/routes)",
  "POST /v1/me/daily/challenge/answers":
    "writes only the calling player's own play through daily_answer_submit, bound to the caller and re-checked active; no player id taken; 30 a minute per player (test/security/daily-players, test/daily/routes)",
  "POST /v1/me/daily/word/guesses":
    "writes only the calling player's own play through daily_guess_submit, bound to the caller and re-checked active; no player id taken; 30 a minute per player (test/security/daily-players, test/daily/routes)",
  "GET /v1/me/marketing":
    "the calling player's own consent through own_marketing; another player's never shows (test/marketing/routes, test/db/marketing)",
  "PUT /v1/me/marketing":
    "sets only the calling player's own channels through set_marketing, bound to the caller and re-checked active; no player id taken; the wording version checked; 60 writes an hour (test/marketing/routes, test/db/marketing)",
  "GET /v1/me/preferences":
    "the calling player's own city and interests through own_preferences; never public, never an organizer's (test/marketing/routes, test/db/marketing)",
  "PUT /v1/me/preferences":
    "replaces only the calling player's own city and interests through set_preferences, bound to the caller; no player id taken; 60 writes an hour (test/marketing/routes, test/db/marketing)",
  "GET /v1/me/for-you":
    "the calling player's own recommendations through own_for_you: public listed events only, never one the caller is in, no other player's data (test/marketing/routes, test/db/marketing)",
  "GET /v1/interests": "no tenant data: the same seeded interest list for everyone",
  "POST /v1/public/marketing/opt-out":
    "names the player only inside a signed token (HMAC under the server's key): a forged or altered token answers 400 and touches nothing; turns a channel off only, never on; the same 204 for a known and an unknown player; 30 tries an hour per address (test/marketing/routes, src/marketing/opt-out)",
  "PUT /v1/me/push-device":
    "registers a device only for the request's own live sign-in (the bearer token's hash and the caller, re-checked active in push_device_register); a token held by another sign-in moves here; no player id taken; 20 an hour per player; the token never logged (push-store, push/routes)",
  "GET /v1/me/devices":
    "only the calling player's own live devices through player_devices, bound to the request's own access token; no family id, IP or install id leaves (test/db/signed-in-devices, test/players/devices)",
  "POST /v1/me/devices/:id/end":
    "ends only another device of the calling player through end_player_device, bound to the request's own access token and a fresh code; another player's device answers 404 and stays live (tested below, test/db/signed-in-devices)",
  "POST /v1/me/devices/end-others":
    "ends only the calling player's own other devices through end_other_player_devices after the fresh check in the database (test/db/signed-in-devices, test/players/devices)",
  "POST /v1/me/reauth/code":
    "sends a code only to the calling player's own contact, read in start_player_reauth; masked in the answer; the sign-in send windows and budget (test/players/devices)",
  "POST /v1/me/reauth/verify":
    "confirms only a code asked on this family, bound to the request's own access token; 3 tries; the failure windows (test/db/signed-in-devices, test/players/devices)",
  "POST /v1/me/device-integrity/challenge":
    "a challenge bound by HMAC to the calling player and the request's own X-Device-Id; no player id taken; nothing stored; 10 an hour per player (test/integrity/routes, src/integrity/codecs)",
  "POST /v1/me/device-integrity":
    "records a verdict only for the calling active player's own install (record_device_check on the player seat; a challenge of another player or install answers later and records nothing); an App Attest key is read and counted only for that install; the answer never says the verdict; 10 an hour per player; nothing personal logged (test/integrity/routes, test/db/device-integrity)",
  "DELETE /v1/me/push-device":
    "removes only the device of the request's own sign-in through push_device_remove; idempotent (push-store, push/routes)",
  "GET /v1/me/notifications":
    "the calling player's own center rows through own_notifications, rendered from fixed templates; another player's never show (push-store, cross-tenant, push/routes)",
  "POST /v1/me/notifications/read":
    "marks only the calling player's own rows through mark_notifications_read; another player's ids change nothing; an invitation row named by id counts the player's own invitation open once (push-store, cross-tenant, push/routes, invitation-push)",
  "GET /v1/me/push-topics":
    "the calling player's own four topics through own_push_topics, with the ones an event they are in started off; no player id taken (push-store, push-topic-defaults, push/routes)",
  "PUT /v1/me/push-topics":
    "changes only the calling player's own topics through set_push_topics (a topic set here is their own choice and beats an event's default); no player id taken (push-store, push-topic-defaults, push/routes)",
  "GET /v1/admin/invitation-campaigns":
    "active platform admins only (walked below); exact counts and organizer and event names, no player; the admin checked again (questify_admin) (test/invitations/routes, test/db/invitation-campaigns)",
  "GET /v1/admin/invitation-campaigns/:campaignId":
    "active platform admins only (walked below); exact counts, the audience estimate as a number, the event's names and the SMS and push messages rendered with placeholder tokens, never a player or a real token (test/invitations/routes, test/db/invitation-campaigns)",
  "POST /v1/admin/invitation-campaigns/:campaignId/approve":
    "active platform admins only (walked below); Idempotency-Key; the names the console showed must still be the event's (event_renamed), the name rule, channels this server can send; audited without counts (test/invitations/routes, test/db/invitation-campaigns)",
  "POST /v1/admin/invitation-campaigns/:campaignId/refuse":
    "active platform admins only (walked below); Idempotency-Key; requested only, a note; audited (test/invitations/routes, test/db/invitation-campaigns)",
  "POST /v1/admin/invitation-campaigns/:campaignId/cancel":
    "active platform admins only (walked below); Idempotency-Key; a note; queued rows cancelled, no row left stuck (test/invitations/routes, test/db/invitation-sending)",
  "POST /v1/public/invitation-open":
    "anonymous by design: the bearer token from the link's fragment names one recipient row, answered only with the public event card, never player data; its own bucket of 120 an hour per address counted before the token is read; the same 404 for unknown, purged and ended (test/invitations/routes, test/db/invitation-sending)",
  "POST /v1/public/survey-results":
    "anonymous by design: the bearer token from the link's fragment (sent in the body, never a path) names one survey quest, answered only with that quest's counts, averages and text answers that look like no contact detail, never a name; its own bucket of 120 an hour per address counted before the token is read; a replaced or stopped link answers 404 (test/ratings/routes, test/db/ratings-survey-results)",
  "GET /v1/admin/players/:playerId/marketing-consent":
    "active platform admins only (walked below); channels and dates, no contact; the admin checked again (questify_admin) and one audit row per read (test/marketing/routes, test/db/marketing)",
  "GET /v1/admin/daily":
    "active platform admins only (walked below); platform-wide content, finish counts only, no player; the admin checked again (questify_admin) (test/daily/routes, test/db/daily-content)",
  "GET /v1/admin/daily/questions":
    "active platform admins only (walked below); the platform-wide question bank, the admin checked again (test/daily/routes)",
  "POST /v1/admin/daily/questions":
    "active platform admins only (walked below); Idempotency-Key; the admin checked again in daily_question_save, audited with field names only (test/daily/routes, test/db/daily-content)",
  "PUT /v1/admin/daily/questions/:questionId":
    "active platform admins only (walked below); Idempotency-Key; frozen once its challenge started, the admin checked again, audited (test/daily/routes, test/db/daily-content)",
  "POST /v1/admin/daily/questions/:questionId/retire":
    "active platform admins only (walked below); Idempotency-Key; never while scheduled, the admin checked again, audited (test/daily/routes)",
  "PUT /v1/admin/daily/challenges/:day":
    "active platform admins only (walked below); Idempotency-Key; future period starts only, the admin checked again, audited (test/daily/routes, test/db/daily-content)",
  "DELETE /v1/admin/daily/challenges/:day":
    "active platform admins only (walked below); Idempotency-Key; future or stranded unplayed content only, audited (test/daily/routes, test/db/daily-content)",
  "PUT /v1/admin/daily/words/:language/:day":
    "active platform admins only (walked below); Idempotency-Key; future period starts only, replaced never updated, audited without the word (test/daily/routes, test/db/daily-word)",
  "DELETE /v1/admin/daily/words/:language/:day":
    "active platform admins only (walked below); Idempotency-Key; future or stranded unplayed content only, audited (test/daily/routes)",
  "GET /v1/admin/daily/word-list/:language":
    "active platform admins only (walked below); the platform-wide guess list (test/daily/routes)",
  "POST /v1/admin/daily/word-list/:language":
    "active platform admins only (walked below); Idempotency-Key; at most 20,000 words each way, audited with counts only (test/daily/routes, test/db/daily-content)",
  "PUT /v1/admin/daily/cadence":
    "active platform admins only (walked below); Idempotency-Key; from tomorrow only, the admin checked again, audited (test/daily/routes, test/db/daily-content)",
  "GET /v1/cities": "no tenant data: the same seeded city list for everyone",
  "GET /healthz": "no data: process liveness",
  "GET /readyz": "no data: database reachability",
  "GET /v1/media/*":
    "the link is the authorization (ADR-840): a 128-bit HMAC under MEDIA_URL_SECRET over the exact key and an expiry at most 305 s away, checked in constant time before any read; keys are signed only for what a seat-checked reader returned; every refusal (a path that is not exactly a key, another key, an old or too long link) is one 404; no person in the URL (storage/media-route.test, test/security/media-outsider)",
  "GET /v1/translations": "no tenant data: the same platform texts for everyone",
  "GET /v1/config": "another organizer's private event answers like a missing one (tested below)",
  "POST /v1/staff/auth/password":
    "sign-in step; answers the same for every account (test/auth/sign-in)",
  "POST /v1/staff/auth/code": "sign-in step; bound to its own challenge token (test/auth/sign-in)",
  "POST /v1/staff/auth/resend":
    "sign-in step; bound to its own challenge token (test/auth/sign-in)",
  "GET /v1/staff/me": "only the caller's own account and memberships (tested below)",
  "GET /v1/staff/sessions": "only the caller's own sessions (tested below)",
  "DELETE /v1/staff/sessions/:id":
    "another person's session answers 404 and stays live (tested below)",
  "POST /v1/staff/auth/sign-out": "ends only the caller's own session (tested below)",
  "POST /v1/staff/sessions/end-others":
    "ends only the caller's own other sessions through end_other_staff_sessions, bound to the request's own session token, after the fresh check in the database (test/db/signed-in-devices, test/auth/sessions)",
  "POST /v1/staff/reauth/code":
    "emails a code only to the caller's own address, bound to the request's own session token (test/auth/sessions)",
  "POST /v1/staff/reauth/verify":
    "confirms only a code asked on this session; 5 tries (test/db/signed-in-devices, test/auth/sessions)",
  "POST /v1/staff/auth/reset/request":
    "names no account: the same 202 for every email; the link goes only to the account's own mailbox (test/auth/password-reset)",
  "POST /v1/staff/auth/reset/confirm":
    "bound to the one link its secret token opens (test/auth/password-reset, test/db/password-reset)",
  "POST /v1/staff/auth/email-change/view":
    "bound to the one change its secret token opens; masked address only; 20 per address in 15 minutes (test/console/owner-email, test/db/owner-email-change)",
  "POST /v1/staff/auth/email-change/confirm":
    "bound to the one change its secret token opens; needs the emailed code and the account's password (or waits 24 hours), 5 tries; 20 per address in 15 minutes (test/console/owner-email, test/db/owner-email-change)",
  "POST /v1/staff/auth/email-change/stop":
    "bound to the one change its secret Stop token opens; stops it or alerts the team; 20 per address in 15 minutes (test/console/owner-email, test/db/owner-email-change)",
  "POST /v1/admin/organizers/:organizerId/owner-email":
    "active platform admins only (walked below); admin_owner_email_start re-reads the admin; owner only, never an admin or the caller; audited with ids only; 10 an hour per admin, 3 a day per account (test/console/owner-email, test/db/owner-email-change)",
  "POST /v1/admin/owner-email-changes/:changeId/resend":
    "active platform admins only (walked below); admin_owner_email_resend re-reads the admin; 3 resends a minute apart; 30 an hour per admin (test/console/owner-email, test/db/owner-email-change)",
  "POST /v1/admin/owner-email-changes/:changeId/cancel":
    "active platform admins only (walked below); admin_owner_email_cancel re-reads the admin; audited; 30 an hour per admin (test/console/owner-email, test/db/owner-email-change)",
  "GET /v1/admin/moderation-addresses":
    "active platform admins only (walked below); Questify's own role addresses (test/console/owner-email)",
  "PUT /v1/admin/moderation-addresses":
    "active platform admins only (walked below); admin_set_moderation_addresses re-reads the admin; audited before and after (test/console/owner-email, test/db/report-urgency)",
  "POST /v1/staff/auth/sign-up":
    "names no account: the same answer for a new and an existing email; only the mailbox owner reads the email (test/auth/sign-up)",
  "POST /v1/staff/auth/sign-up/code":
    "bound to its own pending sign-up token; creates only that sign-up's account (test/auth/sign-up)",
  "POST /v1/staff/auth/sign-up/resend":
    "bound to its own pending sign-up token (test/auth/sign-up)",
  "POST /v1/staff/organizers":
    "creates an organizer owned by the caller only; the database sets the owner from the session (test/auth/sign-up)",
  "POST /v1/staff/invites/inspect":
    "shows only the invite its secret token opens; the token's holder already proved the mailbox (test/organizers/team)",
  "POST /v1/staff/invites/accept":
    "the database accepts only for the account the invite was sent to, and an owner invite only on a session signed in or confirmed by a code in the last ten minutes (test/organizers/team, test/organizers/change-of-owner, test/db/organizer-team, test/db/change-of-owner)",
  "POST /v1/staff/invites/accept-new":
    "bound to its own invite token; creates only the invited email's account, then a normal sign-in code; an owner invite stays open and hands nothing over (test/organizers/team, test/organizers/change-of-owner)",
  "POST /v1/organizers/:organizerId/invites":
    "owner of that organizer only (owner route, walked below)",
  "POST /v1/organizers/:organizerId/ownership":
    "owner of that organizer only (owner route, walked below), on a fresh session: owner_invite reads the request's own session token (test/organizers/change-of-owner, test/db/change-of-owner)",
  "DELETE /v1/organizers/:organizerId/invites/:inviteId":
    "owner only; another organizer's invite id deletes nothing (404)",
  "PATCH /v1/organizers/:organizerId":
    "owner of that organizer only (owner route, walked below), asked again in organizer_rename for the organizer of the caller's own seat (QE403); changes only its name, five times a day at most, audited with both names; never by support and not while Questify has paused the organizer (test/organizers/team, test/console/organizers, test/security/cross-tenant)",
  "PATCH /v1/organizers/:organizerId/members/:staffUserId":
    "owner only; only this organizer's editors and events (test/organizers/team)",
  "DELETE /v1/organizers/:organizerId/members/:staffUserId":
    "owner only; only this organizer's editors, never the owner; somebody who once owned it only on a fresh session (test/organizers/team, test/organizers/change-of-owner, test/db/change-of-owner)",
  "DELETE /v1/organizers/:organizerId/members/me":
    "the caller leaves; the owner cannot (test/organizers/team)",
  "GET /v1/organizers/:organizerId/alerts/me":
    "the calling member only, of their own organizer: the route takes no member id and own_alert_switches acts on app_staff_user_id() (AL404 for anyone else); another organizer's member gets 404 (test/organizer-alerts/routes, test/db/organizer-alerts, cross-tenant)",
  "PUT /v1/organizers/:organizerId/alerts/me":
    "the calling member only, of their own organizer: no member id in the path or body (unknown keys refused), set_own_alert_switches acts on app_staff_user_id() and is audited with booleans only; an owner cannot set an editor's switches (test/organizer-alerts/routes, test/db/organizer-alerts, cross-tenant)",
  "GET /v1/organizers/:organizerId/members":
    "members of that organizer only: the membership is read from the database, a non-member gets 404 (tested below)",
  "GET /v1/organizers/:organizerId/events/:eventId/invitation-campaigns":
    "members in the event's scope through invitation_list (tenant and scope checked again, IV404 otherwise); rounded published counts only, parsed with the strict schema, never a player (test/invitations/routes, test/db/invitation-campaigns, cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/invitation-campaigns":
    "the owner only (403 owner_only, checked again in invitation_request); Idempotency-Key and a request key bound to the caller, organizer and path; the event in the tenant (IV404); audited without counts (test/invitations/routes, test/db/invitation-campaigns, cross-tenant)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/invitation-campaigns/:campaignId":
    "the owner only; the campaign must belong to the event in the tenant (IV404), requested or approved (test/invitations/routes, test/db/invitation-campaigns, cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/souvenirs":
    "active scoped owner/editor only; narrow SQL list (souvenirs)",
  "POST /v1/organizers/:organizerId/events/:eventId/souvenirs":
    "scoped event draft only; no recipient/source inputs (souvenirs)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/souvenirs/:souvenirId":
    "draft in the same authorized event only (souvenirs)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/souvenirs/:souvenirId":
    "draft in the same authorized event only (souvenirs)",
  "POST /v1/organizers/:organizerId/events/:eventId/souvenirs/:souvenirId/activate":
    "scoped event/rule; frozen audience, no arbitrary player (souvenirs)",
  "POST /v1/organizers/:organizerId/events/:eventId/souvenirs/:souvenirId/stop":
    "scoped event/rule; earned items remain (souvenirs)",
  "POST /v1/organizers/:organizerId/events/:eventId/souvenirs/process":
    "scoped event request; internal payer is system-only, final read reauthorizes (souvenirs)",
  "GET /v1/organizers/:organizerId/events":
    "members of that organizer only; a limited editor sees only their events (test/events/events)",
  "POST /v1/organizers/:organizerId/events":
    "members of that organizer only; the database sets nothing outside it; a limited editor cannot create; an optional template key fills the new event in the same transaction (test/events/events, test/events/templates)",
  "GET /v1/organizers/:organizerId/events/:eventId":
    "another organizer's event, or one outside an editor's limit, answers 404 (test/events/events)",
  "PATCH /v1/organizers/:organizerId/events/:eventId":
    "only this organizer's events within the caller's limit; status and organizer are not writable (test/events/events, test/db/event-lifecycle)",
  "DELETE /v1/organizers/:organizerId/events/:eventId":
    "only this organizer's drafts within the caller's limit (test/events/events, test/db/event-lifecycle)",
  "POST /v1/organizers/:organizerId/events/:eventId/duplicate":
    "owner/editor of that organizer; another organizer's event is 404, an editor limited to chosen events is scope_limited; Idempotency-Key; the copy takes setup only, never a player, a play row or a secret (test/events/events, test/db/event-duplicate)",
  "GET /v1/organizers/:organizerId/event-templates":
    "any member of that organizer; the picker's view of each template (names, quests' title, type and points, rewards' price), never a typed config or a description (test/events/templates, test/db/event-templates)",
  "POST /v1/organizers/:organizerId/events/:eventId/template":
    "owner/editor of that organizer within the editor's limit; only an empty draft takes a template (409 event_not_empty), another organizer's event is 404; Idempotency-Key; no player, point, code or secret (test/events/templates, test/db/event-templates)",
  "POST /v1/organizers/:organizerId/events/:eventId/end":
    "owner only (walked below); the database checks the owner again (test/events/events, test/db/event-lifecycle)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests":
    "members of that organizer within their event limit; another event answers 404 (test/quests/builder)",
  "POST /v1/organizers/:organizerId/events/:eventId/categories":
    "only into the path's event, which the caller may reach; the database sets the organizer (test/quests/builder, test/db/quest-builder)",
  "PUT /v1/organizers/:organizerId/events/:eventId/categories/order":
    "only the path's event's categories, as an exact set (test/quests/builder)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/categories/:categoryId":
    "a category of another event answers 404 (test/quests/builder)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/categories/:categoryId":
    "a category of another event answers 404; quests move only within the event (test/quests/builder)",
  "PUT /v1/organizers/:organizerId/events/:eventId/categories/:categoryId/quests/order":
    "a category of another event answers 404 (test/quests/builder)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests":
    "only into a category of the path's event (test/quests/builder, test/db/quest-builder)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/quests/:questId":
    "a quest of another event answers 404, so a live event's confirmation cannot be skipped (test/quests/builder)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/quests/:questId":
    "a quest of another event answers 404 (test/quests/builder)",
  "GET /v1/organizers/:organizerId/events/:eventId/codes":
    "members of that organizer within their event limit; another event answers 404 (test/quests/codes)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/qr/regenerate":
    "a quest of the path's event only; another event's quest answers 404 (test/quests/codes)",
  "POST /v1/organizers/:organizerId/events/:eventId/categories/:categoryId/reveal/regenerate":
    "a hidden category of the path's event only, under row-level security; another event's or a shown category answers 404 (test/reveal)",
  "GET /v1/organizers/:organizerId/events/:eventId/categories/:categoryId/hint":
    "members inside their event limit; a hidden category of the path's event only (AN404, QH422 in category_hint_preview); answers a count, names no one (test/reveal/hint, test/db/push-hint)",
  "POST /v1/organizers/:organizerId/events/:eventId/categories/:categoryId/hint":
    "members inside their event limit; Idempotency-Key; a hidden category of the path's event only (AN404, QH422 in send_category_hint); one notice per key, audited; the fan-out writes the reveal for the members it tells (test/reveal/hint, test/db/push-hint)",
  "POST /v1/organizers/:organizerId/events/:eventId/steps/:stepId/qr/regenerate":
    "a passport step of the path's event only, under row-level security; another event's step answers 404 (test/plays/passport)",
  "GET /v1/organizers/:organizerId/events/:eventId/rewards":
    "members of that organizer within their event limit, under row-level security; another organizer's event answers 404 (test/rewards/routes, test/rewards/rewards)",
  "POST /v1/organizers/:organizerId/events/:eventId/rewards":
    "only into the path's event, which the caller may reach; the database sets the organizer (test/rewards/routes, test/security/cross-tenant)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/rewards/:rewardId":
    "a reward of another event answers 404; units out are never the API's to write (test/rewards/routes, test/rewards/rewards)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/rewards/:rewardId":
    "a reward of another event answers 404; audited (test/rewards/routes)",
  "POST /v1/organizers/:organizerId/events/:eventId/rewards/:rewardId/codes":
    "a reward of another event answers 404; add_reward_codes checks the caller's organizer and events again; codes are sealed before the database and never audited (test/rewards/codes-routes, test/rewards/spend-and-codes)",
  "PUT /v1/organizers/:organizerId/events/:eventId/shop":
    "members of that organizer within their event limit; another organizer's event answers 404; the window rule on the database's clock and its guard (SW409); audited (test/rewards/routes, test/db/shop-window)",
  "GET /v1/events/:eventId/shop":
    "an active member of that event only, through event_shop, shop_rewards and my_redemptions bound to the session; anyone else 404 (test/rewards/routes, test/rewards/rewards)",
  "GET /v1/events/:eventId/held-prizes":
    "the bearer's own reserved prizes in an event they are an active member of, through event_shop and my_held_prizes bound to the session; not behind the shop switch; anyone else 404 (test/rewards/routes)",
  "GET /v1/organizers/:organizerId/events/:eventId/held-prizes":
    "members inside their event limit; a count of reserved prizes of active members under row-level security, no player named; another organizer's event answers 404 (test/rewards/routes)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/pause":
    "owners and editors inside their event limit; a quest of that event only, through set_quest_paused, which checks the organizer, the event limit and the phase itself (AN404, AQ404); audited (test/control/routes, test/db/pause-skip, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/resume":
    "owners and editors inside their event limit; a quest of that event only, through set_quest_paused, which checks the organizer, the event limit and the phase itself (AN404, AQ404); audited (test/control/routes, test/db/pause-skip, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/skip":
    "owners and editors inside their event limit; a quest of that event only, through set_step_skipped, which checks the organizer, the event limit and the phase itself (AN404, AQ404); audited (test/control/routes, test/db/pause-skip, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/unskip":
    "owners and editors inside their event limit; a quest of that event only, through set_step_skipped, which checks the organizer, the event limit and the phase itself (AN404, AQ404); audited (test/control/routes, test/db/pause-skip, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests/:questId/impact":
    "owners and editors inside their event limit; a quest of that event only, through quest_points_impact, which checks the organizer and the event limit itself (AN404, AQ404); counts only, no player named (test/quests/live-edits, test/db/live-edits, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/setup":
    "owners and editors inside their event limit; one row under row-level security on the organizer and the event limit; another organizer's event answers 404 (test/setup/setup, test/db/guided-setup)",
  "PUT /v1/organizers/:organizerId/events/:eventId/setup":
    "only the path's event, which the caller may reach; progress only, a strict body of ten known states, the row's author is the caller; another organizer's event answers 404 (test/setup/setup, test/db/guided-setup)",
  "GET /v1/organizers/:organizerId/events/:eventId/history":
    "event-limited organizer member under the event and audit RLS policies. Named fields only, generic support attribution and no access records (test/change-sets/event-history)",
  "GET /v1/organizers/:organizerId/events/:eventId/change-sets":
    "owners and editors inside their event limit; the sets of that event under row-level security on the organizer and the event limit; another organizer's event answers 404 (test/change-sets/change-sets, test/db/change-sets)",
  "POST /v1/organizers/:organizerId/events/:eventId/change-sets":
    "only into the path's event, which the caller may reach; items name targets read under the event, and nothing is applied (test/change-sets/change-sets, test/db/change-sets)",
  "GET /v1/organizers/:organizerId/events/:eventId/change-sets/:setId":
    "a set of the path's event only, each target read under the event and the caller's seat; a set of another event answers 404 (test/change-sets/change-sets)",
  "POST /v1/organizers/:organizerId/events/:eventId/change-sets/:setId/apply":
    "a set of the path's event only; every item runs through the builder's own service with the applier's own seat, so the organizer, the event limit and the live-event rules are checked again (test/change-sets/change-sets, test/quests/live-edits)",
  "POST /v1/organizers/:organizerId/events/:eventId/change-sets/:setId/close":
    "a set of the path's event only, closed once under row-level security (test/change-sets/change-sets, test/db/change-sets)",
  "GET /v1/organizers/:organizerId/events/:eventId/analytics/:panel":
    "members inside their event limit: analytics_authorize asks the database for each request before a kept answer is given, and analytics_participation, analytics_quests, analytics_economy and analytics_activity check the organizer and the event limit themselves (AN404); counts only, checked against the panel's schema, no player, name or contact detail; another organizer's event answers 404 (test/analytics/routes, test/db/analytics, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/analytics/sponsors/:sponsorId":
    "members inside their event limit, through analytics_sponsor, which checks the organizer, the event limit and that the sponsor is of the path's event (AN404); counts only, every count of one to four players left out, no player; another organizer's event or a sponsor of another event answers 404 (test/analytics/exports, test/db/exports, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/exports/:kind":
    "members inside their event limit, through export_start (the audit entry, event.export) and the export doors, which check the organizer and the event limit themselves (AN404); only the fields the join card disclosed, rows checked against a strict schema, a sponsor's file holds totals and no player; another organizer's event answers 404 (test/analytics/exports, test/db/exports, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/report":
    "members inside their event limit, through export_start (the preview, no audit entry) and the analytics and survey doors; counts only, no player and no quoted text answer, a small count left out; another organizer's event answers 404 (test/analytics/exports, test/db/exports, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/report":
    "members inside their event limit, through export_start (the audit entry, event.export, of printing the report; 204, no body); starts are limited per staff member, 429; another organizer's event answers 404 (test/analytics/exports, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/control":
    "members inside their event limit, through control_feed, control_counts and control_done, which check the organizer and the event limit themselves (AN404), and the event's own player limit in the member's seat; usernames and avatars the team already reads, no contact detail or points; another organizer's event answers 404 (test/control/routes, test/db/control-room, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/one-language":
    "members inside their event limit: the event's own tables under their row rules, and the lists' own doors, which check the organizer and the event limit again (AN404); the names of up to 200 of the event's own things, no player; read only; another organizer's event answers 404 (test/readiness/one-language)",
  "GET /v1/organizers/:organizerId/events/:eventId/readiness":
    "members inside their event limit, through event_readiness, which checks the organizer and the event limit itself (AN404); flags and counts only, checked against a strict schema, no player, name or text; blocks nothing; another organizer's event answers 404 (test/db/event-readiness, test/readiness/routes)",
  "GET /v1/organizers/:organizerId/events/:eventId/inbox":
    "members inside their event limit, through event_inbox, which checks the organizer and the event limit itself (AN404); counts only, checked against a strict schema, no player, name or text; another organizer's event answers 404 (test/inbox/routes, test/db/event-inbox, test/security/cross-tenant)",
  "GET /v1/organizers/:organizerId/events/:eventId/operators/activity":
    "members inside their event limit, through operator_activity, which checks the organizer and the event limit itself (AN404); counts and the names of stations and prizes, and by username only whom one of the latest actions was for, checked against a strict schema, no full name, contact or id of a player; another organizer's event answers 404 (test/operators/activity, test/db/operator-activity, test/security/cross-tenant)",
  "POST /v1/organizers/:organizerId/events/:eventId/operators/briefing":
    "members inside their event limit, through staff_briefing_send, which checks the organizer and the event limit itself (AN404); one personal notice per current operator of that event and no player, once per Idempotency-Key, 3 an hour and 10 a day, audited with the count only; another organizer's event answers 404 (test/operators/activity, test/db/operator-activity, test/security/cross-tenant)",
  "POST /v1/rewards/:rewardId/reserve":
    "reserves only for the bearer, through reserve_reward bound to the session; another event's reward answers 404 (test/rewards/routes, test/rewards/rewards)",
  "PUT /v1/events/:eventId/goal":
    "pins only the bearer's own goal, through set_goal bound to the session; a stranger or another event's reward answers 404 (test/rewards/routes, test/db/goal)",
  "POST /v1/redemptions/:redemptionId/cancel":
    "cancels only the bearer's own reservation, through cancel_redemption bound to the session; another's answers 404 (test/rewards/routes, test/rewards/rewards)",
  "POST /v1/quests/:questId/complete":
    "a player's own bearer session only; the database writes for the player of the request, never an argument (test/completions/complete, test/db/completion-engine)",
  "POST /v1/staff/password":
    "changes only the caller's own password, after their current one (test/auth/password-reset)",
  "GET /v1/events/:eventId/config":
    "a player who joined the event (row-level security on the player's own context); anyone else 404, the reading cached per player (test/home/home)",
  "GET /v1/events/:eventId/ranking":
    "a player with an active enrollment in that event only; the definers read the caller from the session, never an argument; on an event set to places only the answer holds no score at all (test/ranking/ranking, test/db/ranking, test/events/layout)",
  "PUT /v1/organizers/:organizerId/events/:eventId/terms":
    "a member of that organizer, an editor within their chosen events (the database applies the limit); another organizer's event answers 404 (test/events/events)",
  "PUT /v1/organizers/:organizerId/events/:eventId/ranking":
    "the organizer's owner only, for an event of that organizer; another organizer's event answers 404 (test/ranking/ranking)",
  "PUT /v1/organizers/:organizerId/events/:eventId/ranking-today":
    "the organizer's owner only, for an event of that organizer (the same handler as the ranking switch); an editor answers 403 (test/ranking/ranking)",
  "PUT /v1/organizers/:organizerId/events/:eventId/meet-someone":
    "owner of that organizer only (owner route, walked below); changes only the meetSomeone switch of that event (test/plays/meet)",
  "POST /v1/quests/:questId/meet-pass":
    "the calling player's own active enrollment in the quest's event only; a code for the caller alone, kept as a hash, through issue_meet_pass (test/plays/meet, test/db/meet)",
  "GET /v1/meet-passes/:passId":
    "the calling player's own code only; another player's code answers 404, through meet_pass_state (test/plays/meet, test/db/meet)",
  "POST /v1/meet":
    "the scanner's own enrollment in the code's event only (not_in_event, naming no one, otherwise); the other player is named by username and avatar only, never their id, through meet_player (test/plays/meet, test/db/meet)",
  "POST /v1/taps":
    "the player's own enrollment in the tag's event only: an unknown, revoked or another event's tag answers 404 unknown_tag (NT404 in tap_quest), the quest is the tag's, never the caller's choice; per player at most 60 a minute (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/operator/events/:eventId/quests/:questId/nfc-tags/prepare":
    "an operator of that event with write_nfc only (OP403, OA403, OS403 in nfc_writer); a quest of another event answers 404; stores nothing; per operator at most 60 a minute (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/operator/events/:eventId/quests/:questId/nfc-tags":
    "the same operator, event, quest and tag the write ticket was issued for (CTO B), then nfc_writer's checks again in register_nfc_tag; per operator at most 60 a minute (test/nfc/routes, test/db/nfc-tags)",
  "GET /v1/operator/events/:eventId/nfc-tags":
    "an operator of that event with write_nfc only; their own writes only (operator_nfc_tags) (test/nfc/routes, test/db/nfc-tags)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests/:questId/nfc-tags":
    "members of that organizer only, inside their event limit; another organizer's event answers 404 (AN404 in quest_nfc_tags) (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/organizers/:organizerId/events/:eventId/nfc-tags/:tagId/move":
    "members inside their event limit; a tag and a quest of that event only (NT404, NT409 not_nfc in move_nfc_tag) (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/organizers/:organizerId/events/:eventId/nfc-tags/:tagId/revoke":
    "members inside their event limit; a tag of that event only (NT404 in revoke_nfc_tag) (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/nfc-tags/revoke-all":
    "members inside their event limit; a quest of that event only (AN404 in revoke_quest_nfc_tags) (test/nfc/routes, test/db/nfc-tags)",
  "POST /v1/device/pairing":
    "public, Origin checked: writes only a pairing request that holds no one's data (the hashes of the browser's own secret and code); a call with a live device cookie answers that device's own state; 60 per 10 minutes per address bucket (test/devices/routes, test/db/devices)",
  "GET /v1/device":
    "the device cookie's own row only (device_session by its secret's hash); nothing of an event before activation; per device at most 30 a minute (test/devices/routes, test/db/devices)",
  "POST /v1/device/pairing/renew":
    "the device cookie's own pending request only, a new code under the same secret (test/devices/routes, test/db/devices)",
  "POST /v1/device/activate":
    "the device cookie's own paired device only; replaces its secret under the row lock (activate_device, CTO 2) (test/devices/routes, test/db/devices)",
  "GET /v1/device/screen-code":
    "a paired, activated station's own quest only (screen_code_for_device takes no quest); per device at most 6 a minute (test/devices/routes, test/db/devices)",
  "POST /v1/device/kiosk-scans":
    "a paired, activated kiosk's own quest only (kiosk_complete_quest takes no quest or event); the player is the one whose live code it read, paid only in the kiosk's own event (QC404); a UUID Idempotency-Key, namespaced in the door; per kiosk at most 30 scans and 10 bad codes a minute (test/devices/kiosk-routes, test/db/kiosks)",
  "GET /v1/me/live-code":
    "the signed-in player's own code only (their id from the bearer, the window from the database); per player at most 6 a minute (test/devices/kiosk-routes)",
  "POST /v1/operator/events/:eventId/devices/preview":
    "an operator of that event only (OP403 in preview_device); a code is unknown_code until it exists; claims and previews held at 10 a minute per operator and 30 unknown codes an hour per event (test/devices/routes, test/db/devices)",
  "POST /v1/operator/events/:eventId/devices":
    "an operator of that event with show_rotating_qr (or scan_quests for a kiosk), within their quest limit, never a big screen (device_operator in operator_claim_device) (test/devices/routes, test/db/devices)",
  "GET /v1/operator/events/:eventId/devices":
    "an operator of that event only; the devices they paired themselves (operator_devices) (test/devices/routes, test/db/devices)",
  "POST /v1/operator/events/:eventId/devices/:deviceId/revoke":
    "an operator of that event only, for a device they paired; any other answers 404 (DN404 in revoke_device) (test/devices/routes, test/db/devices)",
  "GET /v1/device/screen/:scene":
    "a paired, activated big screen's own event only (screen_ranking, screen_join, screen_community, screen_poll, screen_photos, screen_sponsors and screen_finale take no event; a station, kiosk, pending or revoked device is device_unpaired); per device at most 40 a minute (test/screen/routes, test/db/big-screen)",
  "GET /v1/organizers/:organizerId/events/:eventId/big-screen":
    "members inside their event limit; another organizer's event answers 404 (AN404 in event_big_screen) (test/screen/routes, test/db/big-screen)",
  "PUT /v1/organizers/:organizerId/events/:eventId/big-screen":
    "members inside their event limit, with an Idempotency-Key; another organizer's event answers 404 (AN404 in set_big_screen); never while the add-on is off (BS403) (test/screen/routes, test/db/big-screen)",
  "GET /v1/organizers/:organizerId/events/:eventId/photo-wall":
    "members inside their event limit (event_photo_wall and event_wall_candidates: award_event_of); another organizer's event or one outside the scope answers 404; each photo a 120-second URL, never a key or a name (test/screen/photo-wall, test/db/photo-wall)",
  "PUT /v1/organizers/:organizerId/events/:eventId/photo-wall":
    "members inside their event limit, with an Idempotency-Key (set_photo_wall: award_event_of); only eligible photos of that event (a composite key to submission (id, event_id)); never while the add-on is off (BS403) (test/screen/photo-wall, test/db/photo-wall)",
  "GET /v1/events/:eventId/photo-wall":
    "the calling player's own active enrollment in that event (member_photo_wall: session_member), only while the wall runs; a blocked player's photos left out; usernames only (test/screen/photo-wall, test/db/photo-wall)",
  "PUT /v1/events/:eventId/submissions/:submissionId/on-screen":
    "the calling player's own photo submission of that event only (own_photo_on_screen); any other id is 404 (test/screen/photo-wall, test/db/photo-wall)",
  "GET /v1/organizers/:organizerId/events/:eventId/finale":
    "members inside their event limit; another organizer's event answers 404 (AN404 in event_finale) (test/screen/routes, test/db/finale)",
  "PUT /v1/organizers/:organizerId/events/:eventId/finale":
    "the organizer's owner only, with an Idempotency-Key (LF403 in set_finale for anyone else); another organizer's event answers 404 (AN404 in set_finale); never while the add-on is off (BS403) (test/screen/routes, test/db/finale)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/finale":
    "the organizer's owner only, with an Idempotency-Key (LF403 in clear_finale for anyone else); another organizer's event answers 404 (AN404 in clear_finale) (test/screen/routes, test/db/finale)",
  "GET /v1/operator/events/:eventId/quests/:questId/screen-code":
    "an operator of that event with show_rotating_qr, within their quest limit (device_operator in screen_code_for_operator); per operator and quest at most 6 a minute (test/devices/routes, test/db/devices)",
  "GET /v1/organizers/:organizerId/events/:eventId/devices":
    "members inside their event limit; another organizer's event answers 404 (AN404 in event_devices); never a secret or code (test/devices/routes, test/db/devices)",
  "POST /v1/organizers/:organizerId/events/:eventId/devices/preview":
    "members inside their event limit (AN404 in preview_device); unknown codes held at 30 an hour per event and per organizer (test/devices/routes, test/db/devices)",
  "POST /v1/organizers/:organizerId/events/:eventId/devices":
    "members inside their event limit; a quest of that event only (team_claim_device) (test/devices/routes, test/db/devices)",
  "POST /v1/organizers/:organizerId/events/:eventId/devices/:deviceId/revoke":
    "members inside their event limit; a device of that event only (DN404 in revoke_device) (test/devices/routes, test/db/devices)",
  "POST /v1/organizers/:organizerId/events/:eventId/devices/revoke":
    "members inside their event limit; that event's devices only (revoke_devices) (test/devices/routes, test/db/devices)",
  "GET /v1/organizers/:organizerId/events/:eventId/community-goals":
    "members of that organizer only (member route, walked below); another organizer's event answers 404 (AN404 in community_goals) (test/community/routes, test/db/community)",
  "POST /v1/organizers/:organizerId/events/:eventId/community-goals":
    "members of that organizer only, inside their event limit; another organizer's event answers 404 (AN404 in save_community_goal) (test/community/routes, test/db/community)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/community-goals/:goalId":
    "members of that organizer only; a goal of another event answers 404 (GN404 in save_community_goal) (test/community/routes, test/db/community)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/community-goals/:goalId":
    "members of that organizer only; a goal of another event answers 404 (GN404 in delete_community_goal) (test/community/routes, test/db/community)",
  "POST /v1/organizers/:organizerId/events/:eventId/community/settle":
    "the organizer's owner only (owner route, walked below; CO403 in settle_community for an editor); another organizer's event answers 404; the payer then runs for that event only (test/community/routes, test/db/community)",
  "PUT /v1/organizers/:organizerId/events/:eventId/community":
    "owner of that organizer only (owner route, walked below); changes only the community switch of that event (test/community/routes)",
  "PUT /v1/organizers/:organizerId/events/:eventId/flash-quests":
    "owner of that organizer only (owner route, walked below); changes only the flashQuests switch of that event (test/quests/flash)",
  "PUT /v1/organizers/:organizerId/events/:eventId/double-points":
    "owner of that organizer only (owner route, walked below); changes only the boosts switch of that event (test/boosts/routes)",
  "PUT /v1/organizers/:organizerId/events/:eventId/help-desk":
    "owner of that organizer only (owner route, walked below); changes only the helpDesk switch of that event (test/tickets/routes)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/launch":
    "members inside their event limit; a flash quest of that event only, through launch_flash (test/quests/flash, test/db/flash-boosts)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/end":
    "members inside their event limit; a flash quest of that event only, through end_flash (test/quests/flash, test/db/flash-boosts)",
  "GET /v1/organizers/:organizerId/events/:eventId/boosts":
    "members of that organizer only, inside their event limit; another organizer's event answers 404 (AN404 in event_boosts) (test/boosts/routes, test/db/flash-boosts)",
  "POST /v1/organizers/:organizerId/events/:eventId/boosts":
    "members inside their event limit; a category of that event only (BO422 category), through save_boost (test/boosts/routes, test/db/flash-boosts)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/boosts/:boostId":
    "members inside their event limit; a boost of another event answers 404 (BN404 in save_boost) (test/boosts/routes, test/db/flash-boosts)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/boosts/:boostId":
    "members inside their event limit; a boost of another event answers 404 (BN404 in delete_boost) (test/boosts/routes, test/db/flash-boosts)",
  "POST /v1/organizers/:organizerId/events/:eventId/boosts/:boostId/end":
    "members inside their event limit; a boost of another event answers 404 (BN404 in end_boost) (test/boosts/routes, test/db/flash-boosts)",
  "GET /v1/organizers/:organizerId/events/:eventId/streak":
    "members of that organizer only, inside their event limit; another organizer's event answers 404 (AN404 in event_streak_settings) (test/streaks/routes, test/db/event-streak)",
  "PUT /v1/organizers/:organizerId/events/:eventId/streak":
    "owner of that organizer only (owner route, walked below; an editor or another organizer answers AN404 in set_event_streak); changes only that event's streak (test/streaks/routes, test/db/event-streak)",
  "PUT /v1/organizers/:organizerId/events/:eventId/mini-games":
    "owner of that organizer only (owner route, walked below); changes only the miniGames switch of that event (test/plays/games)",
  "GET /v1/quests/:questId/game":
    "the calling player's own enrollment in the quest's event only (QC404 otherwise), through member_game (test/plays/games, test/db/games)",
  "POST /v1/quests/:questId/game-rounds":
    "the calling player's own active enrollment in the quest's event only; the round is the caller's, issued by start_game_round (test/plays/games, test/db/games)",
  "POST /v1/game-rounds/:roundId/result":
    "the calling player's own round only; another player's round answers 404, through game_round_for_replay and finish_game_round (test/plays/games, test/db/games)",
  "PUT /v1/organizers/:organizerId/events/:eventId/share-quests":
    "the organizer's owner only, for an event of that organizer (the same handler as the ranking switch) (test/plays/survey-share, test/ranking/ranking)",
  "GET /v1/me":
    "the bearer's own profile only; the player comes from the session (test/players/profile)",
  "GET /v1/public/events":
    "no tenant data: public events that list themselves, through public_events with named columns only (test/join/join, test/db/join)",
  "GET /v1/public/events/:joinCode":
    "one event's card by its code, the secret that grants it: the organizer's name, the prizes, up to six rewards, the sponsors and the quest totals by named fields (ADR-854), of a private event no quests or rewards; no player data and no image id; wrong codes are throttled (test/join/join, test/join/public-card, test/db/join)",
  "GET /v1/public/events/:joinCode/images/:kind":
    "a picture the event's public card names (the banner, the logo, a sponsor's logo, a listed reward's picture), found by the event's code through public_event_picture; it takes no image id, sends bytes and never a link; every refusal is one 404; an address that used up 60 wrong codes gets only public events and codes it opened before (join/picture-door.test, test/join/public-card)",
  "GET /v1/public/logos/:logoId":
    "the logo on a stamp another player sees, by the id the stamp names, through public_stamp_logo_key: a public event that is over and whose public card still opens, and only the picture that is its logo now; it sends bytes and never a link, and says neither the event's id nor its code; every refusal is one 404 (join/picture-door.test, test/join/public-card, test/db/event-passport)",
  "GET /v1/public/events/:joinCode/quests":
    "public and unlisted events' visible quests by named columns, never type_config; a private event answers members_only (test/join/join, test/db/join)",
  "POST /v1/join":
    "enrolls only the bearer, through join_event or join_invited bound to the session; nobody inserts an enrollment directly; an invitation not the bearer's answers 404 (test/join/join, test/join/join-fields, test/db/join, test/db/join-fields)",
  "GET /v1/rehearsals/:code":
    "the event a rehearsal code opens, for a signed-in player holding the code (the secret that grants it); no organizer or player data; wrong codes count against the join budget (test/rehearsal/rehearsal, test/db/rehearsal)",
  "POST /v1/rehearsals/join":
    "enrolls only the bearer as a rehearsal account, through join_rehearsal bound to the session; wrong codes are throttled (test/rehearsal/rehearsal, test/db/rehearsal)",
  "GET /v1/organizers/:organizerId/events/:eventId/rehearsal":
    "owners and editors of that organizer within their event limit, through rehearsal_card and award_event_of; another organizer's event answers 404 (test/rehearsal/rehearsal, test/db/rehearsal)",
  "POST /v1/organizers/:organizerId/events/:eventId/rehearsal/code":
    "owners and editors within their event limit, through rotate_rehearsal_code; audited; another organizer's event answers 404 (test/rehearsal/rehearsal, test/db/rehearsal)",
  "POST /v1/organizers/:organizerId/events/:eventId/rehearsal/erase":
    "owners and editors within their event limit, through erase_rehearsal; audited; another organizer's event answers 404 (test/rehearsal/rehearsal, test/db/rehearsal)",
  "GET /v1/me/invitations":
    "the bearer's own invitations only, through my_invitations bound to the session's verified contacts; no join code (test/join/join-fields, test/db/join-fields)",
  "GET /v1/organizers/:organizerId/events/:eventId/join":
    "members of that organizer within their event limit, read under row-level security; another organizer's event answers 404 (test/join/join-fields)",
  "PUT /v1/organizers/:organizerId/events/:eventId/join/fields":
    "members of that organizer within their event limit, written under row-level security with the event locked and the version checked; audited (test/join/join-fields, test/db/join-fields)",
  "PUT /v1/organizers/:organizerId/events/:eventId/join/rules":
    "members of that organizer within their event limit; the welcome amount guarded in the database once anyone joined or the event is live; audited (test/join/join-fields, test/db/join-fields)",
  "PUT /v1/organizers/:organizerId/events/:eventId/join/names":
    "members of that organizer within their event limit, written under row-level security with the event locked; the database refuses a full name without the Full name field and widening to everyone while a player who was not told is in the event; audited (test/join/names, test/db/name-display)",
  "GET /v1/organizers/:organizerId/events/:eventId/join/guests":
    "members of that organizer within their event limit, read under row-level security; contacts masked (test/join/join-fields, test/db/join-fields)",
  "POST /v1/organizers/:organizerId/events/:eventId/join/guests":
    "members of that organizer within their event limit, written under row-level security; the audit keeps counts, never a contact (test/join/join-fields, test/db/join-fields)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/join/guests/:guestId":
    "members of that organizer within their event limit; another event's entry answers 404 (test/join/join-fields)",
  "GET /v1/organizers/:organizerId/events/:eventId/audience":
    "members of that organizer within their event limit; another event answers 404; reach as counts only, through audience_counts (test/audience/audience, test/db/targeting)",
  "PUT /v1/organizers/:organizerId/events/:eventId/audience/categories/:itemId":
    "members of that organizer within their event limit; set_audience checks the scope, the event lock and the options again, and audits ids and counts only (test/audience/audience, test/db/targeting)",
  "PUT /v1/organizers/:organizerId/events/:eventId/audience/rewards/:itemId":
    "members of that organizer within their event limit; set_audience checks again (test/audience/audience, test/db/targeting)",
  "GET /v1/me/events":
    "the bearer's own enrollments only, read under row-level security, each with the banner's mark of its public card through own_event_banners and whether its shop is open through own_open_shops (test/join/join, test/join/public-card, test/home/home)",
  "POST /v1/events/:eventId/leave":
    "leaves only the bearer's own enrollment, read and written under row-level security (test/join/leave)",
  "GET /v1/events/:eventId/recap":
    "the bearer's own recap through event_recap bound to the session (profile_player); anyone but a member who played, an unknown event or a rehearsal account answers 404; private, no-store (test/db/event-recap, src/recap)",
  "GET /v1/events/:eventId/home":
    "the bearer's own enrollment in that event only, read under row-level security; strangers and former members answer not_enrolled whether or not the event exists; `reviewDemo` only for the App Review reviewer in the demo event while the window is open, through review_demo_here (test/home/home, test/review-demo/codes)",
  "GET /v1/events/:eventId/review-codes":
    "the App Review reviewer only, in the demo event, while the window is open, as an active member (RD404 in review_demo_codes); everyone else, another event and an unknown one answer 404; signed printable codes only, no-store (test/review-demo/codes, test/db/review-demo-codes)",
  "POST /v1/events/:eventId/review-codes/meet":
    "the App Review reviewer only, under review_demo_codes' rule (RD404 in review_demo_meet_code); a meet quest of the demo event only; a fictional player's one-minute code, kept as a hash; the meet-pass limit per player (test/review-demo/codes, test/db/review-demo-codes)",
  "GET /v1/events/:eventId/activity":
    "the bearer's own ledger entries in that event only, through member_activity bound to the session; strangers and former members answer not_enrolled (test/home/home, test/db/activity)",
  "GET /v1/events/:eventId/quests":
    "an active member of that event only, through member_event_quests bound to the session; named columns, never type_config (test/home/home, test/db/event-home)",
  "PUT /v1/organizers/:organizerId/events/:eventId/focus":
    "members of that organizer within their event limit; only a quest of the path's event, another answers 404; audited (test/home/home, test/db/event-home)",
  "GET /v1/organizers/:organizerId/events/:eventId/players":
    "members of that organizer within their event limit, through event_players with the join card's columns; another event answers an empty list (test/moderation/moderation, test/db/bans)",
  "GET /v1/organizers/:organizerId/events/:eventId/players/:enrollmentId":
    "members of that organizer within their event limit, one line of the list through event_players; a player of another event answers 404 (test/moderation/moderation, test/db/bans)",
  "PUT /v1/organizers/:organizerId/events/:eventId/players/:enrollmentId/ban":
    "the organizer's owner only, for an enrollment of the path's event; set_enrollment_ban checks again and audits (test/moderation/moderation, test/db/bans)",
  "GET /v1/organizers/:organizerId/events/:eventId/join-requests":
    "members of that organizer within their event limit, through join_requests (public profile only); another event answers 404 (test/moderation/join-requests, test/db/join-requests)",
  "POST /v1/organizers/:organizerId/events/:eventId/join-requests/:enrollmentId/accept":
    "members of that organizer within their event limit; decide_join_request checks the scope, the seat under the seat lock and the event's state again, and audits (test/moderation/join-requests, test/db/join-requests)",
  "POST /v1/organizers/:organizerId/events/:eventId/join-requests/:enrollmentId/decline":
    "members of that organizer within their event limit; decide_join_request checks again and audits (test/moderation/join-requests, test/db/join-requests)",
  "POST /v1/organizers/:organizerId/events/:eventId/join-requests/accept-all":
    "members of that organizer within their event limit; accept_all_join_requests takes the seat lock once and audits each acceptance (test/moderation/join-requests, test/db/join-requests)",
  "GET /v1/organizers/:organizerId/events/:eventId/exclusions":
    "members of that organizer within their event limit; phones masked for every seat; another event answers 404 (test/moderation/moderation)",
  "POST /v1/organizers/:organizerId/events/:eventId/exclusions":
    "the organizer's owner only, for the path's event; add_exclusion checks again and audits the kind, never the value (test/moderation/moderation, test/db/bans)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/exclusions/:exclusionId":
    "the organizer's owner only; another event's or organizer's entry answers 404 (test/moderation/moderation, test/db/bans)",
  "GET /v1/organizers/:organizerId/events/:eventId/operators":
    "members of that organizer within their event limit, through event_operators and event_operator_invites; claim addresses only for the owner; another event answers 404 (test/operators/operators, test/db/operators)",
  "POST /v1/organizers/:organizerId/events/:eventId/operators/invites":
    "the organizer's owner only, for the path's event; create_operator_invites checks again and audits (test/operators/operators, test/db/operators)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/operators/invites/:inviteId":
    "the organizer's owner only; another event's invite answers 404 (test/operators/operators, test/db/operators)",
  "PUT /v1/organizers/:organizerId/events/:eventId/operators/:operatorId":
    "the organizer's owner only; quest limits only to the path's event's quests (test/operators/operators, test/db/operators)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/operators/:operatorId":
    "the organizer's owner only; another event's operator answers 404 (test/operators/operators, test/db/operators)",
  "POST /v1/operator-invites/preview":
    "shows only the invite its signed token opens, to a signed-in player; an email invite only to that email's account (test/operators/operators, test/db/operators)",
  "POST /v1/operator-invites/claim":
    "makes only the bearer an operator, once per invite, under a row lock (test/operators/operators, test/db/operators)",
  "GET /v1/me/operator-events": "only the bearer's own assignments (test/operators/operators)",
  "GET /v1/operator/events/:eventId/stations":
    "only an operator of that event, only their own counts; anyone else answers 403 (test/operators/operators, test/db/operators)",
  "POST /v1/events/:eventId/operator/play":
    "enrolls only the bearer, only where they are an operator the owner allows to play (test/operators/operators, test/db/operators)",
  "GET /v1/me/qr": "only the bearer's own code (test/operators/operators)",
  "POST /v1/me/qr/reset":
    "only the bearer's own code (test/operators/operators, test/db/operators)",
  "GET /v1/operator/events/:eventId/desk":
    "only an operator of that event with the hand-over ability, through operator_desk bound to the session; anyone else 403 (test/desk/routes, test/desk/desk)",
  "POST /v1/operator/desk/lookup":
    "only an operator of the body's event with the hand-over ability; names only that event's players, by their current My QR; never a price, score or balance (test/desk/routes, test/desk/desk)",
  "POST /v1/operator/redemptions/:redemptionId/hand-over":
    "only an operator of the redemption's event with the hand-over ability, never their own; every gate in finish_handover under the locks (test/desk/routes, test/desk/desk)",
  "GET /v1/operator/redemptions/:redemptionId":
    "only an operator of the redemption's event; shows only that desk's own offer (test/desk/routes, test/desk/desk)",
  "POST /v1/operator/redemptions/:redemptionId/cancel":
    "only an operator of the redemption's event with the hand-over ability, never their own; the player's balance is not shown (test/desk/routes, test/desk/desk)",
  "POST /v1/redemptions/:redemptionId/collect":
    "only the bearer's own reservation, through start_collect bound to the session; another's answers 404 (test/desk/routes, test/desk/desk)",
  "POST /v1/redemptions/:redemptionId/accept":
    "only the bearer's own reservation, and only a live offer from an operator still allowed to hand over (test/desk/routes, test/desk/desk)",
  "POST /v1/redemptions/:redemptionId/decline":
    "only the bearer's own reservation (test/desk/routes, test/desk/desk)",
  "GET /v1/me/desk-items": "only the bearer's own reservations (test/desk/routes, test/desk/desk)",
  "POST /v1/operator/desk/sale-rewards":
    "only an operator of the body's event with the hand-over ability, for the player of the verified My QR; never their balance (test/desk/sale-routes, test/desk/desk-sale)",
  "POST /v1/operator/desk/sales":
    "only an operator of the body's event with the hand-over ability, never to themself; an offer writes no points (test/desk/sale-routes, test/desk/desk-sale)",
  "GET /v1/operator/desk/sales/:saleId":
    "only an operator of the sale's event; another organizer's sale answers 404 (test/desk/sale-routes, test/desk/desk-sale)",
  "POST /v1/operator/desk/sales/:saleId/withdraw":
    "only an operator of the sale's event with the hand-over ability (test/desk/sale-routes, test/desk/desk-sale)",
  "POST /v1/desk-sales/:saleId/accept":
    "only the bearer's own sale, through accept_desk_sale bound to the session; every shop gate again under the locks (test/desk/sale-routes, test/desk/desk-sale)",
  "POST /v1/desk-sales/:saleId/decline":
    "only the bearer's own sale; another's answers 404 (test/desk/sale-routes, test/desk/desk-sale)",
  "GET /v1/operator/events/:eventId/desk/waiting":
    "only an operator of that event with the hand-over ability, through desk_waiting bound to the session: what a scan of each player shows, never the operator's own prizes, a price or a phone; no-store (test/desk/routes)",
  "POST /v1/operator/events/:eventId/desk/find":
    "only an operator of that event with the hand-over ability; exact username or phone among that event's members (never removed ones, never the caller); a ban reads like a flag; 30 finds per operator in 10 minutes; the search never reaches the log (test/desk/routes, test/db/flags, test/flags/routes)",
  "GET /v1/organizers/:organizerId/events/:eventId/flags":
    "members inside their event limit, through event_flags (test/flags/routes, test/db/flags)",
  "GET /v1/organizers/:organizerId/events/:eventId/flags/:flagId":
    "members inside their event limit; a case of another event answers 404; never the install id (test/flags/routes, test/db/flags)",
  "POST /v1/organizers/:organizerId/events/:eventId/flags/:flagId/resolve":
    "members inside their event limit; a case closes once, as points removed only after a removal (test/flags/routes, test/db/flags)",
  "PUT /v1/organizers/:organizerId/events/:eventId/players/:enrollmentId/redeem-pause":
    "the owner only (the scope's hook, then set_redeem_pause) (test/flags/routes, test/db/flags)",
  "PUT /v1/organizers/:organizerId/events/:eventId/flag-hold":
    "the owner only (the scope's hook, then set_flag_hold) (test/flags/routes, test/db/flags)",
  "GET /v1/organizers/:organizerId/events/:eventId/rank-prizes":
    "members inside their event limit; rank_prize under row-level security; another organizer's event answers 404 (test/results/routes, test/db/results)",
  "PUT /v1/organizers/:organizerId/events/:eventId/rank-prizes":
    "members inside their event limit; the switch locks once live; audited (test/results/routes, test/db/results)",
  "POST /v1/organizers/:organizerId/events/:eventId/rank-prizes":
    "members inside their event limit; rank_prize under row-level security and its guard (overlap, live lock, frozen results); audited (test/results/routes, test/db/results)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/rank-prizes/:prizeId":
    "members inside their event limit; a prize of another event answers 404; audited (test/results/routes, test/db/results)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/rank-prizes/:prizeId":
    "members inside their event limit; a prize of another event answers 404; audited (test/results/routes, test/db/results)",
  "GET /v1/organizers/:organizerId/events/:eventId/quest-items":
    "members inside their event limit, through quest_items (award_event_of); another organizer's event answers 404 (test/rewards/quest-items, test/db/quest-items)",
  "POST /v1/organizers/:organizerId/events/:eventId/quest-items":
    "members inside their event limit; quest_item under row-level security and its guard (the desk); audited (test/rewards/quest-items, test/db/quest-items)",
  "PATCH /v1/organizers/:organizerId/events/:eventId/quest-items/:itemId":
    "members inside their event limit; an item of another event answers 404; stock never below the units out; audited (test/rewards/quest-items, test/db/quest-items)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/quest-items/:itemId":
    "members inside their event limit; an item a quest or category gives answers 409; audited (test/rewards/quest-items, test/db/quest-items)",
  "GET /v1/organizers/:organizerId/events/:eventId/quest-items/:itemId/misses":
    "members inside their event limit, through quest_item_misses (award_event_of) (test/rewards/quest-items, test/db/quest-items)",
  "GET /v1/organizers/:organizerId/events/:eventId/results":
    "members inside their event limit, through results_state and results_places (award_event_of) (test/results/routes, test/db/results)",
  "POST /v1/organizers/:organizerId/events/:eventId/results/confirm":
    "the owner only (the scope's hook, then confirm_results), against the places the owner saw; audited (test/results/routes, test/db/results)",
  "POST /v1/organizers/:organizerId/events/:eventId/results/reveal":
    "the owner only (the scope's hook, then reveal_results); audited (test/results/routes, test/db/results)",
  "GET /v1/events/:eventId/results":
    "an active member of that event only, through event_results bound to the session; only the bearer's own prize is named; anyone else reads nothing; on an event set to places only the places carry no score (test/results/routes, test/db/results, test/events/layout)",
  "GET /v1/events/:eventId/rules":
    "an active member of that event only, through event_rules bound to the session; anyone else 404 (test/results/routes, test/db/results)",
  "GET /v1/public/events/:joinCode/rules":
    "one event's official rules by its code, with the join card's visibility (never a draft or archived event); no player data; wrong codes are throttled (test/results/routes, test/db/results)",
  "POST /v1/operator/events/:eventId/find-player":
    "only an operator of that event with the award ability; exact username or phone among that event's members, never the exact status; 30 finds per operator in 10 minutes (test/awards/routes, test/db/awards)",
  "GET /v1/operator/events/:eventId/award":
    "only an operator of that event with the award ability; the event's caps and the caller's own total today (test/awards/routes, test/db/awards)",
  "POST /v1/operator/award":
    "only an operator of the body's event with the award ability, never to themselves, inside the event's caps under a lock on their assignment (test/awards/routes, test/db/awards)",
  "GET /v1/organizers/:organizerId/events/:eventId/players/:enrollmentId/entries":
    "members inside their event limit, through member_ledger; a player of another event answers nothing (test/awards/routes, test/db/awards)",
  "POST /v1/organizers/:organizerId/events/:eventId/players/:enrollmentId/awards":
    "members inside their event limit; an editor inside the event's caps, the owner uncapped (test/awards/routes, test/db/awards)",
  "POST /v1/organizers/:organizerId/events/:eventId/entries/:entryId/remove":
    "members inside their event limit; only a credit entry of that event, once (test/awards/routes, test/db/awards)",
  "GET /v1/organizers/:organizerId/events/:eventId/awards":
    "members inside their event limit, through manual_awards (test/awards/routes, test/db/awards)",
  "PUT /v1/organizers/:organizerId/events/:eventId/award-caps":
    "the owner only (the scope's hook, then set_award_caps) (test/awards/routes, test/db/awards)",
  "POST /v1/organizers/:organizerId/events/:eventId/bulk-awards/preview":
    "members inside their event limit; matches only that event's members (test/awards/routes, test/db/awards)",
  "POST /v1/organizers/:organizerId/events/:eventId/bulk-awards":
    "members inside their event limit; ids outside the event are skipped; an editor inside the per-award cap (test/awards/routes, test/db/awards)",
  "POST /v1/quests/:questId/photo":
    "the calling player's own active enrollment in the quest's event only, the quest open and taking photos (media_reserve); the object's key is built by the database from that event and organizer, never from the request; at most 5 unused uploads in 30 minutes (test/submissions/photo, test/db/media)",
  "POST /v1/events/:eventId/tickets/photo":
    "the calling player's own active enrollment in that event only, the help desk on and sending open (media_reserve); the key is the database's, under that event's prefix (test/submissions/photo, test/db/media)",
  "POST /v1/organizers/:organizerId/events/:eventId/images":
    "owner/editor inside their event limit (media_image_reserve: award_event_of), the event not archived or suspended; the key is the database's, under that event's prefix; another organizer or an editor outside the scope gets 404 (test/storage/image-routes, test/db/organizer-images)",
  "GET /v1/organizers/:organizerId/events/:eventId/images/:imageId":
    "owner/editor inside their event limit (team_image_key: award_event_of), a stored organizer image of that event only; every refusal one 404; a 302 to a 5-minute signed URL (test/storage/image-routes, test/db/organizer-images)",
  "GET /v1/events/:eventId/images/:imageId":
    "the calling player's own active enrollment in that event (event_image_key: session_member), the event not suspended, a stored organizer image of that event only, never a player photo; every refusal one 404 (test/storage/image-routes, test/db/organizer-images)",
  "POST /v1/quests/:questId/submit":
    "the calling player's own active enrollment in the quest's event only; guidelines, cap and one pending checked by submit_quest (test/submissions/routes, test/db/submissions)",
  "GET /v1/events/:eventId/submissions/mine":
    "the calling player's own submissions only, through own_submissions, the links of their own photos with them; never another player's (test/submissions/routes, test/submissions/photo, test/db/submissions, test/db/media)",
  "GET /v1/operator/events/:eventId/submissions":
    "only an operator of that event with the review ability; pending ones inside their quest limit, never their own (test/submissions/routes, test/db/submissions)",
  "POST /v1/operator/events/:eventId/submissions/:submissionId/review":
    "only an operator of that event with the review ability, inside their quest limit, never their own (test/submissions/routes, test/db/submissions)",
  "GET /v1/organizers/:organizerId/events/:eventId/submissions":
    "members inside their event limit, through event_submissions (test/submissions/routes, test/db/submissions)",
  "POST /v1/organizers/:organizerId/events/:eventId/submissions/:submissionId/review":
    "members inside their event limit; only a submission of that event, once (test/submissions/routes, test/db/submissions)",
  "POST /v1/organizers/:organizerId/events/:eventId/submissions/:submissionId/remove":
    "members inside their event limit; only an approved submission of that event, through remove_award (test/submissions/routes, test/db/submissions)",
  "POST /v1/organizers/:organizerId/events/:eventId/submissions/seen":
    "members inside their event limit; only that event's submissions are marked (test/submissions/routes, test/db/submissions)",
  "POST /v1/events/:eventId/tickets":
    "the calling player's own active enrollment in that event only; the switch, the 30 days, the quest of that event and the caps checked by open_ticket (test/tickets/routes, test/db/tickets)",
  "GET /v1/events/:eventId/tickets/mine":
    "the calling player's own tickets only, through own_tickets; never another player's, never who answered ; 60 a minute per player (test/tickets/routes, test/db/tickets)",
  "GET /v1/me/tickets":
    "the calling player's own tickets in every event, through own_tickets(NULL); never another player's, never who answered ; 60 a minute per player (test/tickets/routes, test/db/tickets)",
  "POST /v1/events/:eventId/tickets/seen":
    "marks only the calling player's own closed tickets of that event ; 60 a minute per player (test/tickets/routes, test/db/tickets)",
  "POST /v1/me/tickets/seen":
    "marks only the calling player's own closed tickets, in any event ; 60 a minute per player (test/tickets/routes, test/db/tickets)",
  "GET /v1/operator/events/:eventId/inbox":
    "only an operator of that event with review or help_desk; pending submissions and open tickets inside their quest limit, never their own ; 60 a minute per operator (test/tickets/routes, test/db/tickets)",
  "GET /v1/operator/events/:eventId/inbox/count":
    "only an operator of that event with review or help_desk; counts by the inbox's own rules ; 60 a minute per operator (test/tickets/routes, test/db/tickets)",
  "GET /v1/operator/events/:eventId/tickets/:ticketId":
    "only an operator of that event with help_desk; an open ticket inside their limit and not their own, or one they answered; never who answered ; 60 a minute per operator (test/tickets/routes, test/db/tickets)",
  "POST /v1/operator/events/:eventId/tickets/:ticketId/answer":
    "only an operator of that event with help_desk, inside their quest limit, never their own; once (test/tickets/routes, test/db/tickets)",
  "GET /v1/organizers/:organizerId/events/:eventId/tickets":
    "members inside their event limit, through event_tickets and event_ticket_counts (test/tickets/routes, test/db/tickets)",
  "POST /v1/organizers/:organizerId/events/:eventId/tickets/:ticketId/answer":
    "members inside their event limit; only a ticket of that event, once; audited without the text (test/tickets/routes, test/db/tickets)",
  "POST /v1/organizers/:organizerId/events/:eventId/tickets/:ticketId/escalate":
    "owners and editors inside their event limit (award_event_of); only an open ticket of that event's queue, once; audited without the note (test/tickets/center, test/db/tickets-center)",
  "POST /v1/me/tickets":
    "the calling player's own account only, active; no event, the caps and the device facts checked by open_platform_ticket (test/tickets/center, test/db/tickets-center)",
  "GET /v1/admin/organizers":
    "active platform admins only (walked below); owner emails shown, each read audited with the organizer ids only; 120 a minute per admin (test/console/organizers)",
  "GET /v1/admin/organizers/:organizerId":
    "active platform admins only (walked below); one organizer, its team and events; audited with its id; 120 a minute per admin (test/console/organizers)",
  "POST /v1/admin/organizers/:organizerId/suspend":
    "active platform admins only (walked below); admin_suspend_organizer re-reads the admin; reason required; audited; 30 an hour (test/console/organizers, test/db/console-suspension)",
  "POST /v1/admin/organizers/:organizerId/reactivate":
    "active platform admins only (walked below); admin_reactivate_organizer re-reads the admin; audited; 30 an hour (test/console/organizers, test/db/console-suspension)",
  "POST /v1/admin/events/:eventId/suspend":
    "active platform admins only (walked below); admin_suspend_event re-reads the admin; reason required; audited; 30 an hour (test/console/organizers, test/db/console-suspension)",
  "POST /v1/admin/events/:eventId/reactivate":
    "active platform admins only (walked below); admin_reactivate_event re-reads the admin; audited; 30 an hour (test/console/organizers, test/db/console-suspension)",
  "POST /v1/admin/events/:eventId/support":
    "active platform admins only (walked below); support_open: a view (read-only, T-712) or edit grant, 15 minutes on that one event, never for a member, 20 an hour for both kinds; audited (test/console/organizers, test/db/support-grant, test/db/support-view, test/organizers/view-mode)",
  "POST /v1/admin/support/:grantId/close":
    "active platform admins only (walked below); support_close of a live grant only; audited (test/console/organizers, test/db/support-grant)",
  "GET /v1/admin/overview":
    "active platform admins only (walked below); read only; counts and oldest times of Questify's queues, names of events and organizers, health states and the last things admins did, never who did them, a player, a text or a reason; the admin checked again in console_queues before any part that is kept is answered (QE403); no audit entry; 60 a minute per admin (test/console/overview)",
  "GET /v1/admin/activity":
    "active platform admins only (walked below); read only; the Admin log: entries of admins and of support grants, with the admin's email and the reason typed about an organizer, event, item or staff session, never a before or after value, a word of the word lists or a reason about a player; the audit policy checks the admin again; each page audited with its filters only; 60 a minute per admin (test/console/activity)",
  "GET /v1/admin/health":
    "active platform admins only (walked below); read only; counts and flags of queues, leases and this server's set-up (yes or no), no secret, token or player; the admin checked again in console_health (QE403); 60 a minute per admin (test/console/platform, test/db/platform-health)",
  "GET /v1/admin/feature-usage":
    "active platform admins only (walked below); read only; per organizer the layer state of each event-level feature and counts of its 200 latest events that have it on and use it, no player, staff or contact; the admin checked again in console_feature_usage (QE403); 60 a minute per admin (test/console/feature-usage, test/db/feature-usage)",
  "GET /v1/admin/review-demo":
    "active platform admins only (walked below); read only; the App Review demo's event, reviewer account, window and readiness counts; the reviewer phone (Questify's own SIM, Q-520) and never the code; the admin checked again in console_review_demo (QE403); 120 a minute per admin (test/console/review-demo, test/db/review-demo)",
  "POST /v1/admin/review-demo":
    "active platform admins only; Idempotency-Key; once (409 review_demo_exists); a phone a real account holds is refused (409 contact_held); audited without the phone; 30 changes an hour per admin (test/console/review-demo, test/db/review-demo)",
  "PUT /v1/admin/review-demo/contact":
    "active platform admins only; Idempotency-Key; closes the window, ends the reviewer's sessions and cancels both numbers' codes; a held phone is refused (409 contact_held); audited without the phone; 30 changes an hour (test/db/review-demo)",
  "POST /v1/admin/review-demo/prepare":
    "active platform admins only; no Idempotency-Key on purpose (a replay would keep the code in the store; a retry makes a new code); the new six-digit code answered once with no-store, stored only as its keyed hash; erases and provisions the reviewer; audited with the version and window, never the code; 30 changes an hour (test/console/review-demo, test/db/review-demo)",
  "POST /v1/admin/review-demo/close":
    "active platform admins only; Idempotency-Key; the window closes and the reviewer's sessions end at once; audited; 30 changes an hour (test/console/review-demo, test/db/review-demo)",
  "GET /v1/admin/numbers":
    "active platform admins only (walked below); read only; counts of organizers, events, players and staff, no name or contact; the admin checked again in console_numbers (QE403); 60 a minute per admin (test/console/platform, test/db/platform-health)",
  "GET /v1/admin/admins":
    "active platform admins only (walked below); platform admins' emails and open-session counts, never a password hash; audited with the account ids only; 60 a minute per admin (test/console/platform, test/db/platform-health)",
  "GET /v1/admin/admins/:staffUserId/sessions":
    "active platform admins only (walked below); one platform admin's open sessions with browser and address, never a token; a member's account is the same 404; audited with the account id; 60 a minute per admin (test/console/platform, test/db/platform-health)",
  "POST /v1/admin/sessions/:sessionId/end":
    "active platform admins only (walked below); admin_end_session re-reads the admin, ends one open session of a platform admin only, reason required, audited; the caller's own session is refused (409); 30 an hour per admin (test/console/platform, test/db/platform-health)",
  "POST /v1/admin/staff/:staffUserId/end-sessions":
    "active platform admins only (walked below); admin_end_staff_sessions re-reads the admin, ends every live session of one staff account, reason required, audited with the count; the caller's own account is refused (409); 30 an hour per admin (test/console/staff-sessions, test/db/signed-in-devices)",
  "GET /v1/admin/legal":
    "active platform admins only (walked below); read only; the six legal documents with their version history, no texts; the admin checked again in admin_legal_list (QE403); 60 a minute per admin (test/console/legal, test/db/legal-help)",
  "POST /v1/admin/legal/:document/versions":
    "active platform admins only (walked below); adds a version later than the one in force (409), both texts, audited with who and the version; published versions can never change; idempotency key; 120 an hour per admin (test/console/legal, test/db/legal-help)",
  "GET /v1/admin/help":
    "active platform admins only (walked below); read only; every help article, hidden ones too; the admin checked again in admin_help_articles (QE403); 60 a minute per admin (test/console/legal, test/db/legal-help)",
  "PUT /v1/admin/help/:id":
    "active platform admins only (walked below); one article row only, checked by the shared schema here and again in admin_help_article_save (QE403, CA400); audited with who, before and after; 120 changes an hour per admin (test/console/legal, test/db/legal-help)",
  "POST /v1/admin/help/:id/revert":
    "active platform admins only (walked below); puts back the before of the article's latest catalog audit entry through admin_help_article_save, audited as a revert; idempotency key; 120 an hour per admin (test/console/legal, test/db/legal-help)",
  "GET /v1/admin/switches":
    "active platform admins only (walked below); read only; every feature switch and tuning number of the app with its state, no personal data; the admin checked again by the settings service; 60 a minute per admin (test/console/switches)",
  "PUT /v1/admin/switches/features/:key":
    "active platform admins only (walked below); one feature of the platform's `features` block, features of the app only, a message only while off; the policy checks the admin again (app_admin_id); audited with who, before and after; 120 changes an hour per admin (test/console/switches)",
  "DELETE /v1/admin/switches/features/:key":
    "active platform admins only (walked below); puts one feature back to the app's own switch; the policy checks the admin again (app_admin_id); audited; 120 changes an hour per admin (test/console/switches)",
  "PUT /v1/admin/switches/tuning/:key":
    "active platform admins only (walked below); one number of the platform's `tuning` block, whole and inside its range; the policy checks the admin again (app_admin_id); audited with who, before and after; 120 changes an hour per admin (test/console/switches)",
  "DELETE /v1/admin/switches/tuning/:key":
    "active platform admins only (walked below); puts one number back to the default; the policy checks the admin again (app_admin_id); audited; 120 changes an hour per admin (test/console/switches)",
  "GET /v1/admin/organizers/:organizerId/features":
    "active platform admins only (walked below); read only; the overridable features of one organizer with the platform's switch, the override and the result, no personal data; an unknown organizer the same 404; 60 a minute per admin (test/console/organizer-features)",
  "PUT /v1/admin/organizers/:organizerId/features/:key":
    "active platform admins only (walked below); one override On or Off for one organizer, the 16 event-level features (the table's CHECK too); the policy checks the admin again (app_admin_id); audited with who, before and after; 120 changes an hour per admin (test/console/organizer-features, test/db/feature-layers)",
  "DELETE /v1/admin/organizers/:organizerId/features/:key":
    "active platform admins only (walked below); puts one feature back to the platform's switch for the organizer; the policy checks the admin again (app_admin_id); audited; 120 changes an hour per admin (test/console/organizer-features)",
  "GET /v1/admin/message-templates":
    "active platform admins only (walked below); read only; the four message templates, no personal data; the admin checked again in admin_message_templates (QE403); 60 a minute per admin (test/console/messaging, test/db/messaging)",
  "PUT /v1/admin/message-templates/:key":
    "active platform admins only (walked below); one template row only, checked against the CST rules by the shared package here and again in admin_message_template_save (QE403, CA400, CA404) and by the table's own checks; audited with who, before and after; 120 changes an hour per admin (test/console/messaging, test/db/messaging)",
  "POST /v1/admin/message-templates/:key/revert":
    "active platform admins only (walked below); puts back the before of the template's latest catalog audit entry through admin_message_template_save after the same rules, audited as a revert; idempotency key; 120 an hour per admin (test/console/messaging, test/db/messaging)",
  "GET /v1/admin/support-contact":
    "active platform admins only (walked below); read only; the support contact details, no personal data; the admin checked again in admin_support_contact (QE403); 60 a minute per admin (test/console/messaging, test/db/messaging)",
  "PUT /v1/admin/support-contact":
    "active platform admins only (walked below); the one contact row, patterns checked by the shared schema here and again in admin_support_contact_save (QE403, CA400); audited with who, before and after; 120 changes an hour per admin (test/console/messaging, test/db/messaging)",
  "GET /v1/support-contact":
    "no tenant data: the support contact details, the same for everyone (test/console/messaging)",
  "GET /v1/admin/group-pushes":
    "active platform admins only (walked below); read only; the last 50 group pushes with their text and counts, no player; the admin checked again in admin_group_push_list (QE403); 240 a minute per admin (test/console/group-push, test/db/group-push)",
  "POST /v1/admin/group-pushes/preview":
    "active platform admins only (walked below); read only; who a send would reach (an event named by its join code, or a count of opted-in players), no player named; the text and audience checked by the shared package here and again in admin_group_push_preview (QE403, GP400, GP404, GP409, CA400); 240 a minute per admin (test/console/group-push, test/db/group-push)",
  "POST /v1/admin/group-pushes":
    "active platform admins only (walked below); sends one push to an event's players or to players opted in to promotional push, the text and audience checked here and again in admin_group_push_send (QE403, GP400, GP404, GP409, GP204, GP429, CA400); consent read again by the push store at the fan-out and the claim; audited with who, the audience and the reach; idempotency key; 10 an hour per admin and 20 an hour overall (test/console/group-push, test/db/group-push)",
  "GET /v1/admin/switches/notices":
    "active platform admins only (walked below); read only; the platform-wide pause, the paused events' names and join codes, and the banner; no personal data; the admin checked again by the settings service; 60 a minute per admin (test/console/maintenance)",
  "PUT /v1/admin/switches/maintenance/global":
    "active platform admins only (walked below); the platform's `maintenance` block, a message in both languages; the policy checks the admin again (app_admin_id); audited with who, before and after; 120 changes an hour per admin (test/console/maintenance, test/db/maintenance)",
  "DELETE /v1/admin/switches/maintenance/global":
    "active platform admins only (walked below); lets play run again everywhere; the policy checks the admin again; audited; 120 changes an hour per admin (test/console/maintenance)",
  "PUT /v1/admin/switches/maintenance/events":
    "active platform admins only (walked below); pauses the one event with that join code (404 when none), a message in both languages; the policy checks the admin again; audited; 120 changes an hour per admin (test/console/maintenance)",
  "DELETE /v1/admin/switches/maintenance/events/:eventId":
    "active platform admins only (walked below); lets one event play again; the policy checks the admin again; audited; 120 changes an hour per admin (test/console/maintenance)",
  "PUT /v1/admin/switches/banner":
    "active platform admins only (walked below); the platform's `banner` block, a message in both languages and a window that ends after it starts; the policy checks the admin again; audited; 120 changes an hour per admin (test/console/maintenance)",
  "DELETE /v1/admin/switches/banner":
    "active platform admins only (walked below); removes the banner (stores an empty block); the policy checks the admin again; audited; 120 changes an hour per admin (test/console/maintenance)",
  "GET /v1/legal":
    "no tenant data: the version in force of each legal document, the same for everyone (test/console/legal)",
  "GET /v1/legal/:document":
    "no tenant data: one legal document in force with its published texts, the same for everyone; only the six known ids (test/console/legal)",
  "GET /v1/help":
    "no tenant data: the published help articles, the same for everyone (test/console/legal)",
  "POST /v1/organizers/:organizerId/legal/accept":
    "owner of that organizer only (owner route, walked below); records the organizer documents at the versions in force for that organizer, audited; open while the team's writes are held (test/console/legal, test/db/legal-help)",
  "GET /v1/admin/catalog/templates":
    "active platform admins only (walked below); read only; every event template, switched-off ones too, with its stored body; the admin checked again in admin_templates (QE403); 240 a minute per admin (test/console/catalog, test/db/console-catalog)",
  "PUT /v1/admin/catalog/templates/:id":
    "active platform admins only (walked below); one template row only (events started earlier keep what they got); the body is checked by the shared template schema here and the text again in admin_template_save (QE403, CA400); audited with who, before and after; 120 changes an hour per admin (test/console/catalog, test/db/console-catalog)",
  "POST /v1/admin/catalog/templates/:id/revert":
    "active platform admins only (walked below); puts back the before of the template's latest catalog audit entry through admin_template_save and the same checks, audited as a revert; idempotency key; 120 an hour per admin (test/console/catalog, test/db/console-catalog)",
  "GET /v1/admin/catalog/achievements":
    "active platform admins only (walked below); read only; the five achievements with thresholds and names; the admin checked again in admin_achievements (QE403); 240 a minute per admin (test/console/catalog, test/db/console-catalog)",
  "PUT /v1/admin/catalog/achievements/:id":
    "active platform admins only (walked below); one achievement's name and rising thresholds; and its optional item; a lowering pays XP and the item at the next sync and is refused (409 confirmation_required, what it pays named) unless confirmed; admin_achievement_save checks the admin again (QE403, CA400, CA404, CA428); audited with who, before and after; 120 changes an hour per admin (test/console/catalog, test/db/console-catalog-xp)",
  "POST /v1/admin/catalog/achievements/:id/revert":
    "active platform admins only (walked below); puts back the before of the achievement's latest catalog audit entry through admin_achievement_save (the door re-reads it under the row lock, CA409 when stale; a revert that lowers needs confirmed), never removes an earned tier or XP paid; audited as a revert; idempotency key; 120 an hour per admin (test/console/catalog, test/db/console-catalog-xp)",
  "GET /v1/admin/catalog/amounts":
    "active platform admins only (walked below); read only; the XP amounts in force and whether the row is stored; the admin checked again in admin_amounts (QE403); 240 a minute per admin (test/console/catalog, test/db/console-catalog-xp)",
  "PUT /v1/admin/catalog/amounts":
    "active platform admins only (walked below); the xp setting as one document, each amount in its range (the shared schema, then admin_amounts_save and the table's CHECKs: QE403, CA400); the generic settings writer cannot write these keys; audited with who, before and after; 120 changes an hour per admin (test/console/catalog, test/db/console-catalog-xp)",
  "POST /v1/admin/catalog/amounts/revert":
    "active platform admins only (walked below); puts back the amounts before the latest change through admin_amounts_save, audited as a revert; idempotency key; 120 an hour per admin (test/console/catalog, test/db/console-catalog-xp)",
  "GET /v1/admin/catalog/home-layout":
    "active platform admins only (walked below); read only; the order, hidden blocks and banner slides of Questify home in force, no personal data; the admin checked again in admin_home_layout (QE403); 240 a minute per admin (test/console/home-layout, test/db/console-home-layout)",
  "PUT /v1/admin/catalog/home-layout":
    "active platform admins only (walked below); the layout as one document: every block once, none of the protected ones hidden, at most five text slides that open nothing or an https link (the shared check, then admin_home_layout_save: QE403, CA400); the generic settings writer cannot write the key; audited with who, before and after; clears the settings cache; 120 changes an hour per admin (test/console/home-layout, test/db/console-home-layout)",
  "POST /v1/admin/catalog/home-layout/revert":
    "active platform admins only (walked below); puts back the layout before the latest change through admin_home_layout_save and the same checks (CA409 when another change landed), audited as a revert; idempotency key; 120 an hour per admin (test/console/home-layout, test/db/console-home-layout)",
  "GET /v1/admin/catalog/player-intro":
    "active platform admins only (walked below); read only; the order and hidden cards of the player intro in force, no personal data; the admin checked again in admin_player_intro (QE403); 240 a minute per admin (test/console/player-intro, test/db/console-player-intro)",
  "PUT /v1/admin/catalog/player-intro":
    "active platform admins only (walked below); the intro as one document: every card once, hidden known cards, at least one left shown (the shared check, then admin_player_intro_save: QE403, CA400); the generic settings writer cannot write the key; audited with who, before and after; clears the settings cache; 120 changes an hour per admin (test/console/player-intro, test/db/console-player-intro)",
  "POST /v1/admin/catalog/player-intro/revert":
    "active platform admins only (walked below); puts back the intro before the latest change through admin_player_intro_save and the same checks (CA409 when another change landed), audited as a revert; idempotency key; 120 an hour per admin (test/console/player-intro, test/db/console-player-intro)",
  "GET /v1/admin/catalog/xp-table":
    "active platform admins only (walked below); read only; every level's start and reward item and whether anyone reached it, no player; the admin checked again in admin_xp_table (QE403); 240 a minute per admin (test/console/catalog-xp-table, test/db/console-xp-table)",
  "PUT /v1/admin/catalog/xp-table":
    "active platform admins only (walked below); the whole curve and reward map as one document (the shared schema, then admin_xp_table_save: QE403, CA400, CA409 with the level); row locks within one 1 s budget (503 busy), never a player row; a lowering pays at each player's next sync and is refused (409 confirmation_required, the levels named) unless confirmed; a reached level is never removed or remapped; audited with who, before and after; 120 changes an hour per admin (test/console/catalog-xp-table, test/db/console-xp-table, test/db/console-xp-table-races)",
  "POST /v1/admin/catalog/xp-table/preview":
    "active platform admins only (walked below); read only and advisory; counts of active players going up or down and the level rewards due, never a name or id; the admin checked again in admin_xp_table_preview (QE403, CA400); 240 a minute per admin, as a read (test/console/catalog-xp-table, test/db/console-xp-table)",
  "POST /v1/admin/catalog/xp-table/revert":
    "active platform admins only (walked below); puts back the table before its latest change through admin_xp_table_save and the same checks (CA409 when stale or when it would remove a reached level; confirmed when it lowers), never removes a reached level or an item; audited as a revert; idempotency key; 120 an hour per admin (test/console/catalog-xp-table, test/db/console-xp-table)",
  "GET /v1/admin/catalog/items":
    "active platform admins only (walked below); read only; Questify's items (level rewards, achievement items, unassigned) with source and art lock, never an organizer's souvenir; the admin checked again in admin_items (QE403); 240 a minute per admin (test/console/catalog-xp-table, test/db/console-items)",
  "POST /v1/admin/catalog/items":
    "active platform admins only (walked below); a new item with id, kind, names and shipped art (the shared schema, then admin_item_create: QE403, CA400, CA409 item_exists, the source guard); audited; 120 changes an hour per admin (test/console/catalog-xp-table, test/db/console-items)",
  "PUT /v1/admin/catalog/items/:id":
    "active platform admins only (walked below); one item's names, and its art only while no player owns it or reached its level (admin_item_save: QE403, CA400, CA404 for a souvenir, CA409 item_owned under the item's row lock); audited with who, before and after; 120 changes an hour per admin (test/console/catalog-xp-table, test/db/console-items)",
  "POST /v1/admin/catalog/items/:id/revert":
    "active platform admins only (walked below); puts back the item's names and art before its latest change through admin_item_save and the same checks; a new item has nothing to revert; idempotency key; 120 an hour per admin (test/console/catalog-xp-table, test/db/console-items)",
  "GET /v1/admin/catalog/level-titles":
    "active platform admins only (walked below); read only; the level titles; the admin checked again in admin_level_titles (QE403); 240 a minute per admin (test/console/catalog, test/db/console-catalog)",
  "PUT /v1/admin/catalog/level-titles":
    "active platform admins only (walked below); replaces the whole set of level titles (level 1 required, no level twice); admin_level_titles_save checks the admin again (QE403, CA400) and queues writers on the table; audited with the set before and after; 120 changes an hour per admin (test/console/catalog, test/db/console-catalog)",
  "POST /v1/admin/catalog/level-titles/revert":
    "active platform admins only (walked below); puts back the set before the latest catalog change through admin_level_titles_save, audited as a revert; idempotency key; 120 an hour per admin (test/console/catalog, test/db/console-catalog)",
  "POST /v1/admin/players/search":
    "active platform admins only (walked below); console_player_search re-reads the admin (QE403); a folded username prefix or an exact phone or email (the text in the body, never the URL), masked contacts, tombstones never found; not idempotent on purpose (no contact kept or replayed); audited with how, how many and the ids, never the text; 30 a minute per admin (test/console/players, test/db/console-players)",
  "GET /v1/admin/players/:playerId":
    "active platform admins only (walked below); console_player_record re-reads the admin; read only, masked contacts, an erased account shows its id and dates only; every look audited (ids only); 120 a minute per admin (test/console/players, test/db/console-players)",
  "GET /v1/admin/players/:playerId/ledger":
    "active platform admins only (walked below); console_player_ledger re-reads the admin; 50 entries a page, actor as a kind only, no ledger note; every page audited; 120 a minute per admin (test/console/players, test/db/console-players)",
  "GET /v1/admin/players/:playerId/pending":
    "active platform admins only (walked below); console_player_pending re-reads the admin (QE403); a tombstone or unknown id PA404; event and prize names only; 120 a minute per admin (test/console/data-requests, test/db/data-requests)",
  "POST /v1/admin/players/:playerId/data-export":
    "active platform admins only (walked below); console_player_export re-reads the admin, reason code and an opaque case reference (DR400), a tombstone PA404; audited with the case, never a value from the file; not idempotent on purpose (no copy kept or replayed); no-store attachment; 10 an hour per admin (test/console/data-requests, test/db/data-requests)",
  "POST /v1/admin/players/:playerId/erase":
    "active platform admins only (walked below); admin_erase_player re-reads the admin, the case (DR400) and the username typed (DR409), the deletion challenges then the player locked in erase_player's order; pending handovers need the forfeit; already_deleted on a repeat; Idempotency-Key, audited with the admin; the player's stored answers forgotten; 10 an hour per admin (test/console/data-requests, test/db/data-requests)",
  "POST /v1/admin/players/:playerId/contact":
    "active platform admins only (walked below); console_player_contact re-reads the admin, reason code and note required (PA400), an action row and an audit entry on every call; not idempotent on purpose (no contact kept or replayed); 20 an hour per admin (test/console/players, test/db/console-players)",
  "POST /v1/admin/players/:playerId/username":
    "active platform admins only (walked below); admin_rename_player re-reads the admin, reason required, the player's row locked, the shared username rules and lists, the old name retired, the player told; Idempotency-Key, audited (ids only); 30 an hour per admin with resets (test/console/players, test/db/console-players)",
  "POST /v1/admin/players/:playerId/reset-sign-in":
    "active platform admins only (walked below); admin_reset_player_sign_in re-reads the admin, reason required; only removes access (tokens, codes, push devices, the cutoff; the contacts' code throttles cleared); returns no code, contact or token; Idempotency-Key, audited (ids only); 30 an hour per admin with renames (test/console/players, test/db/console-players)",
  "POST /v1/admin/players/:playerId/give-back-contact":
    "active platform admins only (walked below); admin_contact_return_open re-reads the admin, reason and note required, the player's row locked; changes nothing on the account; the link goes to the named contact alone, never into the answer, a log or the record; Idempotency-Key, every try audited (ids, kind and outcome only); 5 tries a player a day, 30 an hour per admin with renames and resets (test/console/contact-return, test/db/contact-return)",
  "POST /v1/account-back/view":
    "bound to the one way back its secret token opens; the masked contact only; changes nothing; unknown links are counted per address (test/players/contact-return, test/db/contact-return)",
  "POST /v1/account-back/confirm":
    "bound to the one way back its secret token opens; one use, 24 hours; gives that contact back to that account alone and ends its sign-ins; unknown links are counted per address (test/players/contact-return, test/db/contact-return)",
  "POST /v1/admin/players/:playerId/ban":
    "active platform admins only (walked below); admin_ban_player re-reads the admin, a ban reason code and a note (PA400), the player locked, every way in ended, rankings repaired; never automatic, the only writer of banned with the lift; Idempotency-Key, audited (ids only); 20 an hour per admin with lifts (test/console/safety, test/db/player-safety)",
  "POST /v1/admin/players/:playerId/achievement-tiers/revoke":
    "active platform admins only (walked below); admin_revoke_tiers re-reads the admin, a reason code and a note (PA400), 1 to 15 earned tiers of a banned player; the player and its XP row locked; an append-only mark, the earned rows and paid XP untouched; Idempotency-Key, audited (ids and tiers only); 30 an hour per admin with player changes (test/console/safety, test/db/console-catalog-xp)",
  "POST /v1/admin/players/:playerId/achievement-tiers/restore":
    "active platform admins only (walked below); admin_restore_tiers re-reads the admin, a reason code and a note (PA400), 1 to 15 revoked tiers; their items are given at the next sync; Idempotency-Key, audited (ids and tiers only); 30 an hour per admin with player changes (test/console/safety, test/db/console-catalog-xp)",
  "POST /v1/admin/players/:playerId/lift-ban":
    "active platform admins only (walked below); admin_lift_ban re-reads the admin, a reason code and a note; restores the account, the token cutoff stays; Idempotency-Key, audited (ids only); 20 an hour per admin with bans (test/console/safety, test/db/player-safety)",
  "GET /v1/admin/words":
    "active platform admins only (walked below); console_words re-reads the admin; 50 list words a page with filters, no player data; 120 a minute per admin (test/console/safety, test/db/player-safety)",
  "POST /v1/admin/words":
    "active platform admins only (walked below); admin_word_add re-reads the admin, folds the word, the table's CHECK refuses non-letters (WL400); audited with the word; Idempotency-Key; 60 changes an hour per admin (test/console/safety, test/db/player-safety)",
  "DELETE /v1/admin/words/:word":
    "active platform admins only (walked below); admin_word_remove re-reads the admin; a list word, not personal data, may sit in the URL; audited; Idempotency-Key; 60 changes an hour per admin (test/console/safety, test/db/player-safety)",
  "GET /v1/admin/name-allow":
    "active platform admins only (walked below); console_name_allow re-reads the admin; 50 allow words a page with filters, no player data; the word lists' 120 reads a minute per admin (test/console/safety, test/db/name-allow-console)",
  "POST /v1/admin/name-allow":
    "active platform admins only (walked below); admin_name_allow_add re-reads the admin, folds the word as the full-name check does, refuses a non-word (WA400), a list entry or one with an affix the check strips (WA409) and a word that lets a corpus abusive name through (WA422); audited with the word; Idempotency-Key; the word lists' 60 changes an hour per admin (test/console/safety, test/db/name-allow-console)",
  "DELETE /v1/admin/name-allow/:word":
    "active platform admins only (walked below); admin_name_allow_remove re-reads the admin; an allow word, a list entry and not a player's, may sit in the URL; audited; Idempotency-Key; the word lists' 60 changes an hour per admin (test/console/safety, test/db/name-allow-console)",
  "GET /v1/admin/retired-usernames":
    "active platform admins only (walked below); console_retired_usernames re-reads the admin; folded names with no player id; 120 a minute per admin (test/console/safety, test/db/player-safety)",
  "POST /v1/admin/retired-usernames/release":
    "active platform admins only (walked below); admin_unretire_username re-reads the admin; the name in the body, never the URL, and never in the audit; Idempotency-Key; 60 changes an hour per admin (test/console/safety, test/db/player-safety)",
  "GET /v1/admin/tickets":
    "active platform admins only (walked below); exactly the tickets with queue = 'questify', the admin checked again (app_admin_id), every read audited per event shown ; 120 a minute per admin (test/tickets/center, test/db/tickets-center)",
  "GET /v1/admin/tickets/:ticketId":
    "active platform admins only (walked below); a ticket in Questify's queue only, any other id the same 404; audited with the event's ids ; 120 a minute per admin (test/tickets/center, test/db/tickets-center)",
  "POST /v1/admin/tickets/:ticketId/answer":
    "active platform admins only (walked below); a ticket in Questify's queue only, once; audited without the text ; 120 a minute per admin (test/tickets/center, test/db/tickets-center)",
  "POST /v1/admin/tickets/:ticketId/return":
    "active platform admins only (walked below); an escalated ticket in Questify's queue only; audited without the note ; 120 a minute per admin (test/tickets/center, test/db/tickets-center)",
  "GET /v1/quests/:questId/vote":
    "the calling player's own options and choice, through member_vote; only a quest they may play (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/quests/:questId/vote":
    "the calling player's own active enrollment in the quest's event only; one vote, checked by vote_quest (test/plays/routes, test/db/vote-quiz)",
  "GET /v1/quests/:questId/poll":
    "the calling player's own view of a live poll they may see, through member_poll; counts only when its policy allows, through poll_results, never who voted (test/plays/polls, test/db/live-polls)",
  "GET /v1/events/:eventId/live":
    "the calling player's own live state, through live_state; anyone not an active member gets the same empty answer, naming no event (test/plays/polls, test/db/live-polls)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/send":
    "members inside their event limit; a live poll of that event only, through send_poll (test/plays/polls, test/db/live-polls)",
  "POST /v1/organizers/:organizerId/events/:eventId/quests/:questId/close":
    "members inside their event limit; a live poll of that event only, through close_poll (test/plays/polls, test/db/live-polls)",
  "GET /v1/quests/:questId/quiz":
    "the calling player's own attempt only, through member_quiz; never a right answer before it was answered or closed (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/quests/:questId/quiz/start":
    "the calling player's own attempt in a quest they may play, through quiz_start (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/quests/:questId/quiz/next":
    "the calling player's own attempt only, through quiz_next (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/quests/:questId/quiz/answer":
    "the calling player's own attempt only, one try per question, through quiz_answer (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/steps/:stepId/stamp":
    "the calling player's own active enrollment in the step's event only; the code is bound to the step in the path, then stamp_step checks the rest (test/plays/passport, test/db/passport)",
  "POST /v1/categories/:categoryId/reveal":
    "the calling player's own active enrollment in the category's event only; the code is bound to the category in the path before any read, then reveal_category checks the rest (test/reveal, test/db/categories-hidden)",
  "GET /v1/quests/:questId/passport":
    "the calling player's own view only, through member_passport: the steps and which they stamped; never a step's code (test/plays/passport, test/db/passport)",
  "GET /v1/quests/:questId/survey":
    "the calling player's own view only, through member_survey: the questions and whether they answered; never anyone's answers (test/plays/survey-share, test/db/challenge-survey-share)",
  "POST /v1/events/:eventId/cheers":
    "the calling player's own active enrollment in that event only, a live moment and the per-minute limit, all checked by send_cheer; one of five fixed reactions, no text, no points (cheers database and HTTP suites)",
  "GET /v1/quests/:questId/rating":
    "the calling player's own active enrollment in the quest's event only, through member_quest_rating: whether ratings are on and their own thumb, nothing about anyone else (test/ratings/routes, test/db/ratings-survey-results)",
  "PUT /v1/quests/:questId/rating":
    "the calling player's own active enrollment in the quest's event only, a quest they completed and an event whose owner turned ratings on, checked by rate_quest; a thumb or a skip, no points (test/ratings/routes, test/db/ratings-survey-results)",
  "POST /v1/quests/:questId/survey":
    "the calling player's own active enrollment in the quest's event only; one response, checked by submit_survey (test/plays/survey-share, test/db/challenge-survey-share)",
  "GET /v1/quests/:questId/share":
    "the calling player's own view only, through member_share; absent while share quests are off (test/plays/survey-share, test/db/challenge-survey-share)",
  "POST /v1/quests/:questId/share":
    "the calling player's own active enrollment in the quest's event only; once, refused while share quests are off, through share_quest (test/plays/survey-share, test/db/challenge-survey-share)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests/:questId/survey":
    "members inside their event limit; results of a survey quest of that event only, names not shown, through survey_summary (test/plays/survey-share, test/db/challenge-survey-share)",
  "GET /v1/organizers/:organizerId/events/:eventId/quests/:questId/votes":
    "members inside their event limit; counts of a vote quest of that event only, never who voted (test/plays/routes, test/db/vote-quiz)",
  "POST /v1/operator/scan/practice":
    "only an operator of the quest's event with the scan ability, inside their quest limit; the real door undone in the database and the transaction always rolled back, so nothing is written; names only that event's players (test/operators/practice, test/db/practice-scan)",
  "GET /v1/operator/events/:eventId/stations/:questId/today":
    "only an operator of that event, a station quest of that event inside their quest limit; counts only ; 60 a minute per operator (test/operators/practice, test/db/practice-scan)",
  "POST /v1/operator/scan":
    "only an operator of the quest's event with the scan ability, inside their quest limit; names only that event's players; never a score or balance (test/operators/operators, test/db/operators)",
  "POST /v1/me/contact/code":
    "starts a change for the bearer only; start_contact_change is bound to the session and never says whether another account has the contact (test/players/contact, test/db/contact-change)",
  "POST /v1/me/contact/verify":
    "changes the bearer's own contact only, through confirm_contact_change bound to the session (test/players/contact, test/db/contact-change)",
  "POST /v1/me/data-export":
    "the bearer's own data only: own_data_export reads app_player_id() bound to the session, an active account only (DR404); 3 a day in the database, 5 an hour per player; not idempotent on purpose (no copy kept or replayed); no-store attachment, audited, a notice to the player (test/players/data-export, test/db/data-requests)",
  "POST /v1/me/deletion/code":
    "sends a deletion code to the bearer's own contact only, read through own_deletion_contact bound to the session (test/deletion/deletion, test/db/account-deletion)",
  "POST /v1/me/acceptances":
    "records the bearer's own acceptances only, through accept_player_documents bound to the session (test/players/legal, test/db/player-legal)",
  "PATCH /v1/me":
    "the bearer's own avatar and username only; renames go through rename_player, bound to the session (test/players/profile, test/db/usernames)",
  "POST /v1/auth/code":
    "player sign-in; opens a challenge for the contact in the body, the same answer for every contact (test/players/sign-in)",
  "POST /v1/auth/resend": "bound to its own challenge token (test/players/sign-in)",
  "POST /v1/auth/verify":
    "bound to its own challenge token and code; the player comes from the database (test/players/sign-in)",
  "POST /v1/deletion/code":
    "answers the same for any contact and sends the code only to the contact's own phone or email; the code is useless without it (test/deletion/deletion, test/db/account-deletion)",
  "POST /v1/deletion/verify":
    "bound to its own challenge token and code; the player comes from the database (test/deletion/deletion, test/db/account-deletion)",
  "POST /v1/deletion/confirm":
    "bound to the single-use deletion token a right code made; erase_player derives the player from it (test/deletion/deletion, test/db/account-deletion)",
  "POST /v1/auth/signup": "bound to the signup token a verified code made (test/players/sign-in)",
  "POST /v1/auth/refresh": "bound to the refresh token's own family (test/players/sign-in)",
  "POST /v1/auth/logout": "ends only the presented refresh token's family (test/players/sign-in)",
  "GET /v1/organizers/:organizerId/events/:eventId/activation":
    "members of that organizer within their event limit; another organizer's event answers 404 (test/activation/activation)",
  "POST /v1/organizers/:organizerId/events/:eventId/activation":
    "the organizer's owner only (walked below); request_event_activation checks the owner again and audits (test/activation/activation, test/db/activation)",
  "DELETE /v1/organizers/:organizerId/events/:eventId/activation":
    "the organizer's owner only (walked below); withdraw_event_activation checks the owner again (test/activation/activation, test/db/activation)",
  "GET /v1/admin/activation-requests":
    "active platform admins only: anyone else 404 (walked below); every organizer by design (test/activation/activation)",
  "GET /v1/admin/events":
    "active platform admins only (walked below); finds an event by its join code (test/activation/activation)",
  "GET /v1/admin/events/:eventId":
    "active platform admins only (walked below) (test/activation/activation)",
  "POST /v1/admin/events/:eventId/activate":
    "active platform admins only (walked below); activate_event checks the account again (app_admin_id) and audits (test/activation/activation, test/db/activation)",
  "POST /v1/admin/events/:eventId/reject":
    "active platform admins only (walked below); the definer checks again and audits (test/db/activation)",
  "PUT /v1/admin/events/:eventId/limit":
    "active platform admins only (walked below); the definer checks again and audits (test/db/activation)",
  "PUT /v1/admin/events/:eventId/addons/:feature":
    "active platform admins only (walked below); the settings service and the entitlement policy check the admin; closes the event's open Ask Questify request in the same transaction (admin policy), audited; 120 changes an hour per admin (test/settings, test/events/feature-layers)",
  "GET /v1/admin/feature-requests":
    "active platform admins only (walked below); read only; open Ask Questify requests whose add-on is still locked, oldest first, 50 a page, with business names only (event and organizer), no person; the policy checks the admin again (app_admin_id); 60 a minute per admin (test/events/feature-layers)",
  "POST /v1/admin/feature-requests/:requestId/decline":
    "active platform admins only (walked below); declines one open request (404 when none is open by that id); the policy checks the admin again (app_admin_id); audited; 120 changes an hour per admin (test/events/feature-layers)",
  "DELETE /v1/admin/events/:eventId/addons/:feature":
    "active platform admins only (walked below); the settings service and the entitlement policy check the admin (test/settings)",
};

const PUBLIC_ROUTES = [
  "GET /healthz",
  "GET /readyz",
  "GET /v1/cities",
  "GET /v1/config",
  "GET /v1/help",
  "GET /v1/interests",
  "GET /v1/legal",
  "GET /v1/legal/:document",
  "GET /v1/media/*",
  "GET /v1/public/events",
  "GET /v1/public/events/:joinCode",
  "GET /v1/public/events/:joinCode/images/:kind",
  "GET /v1/public/events/:joinCode/quests",
  "GET /v1/public/events/:joinCode/rules",
  "GET /v1/public/logos/:logoId",
  "GET /v1/support-contact",
  "GET /v1/translations",
  "POST /v1/account-back/confirm",
  "POST /v1/account-back/view",
  "POST /v1/auth/code",
  "POST /v1/auth/logout",
  "POST /v1/auth/refresh",
  "POST /v1/auth/resend",
  "POST /v1/auth/signup",
  "POST /v1/auth/verify",
  "POST /v1/deletion/code",
  "POST /v1/deletion/confirm",
  "POST /v1/deletion/verify",
  "POST /v1/device/pairing",
  "POST /v1/public/invitation-open",
  "POST /v1/public/marketing/opt-out",
  "POST /v1/public/survey-results",
  "POST /v1/staff/auth/code",
  "POST /v1/staff/auth/email-change/confirm",
  "POST /v1/staff/auth/email-change/stop",
  "POST /v1/staff/auth/email-change/view",
  "POST /v1/staff/auth/password",
  "POST /v1/staff/auth/resend",
  "POST /v1/staff/auth/reset/confirm",
  "POST /v1/staff/auth/reset/request",
  "POST /v1/staff/auth/sign-up",
  "POST /v1/staff/auth/sign-up/code",
  "POST /v1/staff/auth/sign-up/resend",
  "POST /v1/staff/invites/accept-new",
  "POST /v1/staff/invites/inspect",
];

/**
 * Every `access: "player"` GET, each read for whether it writes (T-803 P2): the web forwarder does not check `Origin` on
 * a GET, and a sibling subdomain is the same site for `SameSite=Strict`, so a player GET must change nothing. A new
 * player GET fails here until it is read the same way; one that writes is a POST.
 */
// Read 2026-11-10: every SQL function these reach is STABLE in its latest definition and no handler writes in TS, apart
// from throttle windows (a miss budget) and one cache repair: the ranking marks `ranking_repair` when its Redis copy is
// bad (mark_ranking_repair, 0095), which changes nothing a player sees. Operator paths are also refused to a player
// cookie by the forwarder (Q-755).
const PLAYER_READS: readonly string[] = [
  "/v1/events/:eventId/activity",
  "/v1/events/:eventId/announcements",
  "/v1/events/:eventId/config",
  "/v1/events/:eventId/held-prizes",
  "/v1/events/:eventId/home",
  "/v1/events/:eventId/live",
  "/v1/events/:eventId/images/:imageId",
  "/v1/events/:eventId/photo-wall",
  "/v1/events/:eventId/maps",
  "/v1/events/:eventId/quests",
  "/v1/events/:eventId/ranking",
  "/v1/events/:eventId/recap",
  "/v1/events/:eventId/results",
  "/v1/events/:eventId/review-codes",
  "/v1/events/:eventId/rules",
  "/v1/events/:eventId/sessions",
  "/v1/events/:eventId/shop",
  "/v1/events/:eventId/sponsors",
  "/v1/events/:eventId/submissions/mine",
  "/v1/events/:eventId/tickets/mine",
  "/v1/me",
  "/v1/me/achievements",
  "/v1/me/blocks",
  "/v1/me/daily",
  "/v1/me/desk-items",
  "/v1/me/devices",
  "/v1/me/event-history",
  "/v1/me/events",
  "/v1/me/for-you",
  "/v1/me/invitations",
  "/v1/me/live-code",
  "/v1/me/locker",
  "/v1/me/marketing",
  "/v1/me/notifications",
  "/v1/me/operator-events",
  "/v1/me/passport/:eventId/logo",
  "/v1/me/preferences",
  "/v1/me/push-topics",
  "/v1/me/qr",
  "/v1/me/questify-quests",
  "/v1/me/rewards",
  "/v1/me/tickets",
  "/v1/meet-passes/:passId",
  "/v1/operator/desk/sales/:saleId",
  "/v1/operator/events/:eventId/award",
  "/v1/operator/events/:eventId/desk",
  "/v1/operator/events/:eventId/desk/waiting",
  "/v1/operator/events/:eventId/devices",
  "/v1/operator/events/:eventId/inbox",
  "/v1/operator/events/:eventId/inbox/count",
  "/v1/operator/events/:eventId/nfc-tags",
  "/v1/operator/events/:eventId/quests/:questId/screen-code",
  "/v1/operator/events/:eventId/sessions",
  "/v1/operator/events/:eventId/stations",
  "/v1/operator/events/:eventId/stations/:questId/today",
  "/v1/operator/events/:eventId/submissions",
  "/v1/operator/events/:eventId/tickets/:ticketId",
  "/v1/operator/redemptions/:redemptionId",
  "/v1/players/:username",
  "/v1/questify/ranking",
  "/v1/quests/:questId/game",
  "/v1/quests/:questId/passport",
  "/v1/quests/:questId/poll",
  "/v1/quests/:questId/quiz",
  "/v1/quests/:questId/rating",
  "/v1/quests/:questId/share",
  "/v1/quests/:questId/survey",
  "/v1/quests/:questId/vote",
  "/v1/rehearsals/:code",
];

const MISSING = "00000000-0000-4000-8000-000000000000";

/** An error answer without its request id, which differs on every request. */
const shape = (body: string) => {
  const { requestId: _requestId, ...rest } = JSON.parse(body) as Record<string, unknown>;
  return rest;
};

describe.skipIf(TEST_DATABASE_URL === undefined)("route isolation", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    test = await startApp(db);
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const routes = (access?: "public" | "staff" | "member" | "owner" | "admin") =>
    test.app.routeInventory.filter(
      (route) => route.method !== "HEAD" && (access === undefined || route.access === access),
    );

  const call = async (
    route: { method: string; url: string },
    organizerId: string,
    cookie: string,
  ): Promise<LightMyRequestResponse> =>
    test.app.inject({
      method: route.method as "GET" | "POST" | "PATCH" | "DELETE",
      url: route.url.replace(":organizerId", organizerId).replace(/:[a-zA-Z]+/g, MISSING),
      headers: withSession(cookie),
      ...(route.method === "GET" ? {} : { payload: {} }),
    });

  const sessionIdsOf = async (staffUserId: string): Promise<string[]> =>
    (
      await db.owner.query<{ id: string }>(
        "SELECT id FROM staff_session WHERE staff_user_id = $1 AND revoked_at IS NULL",
        [staffUserId],
      )
    ).rows.map((row) => row.id);

  const throttleRows = async () =>
    Number(
      (await db.owner.query<{ n: string }>("SELECT count(*) AS n FROM auth_throttle")).rows[0]?.n,
    );

  const stillSignedIn = async (cookie: string) =>
    (await test.app.inject({ url: "/v1/staff/me", headers: withSession(cookie) })).statusCode;

  describe("every route is accounted for", () => {
    it("lists each route with how it keeps callers apart", () => {
      expect(
        routes()
          .map((route) => `${route.method} ${route.url}`)
          .toSorted(),
      ).toEqual(Object.keys(ROUTES).toSorted());
    });

    it("has exactly these public routes and nothing else open", () => {
      expect(
        routes("public")
          .map((route) => `${route.method} ${route.url}`)
          .toSorted(),
      ).toEqual(PUBLIC_ROUTES);
    });

    it("has only these player GETs, each read to write nothing (the forwarder checks no Origin on a GET)", () => {
      expect(
        test.app.routeInventory
          .filter((route) => route.method === "GET" && route.access === "player")
          .map((route) => route.url)
          .toSorted(),
      ).toEqual([...PLAYER_READS].toSorted());
    });

    it("keeps staff routes under /v1/staff, where the session check runs", () => {
      for (const route of routes("staff")) {
        expect(route.url.startsWith("/v1/staff/"), route.url).toBe(true);
      }
    });
  });

  describe("outsider (no session)", () => {
    it("answers 401 with no-store on every staff route", async () => {
      const closed = [
        ...routes("staff"),
        ...routes("member"),
        ...routes("owner"),
        ...routes("admin"),
      ];
      expect(closed.length).toBeGreaterThanOrEqual(4);
      for (const route of closed) {
        const response = await test.app.inject({
          method: route.method as "GET" | "POST" | "DELETE",
          url: route.url.replace(":id", MISSING).replace(":organizerId", MISSING),
          headers: browserHeaders(),
        });
        expect(response.statusCode, `${route.method} ${route.url}`).toBe(401);
        expect(response.headers["cache-control"]).toBe("no-store");
      }
    });

    it("gets the security headers on every public route and on a refusal of each guarded kind (ADR-700)", async () => {
      const guarded = new Map<string | undefined, { method: string; url: string }>();
      for (const route of routes()) {
        if (route.access !== "public" && !guarded.has(route.access)) {
          guarded.set(route.access, route);
        }
      }
      expect(guarded.size).toBeGreaterThanOrEqual(5);
      for (const route of [...routes("public"), ...guarded.values()]) {
        const response = await test.app.inject({
          method: route.method as "GET" | "POST",
          url: route.url.replace(/:[a-zA-Z]+/g, MISSING),
          headers: browserHeaders(),
          ...(route.method === "GET" ? {} : { payload: {} }),
        });
        const label = `${route.method} ${route.url} ${response.statusCode}`;
        expect(response.headers["strict-transport-security"], label).toBe(
          "max-age=31536000; includeSubDomains",
        );
        expect(response.headers["x-content-type-options"], label).toBe("nosniff");
        expect(response.headers["content-security-policy"], label).toBe(
          "default-src 'none'; frame-ancestors 'none'",
        );
      }
    });

    it("refuses a poisoned body or a bad query before writing any throttle row (V15.3.6)", async () => {
      const before = await throttleRows();
      for (const url of [
        "/v1/auth/code",
        "/v1/auth/code?phone=1&phone=2",
        "/v1/public/invitation-open",
      ]) {
        for (const payload of [
          '{"__proto__": {"x": 1}}',
          '{"constructor": {"prototype": {"x": 1}}}',
        ]) {
          const response = await test.app.inject({
            method: "POST",
            url,
            headers: { "content-type": "application/json" },
            payload,
          });
          expect(response.statusCode, `${url} ${payload}`).toBe(400);
        }
      }
      const unshaped = await test.app.inject({
        method: "POST",
        url: "/v1/auth/code?channel=sms&channel=email",
        payload: { phone: ["0500000000", "0500000001"] },
      });
      expect(unshaped.statusCode).toBe(400);
      expect(await throttleRows()).toBe(before);
    });

    it("cannot tell another organizer's private event from one that does not exist", async () => {
      const hidden = await test.app.inject({ url: `/v1/config?event=${ids.eventB}` });
      const missing = await test.app.inject({ url: `/v1/config?event=${MISSING}` });
      expect(hidden.statusCode).toBe(404);
      expect(missing.statusCode).toBe(404);
      expect(shape(hidden.body)).toEqual(shape(missing.body));
    });
  });

  describe("one staff member against another", () => {
    let cookieA = "";
    let cookieB = "";
    let staffA = "";
    let staffB = "";

    beforeAll(async () => {
      staffA = await createStaff(db.owner, { email: "owner@najd.test" });
      staffB = await createStaff(db.owner, { email: "owner@tabuk.test" });
      await db.owner.query(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')",
        [ids.orgA, staffA, ids.orgB, staffB],
      );
      cookieA = await signInFully(test, "owner@najd.test");
      cookieB = await signInFully(test, "owner@tabuk.test");
    });

    it("shows A only A's account and organizer", async () => {
      const me = await test.app.inject({ url: "/v1/staff/me", headers: withSession(cookieA) });
      expect(me.statusCode).toBe(200);
      const body = me.json<{ id: string; memberships: { organizerId: string }[] }>();
      expect(body.id).toBe(staffA);
      expect(body.memberships.map((membership) => membership.organizerId)).toEqual([ids.orgA]);
      expect(me.body).not.toContain(staffB);
      expect(me.body).not.toContain(ids.orgB);
    });

    it("lists only A's own sessions", async () => {
      const list = await test.app.inject({
        url: "/v1/staff/sessions",
        headers: withSession(cookieA),
      });
      expect(list.statusCode).toBe(200);
      const listed = list.json<{ sessions: { id: string }[] }>().sessions.map((s) => s.id);
      expect(listed.toSorted()).toEqual((await sessionIdsOf(staffA)).toSorted());
      for (const id of await sessionIdsOf(staffB)) {
        expect(list.body).not.toContain(id);
      }
    });

    it("cannot end B's session: 404 like a missing one, and B stays signed in", async () => {
      const [sessionB] = await sessionIdsOf(staffB);
      expect(sessionB).toBeDefined();
      const attempt = await test.app.inject({
        method: "DELETE",
        url: `/v1/staff/sessions/${sessionB}`,
        headers: withSession(cookieA),
      });
      const missing = await test.app.inject({
        method: "DELETE",
        url: `/v1/staff/sessions/${MISSING}`,
        headers: withSession(cookieA),
      });
      expect(attempt.statusCode).toBe(404);
      expect(missing.statusCode).toBe(404);
      expect(shape(attempt.body)).toEqual(shape(missing.body));
      expect(await stillSignedIn(cookieB)).toBe(200);
    });

    it("signing out ends only A's own session", async () => {
      const out = await test.app.inject({
        method: "POST",
        url: "/v1/staff/auth/sign-out",
        headers: withSession(cookieA),
      });
      expect(out.statusCode).toBe(204);
      expect(await stillSignedIn(cookieA)).toBe(401);
      expect(await stillSignedIn(cookieB)).toBe(200);
    });
  });

  describe("console routes", () => {
    it("keeps every /v1/admin/ route admin-only and answers any other signed-in person 404", async () => {
      await createStaff(db.owner, { email: "not-an-admin@najd.test" });
      await createStaff(db.owner, { email: "retired-admin@questify.test", admin: true });
      const cookie = await signInFully(test, "not-an-admin@najd.test");
      const retired = await signInFully(test, "retired-admin@questify.test");
      await db.owner.query(
        "UPDATE staff_user SET platform_role = 'none' WHERE email = 'retired-admin@questify.test'",
      );
      const consoleRoutes = routes().filter((route) => route.url.startsWith("/v1/admin/"));
      expect(consoleRoutes.length).toBeGreaterThanOrEqual(8);
      for (const route of consoleRoutes) {
        expect(route.access, `${route.method} ${route.url}`).toBe("admin");
        for (const seat of [cookie, retired]) {
          const response = await test.app.inject({
            method: route.method as "GET" | "POST" | "PUT" | "DELETE",
            url: route.url.replace(/:[a-zA-Z]+/g, MISSING),
            headers: withSession(seat, { "idempotency-key": MISSING }),
            ...(route.method === "GET" ? {} : { payload: {} }),
          });
          expect(response.statusCode, `${route.method} ${route.url}`).toBe(404);
          expect(response.headers["cache-control"]).toBe("no-store");
        }
      }
    }, 120_000);
  });

  describe("organizer routes", () => {
    let ownerCookie = "";
    let editorCookie = "";
    let strangerCookie = "";

    beforeAll(async () => {
      const ownerId = await createStaff(db.owner, { email: "boss@najd-team.test" });
      const editorId = await createStaff(db.owner, { email: "editor@najd-team.test" });
      const strangerId = await createStaff(db.owner, { email: "boss@tabuk-team.test" });
      const org = (
        await db.owner.query<{ id: string }>(
          "INSERT INTO organizer (name, slug) VALUES ('Team Co', 'team-co') RETURNING id",
        )
      ).rows[0]?.id;
      await db.owner.query(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'editor'), ($4, $5, 'editor')",
        [org, ownerId, editorId, ids.orgB, strangerId],
      );
      organizerOfTeam = org ?? "";
      ownerCookie = await signInFully(test, "boss@najd-team.test");
      editorCookie = await signInFully(test, "editor@najd-team.test");
      strangerCookie = await signInFully(test, "boss@tabuk-team.test");
    });

    let organizerOfTeam = "";

    it("declares every route under /v1/organizers as member or owner", () => {
      const organizerRoutes = routes().filter((route) => route.url.startsWith("/v1/organizers/"));
      expect(organizerRoutes.length).toBeGreaterThan(0);
      for (const route of organizerRoutes) {
        expect(["member", "owner"], `${route.method} ${route.url}`).toContain(route.access);
      }
    });

    it("answers a member of another organizer exactly like a missing organizer: 404", async () => {
      for (const route of [...routes("member"), ...routes("owner")]) {
        const [other, missing, malformed] = await Promise.all([
          call(route, organizerOfTeam, strangerCookie),
          call(route, MISSING, strangerCookie),
          call(route, "not-a-uuid", strangerCookie),
        ]);
        expect(other.statusCode, `${route.method} ${route.url}`).toBe(404);
        expect(shape(other.body)).toEqual(shape(missing.body));
        expect(malformed.statusCode).toBe(404);
      }
    }, 120_000);

    it("refuses an editor every owner route with 403", async () => {
      for (const route of routes("owner")) {
        const response = await call(route, organizerOfTeam, editorCookie);
        expect(response.statusCode, `${route.method} ${route.url}`).toBe(403);
        expect(response.json()).toMatchObject({ code: "owner_only" });
      }
    });

    it("shows the team to its members, owner first, with emails and no other account fields", async () => {
      for (const cookie of [ownerCookie, editorCookie]) {
        const response = await test.app.inject({
          url: `/v1/organizers/${organizerOfTeam}/members`,
          headers: withSession(cookie),
        });
        expect(response.statusCode).toBe(200);
        expect(response.headers["cache-control"]).toBe("no-store");
        const body = response.json<{
          members: { email: string; role: string }[];
          invites: unknown[];
        }>();
        expect(body.members.map((member) => [member.email, member.role])).toEqual([
          ["boss@najd-team.test", "owner"],
          ["editor@najd-team.test", "editor"],
        ]);
        expect(response.body).not.toContain("argon2");
        expect(response.body).not.toContain("tabuk");
      }
    });
  });
});

describe.skipIf(TEST_DATABASE_URL === undefined)("refused access is logged (ADR-703)", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let strangerId = "";
  let cookie = "";
  const lines: Record<string, unknown>[] = [];

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    test = await startApp(db, {
      level: "warn",
      stream: { write: (line: string) => void lines.push(JSON.parse(line)) },
    });
    strangerId = await createStaff(db.owner, { email: "member@tabuk-only.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [ids.orgB, strangerId],
    );
    cookie = await signInFully(test, "member@tabuk-only.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  it("writes exactly one authz.denied line, with B's id and the route pattern, for every organizer-A and console route", async () => {
    const guarded = test.app.routeInventory.filter(
      (route) =>
        route.method !== "HEAD" &&
        (route.url.startsWith("/v1/organizers/:organizerId") || route.url.startsWith("/v1/admin/")),
    );
    expect(guarded.length).toBeGreaterThan(50);
    for (const route of guarded) {
      lines.length = 0;
      const label = `${route.method} ${route.url}`;
      const response = await test.app.inject({
        method: route.method as "GET" | "POST" | "PUT" | "DELETE",
        url: route.url.replace(":organizerId", ids.orgA).replace(/:[a-zA-Z]+/g, MISSING),
        headers: withSession(cookie, { "idempotency-key": MISSING }),
        ...(route.method === "GET" ? {} : { payload: {} }),
      });
      expect(response.statusCode, label).toBe(404);
      expect(response.json(), label).toMatchObject({ code: "not_found" });
      const denied = lines.filter((line) => line["event"] === "authz.denied");
      expect(denied, label).toHaveLength(1);
      expect(denied[0], label).toMatchObject({
        route: route.url,
        method: route.method,
        status: 404,
        actorKind: "staff",
        actorId: strangerId,
      });
      expect(JSON.stringify(denied), label).not.toContain(ids.orgA);
    }
  });

  it("writes none for a player asking about an event they never joined (Q-671 boundary)", async () => {
    const [player] = (
      await db.owner.query<{ id: string }>(
        "INSERT INTO player (username) VALUES ('denied_probe') RETURNING id",
      )
    ).rows;
    const token = randomBytes(32).toString("base64url");
    await db.owner.query(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [player?.id, createHash("sha256").update(token).digest()],
    );
    lines.length = 0;
    const response = await test.app.inject({
      url: `/v1/events/${ids.eventB}/config`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(404);
    expect(lines.filter((line) => line["event"] === "authz.denied")).toEqual([]);
  });
});
