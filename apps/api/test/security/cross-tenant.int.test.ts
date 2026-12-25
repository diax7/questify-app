import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import { createStaff } from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/**
 * The cross-tenant suite at the database (T-012, NFR-016): with the API's own role, organizer A (or staff member A,
 * or player A) can read, change, delete or forge none of B's rows. Every table must be classified below; a new
 * table fails the first test until someone decides whose it is and proves it here.
 */

type Fixtures = Readonly<{
  orgA: string;
  orgB: string;
  eventA: string;
  eventB: string;
  publicEventB: string;
  playerA: string;
  playerB: string;
  staffA: string;
  staffB: string;
  /** The General category of organizer B's private event. */
  categoryB: string;
}>;

type Seat = "organizer" | "staff" | "player";

type Probe = Readonly<{
  /** Who asks: a member of organizer A, staff member A on their own, or player A. */
  seat: Seat;
  /** The column that says whose a row is, from this seat's point of view. */
  column: string;
  mine: (f: Fixtures) => string;
  theirs: (f: Fixtures) => string;
  /** B's rows that A may read by design (public pages), as a filter on top of the column; none when absent. */
  publicRows?: (f: Fixtures) => Readonly<{ sql: string; values: unknown[] }>;
  /** Why A cannot read even its own rows by this column, when that is so. */
  ownRowsHidden?: string;
  /** An insert that claims B's ownership, and the wall expected to refuse it. */
  forge: (f: Fixtures) => Readonly<{ sql: string; values: unknown[] }>;
  forgeRefusedBy?: RegExp;
}>;

type Owned = Readonly<{
  probes: readonly Probe[];
  /**
   * Rows any caller may delete by design (a retention sweep), as a filter on columns prefixed by `row` ("" in a
   * query, "OLD." in a trigger); a bare delete must stop exactly there.
   */
  sweep?: (row: string) => string;
}>;

/** Each side's digital reward with one code, made with known ids: the organizer role cannot read `organizer_id` here. */
const CODE_REWARD_A = "c0de0000-0000-4000-8000-00000000000a";
const CODE_REWARD_B = "c0de0000-0000-4000-8000-00000000000b";

/** Each side's operator assignment, made with known ids for the quest-limit probe. */
const ASSIGNMENT_A = "0be7a000-0000-4000-8000-00000000000a";
const ASSIGNMENT_B = "0be7a000-0000-4000-8000-00000000000b";

const POLICY = /row-level security/;
const SIGNUP_A = "new.owner@najd.test";
const SIGNUP_B = "new.owner@tabuk.test";
/** Each seeded rehearsal has its own code (codes are unique across events). */
let rehearsalSeeds = 0;
const hash = () => `\\x${randomBytes(32).toString("hex")}`;
/** A call's SQLSTATE, or "none" when it succeeds. */
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => "none",
    (error: { code?: string }) => error.code,
  );

const OWNED: Readonly<Record<string, Owned>> = {
  organizer: {
    probes: [
      {
        seat: "organizer",
        column: "id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        publicRows: () => ({ sql: "true", values: [] }),
        forge: () => ({
          sql: "INSERT INTO organizer (name, slug) VALUES ('Forged', 'forged-org')",
          values: [],
        }),
        // Organizer rows are definer-only since 0114 (T-701): no INSERT or UPDATE right at all.
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  organizer_member: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
          values: [f.orgB, f.staffA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        publicRows: (f) => ({ sql: "id = $2", values: [f.publicEventB] }),
        forge: (f) => ({
          sql: "INSERT INTO event (organizer_id, join_code, name_en) VALUES ($1, 'FORGE1', 'Forged')",
          values: [f.orgB],
        }),
      },
    ],
  },
  category: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO category (event_id, name_en) VALUES ($1, 'Stolen')",
          values: [f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players read quests through their own API (T-105, T-114), not these tables",
        forge: (f) => ({
          sql: "INSERT INTO category (event_id, name_en) VALUES ($1, 'Mine now')",
          values: [f.eventA],
        }),
      },
    ],
  },
  quest: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO quest (event_id, category_id, type, title_en, points) VALUES ($1, $2, 'scan_qr', 'Stolen', 1)",
          values: [f.eventB, f.categoryB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players read quests through their own API (T-105, T-114), not these tables",
        forge: (f) => ({
          sql: "INSERT INTO quest (event_id, category_id, type, title_en, points) VALUES ($1, gen_random_uuid(), 'scan_qr', 'Mine now', 1)",
          values: [f.eventA],
        }),
      },
    ],
  },
  passport_step: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO passport_step (event_id, quest_id, name_en) VALUES ($1, gen_random_uuid(), 'Stolen')",
          values: [f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players read a passport's steps through member_passport (T-304b), not this table",
        forge: (f) => ({
          sql: "INSERT INTO passport_step (event_id, quest_id, name_en) VALUES ($1, gen_random_uuid(), 'Mine now')",
          values: [f.eventA],
        }),
      },
    ],
  },
  reward: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Stolen', 1, 1)",
          values: [f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players read the shop through event_shop and shop_rewards (T-201), not this table",
        forge: (f) => ({
          sql: "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Mine now', 1, 1)",
          values: [f.eventA],
        }),
      },
    ],
  },
  rank_prize: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO rank_prize (event_id, rank_from, rank_to, kind, name_en) VALUES ($1, 50, 50, 'experience', 'Stolen')",
          values: [f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players read prizes through event_results and the rules definers (T-214), not this table",
        forge: (f) => ({
          sql: "INSERT INTO rank_prize (event_id, rank_from, rank_to, kind, name_en) VALUES ($1, 50, 50, 'experience', 'Mine now')",
          values: [f.eventA],
        }),
      },
    ],
  },
  quest_item: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO quest_item (event_id, name_en, stock_total) VALUES ($1, 'Stolen', 1)",
          values: [f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players learn a quest item through own_quest_item, own_bonus and their redemptions (T-304d), not this table",
        forge: (f) => ({
          sql: "INSERT INTO quest_item (event_id, name_en, stock_total) VALUES ($1, 'Mine now', 1)",
          values: [f.eventA],
        }),
      },
    ],
  },
  redemption: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO redemption (organizer_id, event_id, enrollment_id, reward_id, price, idempotency_key, reserved_until) SELECT organizer_id, event_id, enrollment_id, reward_id, 1, 'forged', now() FROM redemption WHERE event_id = $1",
          values: [f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players read their reservations through my_redemptions (T-202), not this table",
        forge: (f) => ({
          sql: "INSERT INTO redemption (organizer_id, event_id, enrollment_id, reward_id, price, idempotency_key, reserved_until) VALUES ($1, $2, gen_random_uuid(), gen_random_uuid(), 1, 'forged', now())",
          values: [f.orgA, f.eventA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  reward_code: {
    probes: [
      {
        seat: "organizer",
        column: "reward_id",
        mine: () => CODE_REWARD_A,
        theirs: () => CODE_REWARD_B,
        forge: () => ({
          sql: "INSERT INTO reward_code (reward_id, code_cipher, code_hash) VALUES ($1, $2, $3)",
          values: [CODE_REWARD_B, Buffer.alloc(40), Buffer.alloc(32)],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "reward_id",
        mine: () => CODE_REWARD_A,
        theirs: () => CODE_REWARD_B,
        ownRowsHidden:
          "players see their own code through reserve_reward and my_redemptions (T-203), not this table",
        forge: () => ({
          sql: "INSERT INTO reward_code (reward_id, code_cipher, code_hash) VALUES ($1, $2, $3)",
          values: [CODE_REWARD_A, Buffer.alloc(40), Buffer.alloc(32)],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  staff_assignment: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO staff_assignment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
          values: [f.orgB, f.eventB, f.playerA],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "player A staffs no event; an operator reading their own row is in operators.int.test.ts",
        forge: (f) => ({
          sql: "INSERT INTO staff_assignment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
          values: [f.orgB, f.eventB, f.playerA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  staff_assignment_quest: {
    probes: [
      {
        seat: "organizer",
        column: "event_id",
        mine: (f) => f.eventA,
        theirs: (f) => f.eventB,
        forge: (f) => ({
          sql: "INSERT INTO staff_assignment_quest (assignment_id, event_id, quest_id) SELECT $1, event_id, id FROM quest WHERE event_id = $2",
          values: [ASSIGNMENT_B, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  operator_invite: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO operator_invite (organizer_id, event_id, kind, label, abilities, created_by, expires_at) VALUES ($1, $2, 'personal', 'Forged', '{scan_quests}', $3, now() + interval '1 day')",
          values: [f.orgB, f.eventB, f.staffA],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden:
          "players never read invites: they preview and claim through definers (T-204)",
        forge: (f) => ({
          sql: "INSERT INTO operator_invite (organizer_id, event_id, kind, label, abilities, created_by, expires_at) VALUES ($1, $2, 'personal', 'Forged', '{scan_quests}', $3, now() + interval '1 day')",
          values: [f.orgA, f.eventA, f.staffA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  quest_completion: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method, idempotency_key) SELECT organizer_id, event_id, id, gen_random_uuid(), 1, 'qr', 'forged' FROM enrollment WHERE event_id = $1",
          values: [f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method, idempotency_key) SELECT organizer_id, event_id, id, gen_random_uuid(), 1, 'qr', 'forged' FROM enrollment WHERE event_id = $1",
          values: [f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  change_set: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO change_set (organizer_id, event_id, created_by) VALUES ($1, $2, $3)",
          values: [f.orgB, f.eventB, f.staffA],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players never read change sets: they hold no staff seat (T-604b)",
        forge: (f) => ({
          sql: "INSERT INTO change_set (organizer_id, event_id, created_by) VALUES ($1, $2, $3)",
          values: [f.orgA, f.eventA, f.staffA],
        }),
      },
    ],
  },
  change_set_item: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO change_set_item (change_set_id, organizer_id, event_id, position, op, target, body) VALUES (gen_random_uuid(), $1, $2, 0, 'add', 'quest', '{}')",
          values: [f.orgB, f.eventB],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players never read change sets: they hold no staff seat (T-604b)",
        forge: (f) => ({
          sql: "INSERT INTO change_set_item (change_set_id, organizer_id, event_id, position, op, target, body) VALUES (gen_random_uuid(), $1, $2, 0, 'add', 'quest', '{}')",
          values: [f.orgA, f.eventA],
        }),
      },
    ],
  },
  event_setup: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_setup (event_id, organizer_id, updated_by) VALUES ($1, $2, $3)",
          values: [f.eventB, f.orgB, f.staffA],
        }),
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players never read setup progress: they hold no staff seat (T-605)",
        forge: (f) => ({
          sql: "INSERT INTO event_setup (event_id, organizer_id, updated_by) VALUES ($1, $2, $3)",
          values: [f.eventA, f.orgA, f.staffA],
        }),
      },
    ],
  },
  bulk_award: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO bulk_award (organizer_id, event_id, staff_user_id, amount, reason, requested, awarded, skipped, idempotency_key) VALUES ($1, $2, gen_random_uuid(), 5, 'forged', 0, 0, 0, 'forged')",
          values: [f.orgB, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players never read award reasons (T-207); the record names only the kind",
        forge: (f) => ({
          sql: "INSERT INTO bulk_award (organizer_id, event_id, staff_user_id, amount, reason, requested, awarded, skipped, idempotency_key) VALUES ($1, $2, gen_random_uuid(), 5, 'forged', 0, 0, 0, 'forged')",
          values: [f.orgA, f.eventA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  ledger_note: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO ledger_note (entry_id, organizer_id, event_id, reason) SELECT id, $1, $2, 'forged' FROM ledger_entry LIMIT 1",
          values: [f.orgB, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        ownRowsHidden: "players never read award reasons (T-207); the record names only the kind",
        forge: (f) => ({
          sql: "INSERT INTO ledger_note (entry_id, organizer_id, event_id, reason) SELECT id, $1, $2, 'forged' FROM ledger_entry LIMIT 1",
          values: [f.orgA, f.eventA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  ledger_entry: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor) VALUES ($1, $2, gen_random_uuid(), 'quest', 1000, 1000, 'player')",
          values: [f.orgB, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor) VALUES ($1, $2, gen_random_uuid(), 'quest', 1000, 1000, 'player')",
          values: [f.orgB, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  enrollment: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
          values: [f.orgB, f.publicEventB, f.playerA],
        }),
      },
      {
        seat: "player",
        column: "player_id",
        mine: (f) => f.playerA,
        theirs: (f) => f.playerB,
        forge: (f) => ({
          sql: "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
          values: [f.orgA, f.eventA, f.playerB],
        }),
      },
    ],
  },
  event_exclusion: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_exclusion (organizer_id, event_id, kind, value, created_by) VALUES ($1, $2, 'email_domain', 'forged.sa', $3)",
          values: [f.orgB, f.eventB, f.staffA],
        }),
        // Written only by add_exclusion and remove_exclusion, which check the owner (T-208).
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event_activation_request: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_activation_request (event_id, organizer_id, state) VALUES ($1, $2, 'pending')",
          values: [f.publicEventB, f.orgB],
        }),
        // Written only by request_event_activation and the console's definers (T-210).
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event_limit_alert: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_limit_alert (event_id, organizer_id, level, players) VALUES ($1, $2, 100, 1)",
          values: [f.publicEventB, f.orgB],
        }),
        // Written only by the limit trigger and set_event_player_limit (T-210).
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  content_hold: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO content_hold (kind, target_id, organizer_id, event_id, reason_code, note, held_by) VALUES ('reward', gen_random_uuid(), $1, $2, 'spam', 'A forged hold note', $3)",
          values: [f.orgB, f.publicEventB, f.staffA],
        }),
        // Read-only for the team (T-705b): only admin_unpublish and admin_republish write a hold.
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event_rehearsal: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_rehearsal (event_id, organizer_id, code) VALUES ($1, $2, 'ZZZZ-ZZZZ')",
          values: [f.publicEventB, f.orgB],
        }),
        // Written only by open_rehearsal, rotate_rehearsal_code and the wipe (T-211).
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event_join_field: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        // The organizer comes from the event (a trigger), so naming B's event is the claim.
        forge: (f) => ({
          sql: "INSERT INTO event_join_field (event_id, kind, label_en, position) VALUES ($1, 'custom', 'Forged', 4)",
          values: [f.eventB],
        }),
      },
    ],
  },
  event_guest: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO event_guest (event_id, kind, value) VALUES ($1, 'email', 'forged@tabuk.test')",
          values: [f.eventB],
        }),
      },
    ],
  },
  join_answer: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, 'Forged')",
          values: [f.orgB, f.eventB],
        }),
        // Written only by the join definers (T-212): the API role holds no write right.
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "player",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, 'Forged')",
          values: [f.orgB, f.eventB],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  event_entitlement: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        publicRows: (f) => ({ sql: "event_id = $2", values: [f.publicEventB] }),
        forge: (f) => ({
          sql: "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'teleporter')",
          values: [f.publicEventB, f.orgB],
        }),
      },
    ],
  },
  organizer_feature_override: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        // Whoever can see one of an organizer's events can read its overrides, as an event's add-ons: B has a public event.
        publicRows: () => ({ sql: "true", values: [] }),
        forge: (f) => ({
          sql: "INSERT INTO organizer_feature_override (organizer_id, feature, enabled) VALUES ($1, 'shop', false)",
          values: [f.orgB],
        }),
      },
    ],
  },
  feature_request: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        // Only the organizer's own members read its requests, not whoever sees a public event (T-711b, ADR-545).
        forge: (f) => ({
          sql: "INSERT INTO feature_request (organizer_id, event_id, feature, requested_by) VALUES ($1, $2, 'bigScreen', $3)",
          values: [f.orgB, f.publicEventB, f.staffA],
        }),
        // Nobody holds INSERT: the owner's door (`request_feature`) is the one way in.
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  audit_log: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type) VALUES ('staff', $1, $2, 'event.forged', 'event')",
          values: [f.staffA, f.orgB],
        }),
      },
    ],
  },
  staff_user: {
    probes: [
      {
        seat: "staff",
        column: "id",
        mine: (f) => f.staffA,
        theirs: (f) => f.staffB,
        forge: () => ({
          sql: "INSERT INTO staff_user (email, password_hash) VALUES ('forged@x.test', 'x')",
          values: [],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  staff_session: {
    sweep: (row) => `coalesce(${row}revoked_at, ${row}last_seen_at) < now() - interval '30 days'`,
    probes: [
      {
        seat: "staff",
        column: "staff_user_id",
        mine: (f) => f.staffA,
        theirs: (f) => f.staffB,
        forge: (f) => ({
          sql: "INSERT INTO staff_session (staff_user_id, token_hash) VALUES ($1, $2)",
          values: [f.staffB, hash()],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  staff_login_challenge: {
    sweep: (row) => `${row}created_at < now() - interval '1 day'`,
    probes: [
      {
        seat: "staff",
        column: "staff_user_id",
        mine: (f) => f.staffA,
        theirs: (f) => f.staffB,
        ownRowsHidden: "a challenge is read only by its own token, during sign-in",
        forge: (f) => ({
          sql: "INSERT INTO staff_login_challenge (staff_user_id, token_hash, code_hash, expires_at) VALUES ($1, $2, $3, now() + interval '5 minutes')",
          values: [f.staffB, hash(), hash()],
        }),
      },
    ],
  },
  staff_password_reset: {
    sweep: (row) => `${row}created_at < now() - interval '1 day'`,
    probes: [
      {
        seat: "staff",
        column: "staff_user_id",
        mine: (f) => f.staffA,
        theirs: (f) => f.staffB,
        ownRowsHidden: "a reset link is read only by its own token, from the emailed link",
        forge: (f) => ({
          sql: "INSERT INTO staff_password_reset (staff_user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')",
          values: [f.staffB, hash()],
        }),
      },
    ],
  },
  organizer_acceptance: {
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO organizer_acceptance (organizer_id, document, version, accepted_by) VALUES ($1, 'organizer_terms', '9.9', $2)",
          values: [f.orgB, f.staffA],
        }),
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  organizer_invite: {
    sweep: (row) => `${row}expires_at < now() - interval '30 days'`,
    probes: [
      {
        seat: "organizer",
        column: "organizer_id",
        mine: (f) => f.orgA,
        theirs: (f) => f.orgB,
        forge: (f) => ({
          sql: "INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at) VALUES ($1, 'forged@x.test', 'editor', $2, $3, now() + interval '7 days')",
          values: [f.orgB, hash(), f.staffA],
        }),
      },
    ],
  },
  staff_signup: {
    sweep: (row) => `${row}created_at < now() - interval '1 day'`,
    probes: [
      {
        seat: "staff",
        column: "email",
        mine: () => SIGNUP_A,
        theirs: () => SIGNUP_B,
        ownRowsHidden: "a pending sign-up is read only by its own token, during sign-up",
        forge: () => ({
          sql: "INSERT INTO staff_signup (token_hash, code_hash, email, organizer_name, accepted_terms, accepted_dpa, accepted_content, expires_at) VALUES ($1, $2, 'forged@x.test', 'Forged', '0.1', '0.1', '0.1', now() + interval '10 minutes')",
          values: [hash(), hash()],
        }),
      },
    ],
  },
  player: {
    probes: [
      {
        seat: "player",
        column: "id",
        mine: (f) => f.playerA,
        theirs: (f) => f.playerB,
        forge: () => ({ sql: "INSERT INTO player (username) VALUES ('forged_one')", values: [] }),
        // Since T-109 no one but the sign-up definer creates a player.
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "organizer",
        column: "id",
        mine: (f) => f.playerA,
        theirs: (f) => f.playerB,
        ownRowsHidden:
          "organizers read their players only through event_players, with the join card's columns (T-208)",
        forge: () => ({ sql: "INSERT INTO player (username) VALUES ('forged_two')", values: [] }),
        // Since T-109 no one but the sign-up definer creates a player.
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
  player_contact: {
    probes: [
      {
        seat: "player",
        column: "player_id",
        mine: (f) => f.playerA,
        theirs: (f) => f.playerB,
        forge: (f) => ({
          sql: "INSERT INTO player_contact (player_id, email) VALUES ($1, 'forged@x.test')",
          values: [f.playerB],
        }),
        // Since T-108 the API's role writes no contact: create_player and confirm_contact_change do.
        forgeRefusedBy: /permission denied/,
      },
      {
        seat: "organizer",
        column: "player_id",
        mine: (f) => f.playerA,
        theirs: (f) => f.playerB,
        ownRowsHidden:
          "contact details are for the player and Questify admins only, even in your own events",
        forge: (f) => ({
          sql: "INSERT INTO player_contact (player_id, email) VALUES ($1, 'forged@x.test')",
          values: [f.playerA],
        }),
        // Since T-108 the API's role writes no contact: create_player and confirm_contact_change do.
        forgeRefusedBy: /permission denied/,
      },
    ],
  },
};

/** Tables that belong to nobody in particular, with the reason; their write rules are tested where they live. */
const SHARED: Readonly<Record<string, string>> = {
  review_demo:
    "no right for the API role at all; Questify's one App Review demo row, written by the console's admin doors and read by the sign-in definers (test/db/review-demo)",
  review_demo_player:
    "no right for the API role at all; the marks of the accounts the demo made, read by the confinement triggers and the Questify-wide writers (test/db/review-demo)",
  support_grant:
    "no direct API rights; Questify's 15-minute grants on one event, opened and closed by admin definers only; the grant reaches only its event (support-grant, console/organizers)",
  quest_points_change:
    "no direct API rights; append-only, written only by apply_past_points for the caller's own event (award_event_of), read back only by past_points_replay for the caller's own key (live-edits)",
  souvenir_rule:
    "no direct API rights; event-scoped owner/editor definers and cross-tenant forgery tests (souvenirs)",
  souvenir_target: "no direct API rights; same-event frozen targets only (souvenirs)",
  souvenir_receipt:
    "no direct API rights; system evaluator alone grants; own locker source never public (souvenirs)",
  souvenir_work:
    "no direct API rights; real-only generation-fenced system work, erasure tested (souvenirs)",
  souvenir_scan:
    "no direct API rights; bounded system backfill under activated event rules (souvenirs)",
  souvenir_command:
    "no direct API rights; organizer command replay bound to actor/event/body (souvenirs)",
  item: "global catalog, no direct API rights; narrow DTOs only (profile-items)",
  city: "platform-wide seeded list, no direct API rights; read through city_list (event-passport)",
  achievement:
    "platform-wide catalog, no direct API rights; read through the caller-bound own_achievements and the public profile's tiers (achievements)",
  achievement_earned:
    "no direct API rights; append-only, written only by questify_sync for the calling player, read as tiers by own_achievements and the public profile; no organizer read exists (achievements)",
  achievement_revocation:
    "no direct API rights; Questify-wide, not an organizer's; append-only, written only by the admin-checked tier doors, read by the caller-bound tier readers and the console record (console-catalog-xp)",
  final_rank:
    "no direct API rights; append-only, written only by confirm_results inside the owner's event, read only through own_events for the calling player and the public passport after the reveal; no organizer read exists (final-rank, event-passport)",
  questify_campaign:
    "platform-wide catalog with no tenant, no direct API rights; written only by the admin-checked, audited console doors, read by the caller-bound own_questify_quests (questify-quests)",
  questify_quest:
    "platform-wide catalog with no tenant, no direct API rights; written only by the admin-checked, audited console doors, read by the caller-bound own_questify_quests (questify-quests)",
  questify_award:
    "no direct API rights; append-only, written only by questify_sync for the calling player from their own facts, read as `done` by own_questify_quests; no organizer read exists (questify-quests)",
  legal_version:
    "platform-wide legal document versions with no tenant and no direct API rights; append-only for every role; read through legal_in_force and legal_text (public texts), written only by the admin-checked admin_legal_publish; the organizer's own acceptance of one is organizer_acceptance (legal-help)",
  help_article:
    "platform-wide help and FAQ articles with no tenant and no direct API rights; read through help_articles (published ones) and written only by the admin-checked admin_help_article_save (legal-help)",
  message_template:
    "platform-wide message templates (login-code SMS, promotional SMS, email and push) with no tenant and no direct API rights; read and written only by the admin-checked admin_message_templates and admin_message_template_save, audited; the table's own checks keep the opt-out and code placeholders (messaging)",
  support_contact:
    "platform-wide single row of support contact details with no tenant and no direct API rights; read publicly through support_contact_public (the contact page) and written only by the admin-checked, audited admin_support_contact_save (messaging)",
  group_push:
    "platform-wide record of an admin's push to an event's players or to opted-in players, with no direct API rights; read through the admin-checked admin_group_push_preview and admin_group_push_list, written only by the admin-checked, audited admin_group_push_send and the system-only group_push_fan; an event's row is deleted with the event; holds no player (group-push)",
  event_template:
    "platform-wide catalog of starting setups with no tenant and no direct API rights; read through event_templates for a signed-in team member, applied only by event_apply_template to an empty draft of the caller's own organizer (event-templates)",
  interest:
    "platform-wide seeded catalog with no tenant and no direct API rights; read through interest_list (marketing)",
  player_preference:
    "no direct API rights; one row per player written and read only by set_preferences and own_preferences for the calling player, read by the promotional audience as ids only; no organizer or public read exists (marketing)",
  marketing_consent:
    "no direct API rights; append-only, written only by set_marketing for the calling player and marketing_opt_out for a signed link; read by the calling player's state and a platform admin's audited door; erased with the account (marketing)",
  marketing_state:
    "no direct API rights; written only by the consent log's trigger, read by own_marketing for the caller and by marketing_audience as ids of opted-in players; no organizer or public read exists (marketing)",
  invitation_campaign:
    "no direct API rights; written only by the owner's tenant- and scope-checked doors (invitation_request, invitation_cancel), the admin-checked console doors and the system-only sender; read by its event's team through invitation_list with rounded counts only (tested below, invitation-campaigns, invitations/routes)",
  invitation_recipient:
    "no direct API rights; who was invited is never shown to an organizer: written by the system-only fill, claim, ack and settle, the anonymous invitation_open by bearer link, deleted by erasure and the 90-day purge (invitation-sending)",
  invitation_channel_hold:
    "no direct API rights; one row per channel with a provider code, no tenant and no person; written by the system-only ack, read by the claim and the console's detail (invitation-sending)",
  notice_kind:
    "platform-wide catalog of push kinds with no tenant and no direct API rights; seeded by migrations, read only by the definers (push-store)",
  notice:
    "no direct API rights; written only by notice_create inside a producer's own door (one insert) and read by the system-only fan-out, claim and the caller-bound own_notifications for the calling player's center rows only (push-store, cross-tenant below)",
  announcement:
    "no direct API rights; event-scoped owner/editor doors use award_event_of; member_announcements is caller-bound, active members only, rehearsal-separated (announcements database and HTTP suites)",
  event_session:
    "no direct API rights; event-scoped owner/editor doors use award_event_of and a session of another event is SS404; the agenda is read by active members through the caller-bound member_sessions (sessions database and HTTP suites)",
  session_registration:
    "no direct API rights; written only by the caller-bound session_register and session_cancel for the calling player's own active enrollment, seen by the team only as counts and names through session_list (sessions database suite)",
  session_attendance:
    "no direct API rights; written only by session_check_in for an operator assigned to the event, read by the team through session_list's counts (sessions database suite)",
  staff_briefing:
    "no direct API rights; written only by the owner/editor door staff_briefing_send inside award_event_of, with the Idempotency-Key hash and the per-event rate limit; read by the team through operator_activity (operator activity database and HTTP suites)",
  session_message:
    "no direct API rights; written only by the owner/editor door session_message inside award_event_of, with the Idempotency-Key hash and the per-event rate limit (sessions database suite)",
  event_map:
    "no direct API rights; event-scoped owner/editor doors use award_event_of and a map of another event is MP404; the maps are read by active members through the caller-bound member_maps (maps database and HTTP suites)",
  map_pin:
    "no direct API rights; written only by the owner/editor doors map_pin_save and map_pin_delete inside award_event_of, a quest pin only for a quest of the same event; read by active members through the caller-bound member_maps, which lists a quest pin only for a quest the caller may list (maps database suite)",
  sponsor:
    "no direct API rights; written only by the owner/editor doors sponsor_save and sponsor_delete inside award_event_of; read by active members through the caller-bound member_sponsors (sponsors database and HTTP suites)",
  sponsor_tag:
    "no direct API rights; written only by the owner/editor door sponsor_tag_set inside award_event_of, only for a quest, category, reward or souvenir rule and a sponsor of the same event; read by active members through the caller-bound member_sponsors, only on items they may see (never a souvenir), and by a souvenir's owner as the name and tier in their own locker and recap (sponsors, sponsor-souvenirs database and HTTP suites)",
  quest_rating:
    "no direct API rights; written only by the caller-bound rate_quest (the player's own active enrollment, a quest they completed, the owner's switch on), read by the owner/editor as counts through quest_rating_scores inside award_event_of and by the player's own row through member_quest_rating (ratings database and HTTP suites)",
  survey_share:
    "no direct API rights; written only by the owner/editor doors survey_share_save and survey_share_revoke inside award_event_of for a survey quest of that event; the token is stored only as a hash and opened only through the anonymous survey_shared_results by that hash (ratings database and HTTP suites)",
  cheers_moment:
    "no direct API rights; written only by the owner doors start_cheers_moment and stop_cheers_moment inside award_event_of (an editor is CH403); read through event_cheers inside award_event_of, member_cheers for an active member and the screen's own screen_cheers for a paired big screen of that event (cheers database and HTTP suites)",
  cheer:
    "no direct API rights; written only by the caller-bound send_cheer (the player's own active enrollment, a live moment, the per-minute limit); read only by the paired big screen of that event as counts and sequence numbers through screen_cheers, never a player; no team door reads it (cheers database and HTTP suites)",
  notification:
    "no direct API rights; the notification center: written only by the system-only fan-out, read and marked only by the caller-bound own_notifications, own_unread_notifications and mark_notifications_read for the calling player (tested below, push-store, push/routes)",
  device_check:
    "no right and no policy for the API role at all; belongs to no tenant: one row per app install, written only by record_device_check for the calling active player's own X-Device-Id, read by the completion trigger for the scanning install only and by record_device_check, which raises flags only in the events of that install's own completions; erased with the sending account (test/db/device-integrity)",
  app_attest_key:
    "no right and no policy for the API role at all; belongs to no tenant: written by app_attest_key_add for the calling active player's own install, read and counted by app_attest_key_for and app_attest_key_count only for the same key and install; erased with the attesting account (test/db/device-integrity)",
  push_device:
    "no direct API rights; one row per sign-in, written only by push_device_register and push_device_remove for the calling player's own live session (the bearer token's hash), read by the system-only claim; no organizer read exists (push-store, push/routes)",
  push_topic_mute:
    "no direct API rights; the calling player's own muted topics through own_push_topics and set_push_topics, read by the system-only fan-out and claim; no organizer read exists (push-store)",
  push_topic_on:
    "no direct API rights; the calling player's own turned-on topics, written only by set_push_topics for the calling player, read by the system-only fan-out and claim and by own_push_topics; no organizer read exists (push-topic-defaults)",
  event_topic_off:
    "no direct API rights; written only by the owner/editor door set_event_push_defaults inside award_event_of (another organizer's event and a scoped editor's other event are AN404), read by the same team's event_push_defaults and by the system-only fan-out and claim; holds topic names only, no player (push-topic-defaults)",
  push_send:
    "no direct API rights; the push outbox, written and read only by the system-only fan-out, claim, ack and settle, which refuse every seat with an identity (push-sending)",
  rank_top_snapshot:
    "no direct API rights; one row per live event holding enrollment ids only (no name, no player id), written and read only by the system-only rank_push_diff and rank_push_events (rank-push)",
  organizer_alert_switch:
    "no direct API rights; one row per member and type, read and written only by the caller-bound own_alert_switches and set_own_alert_switches (a member of that organizer, their own row), read by the producers and the system-only claim (organizer-alerts, organizer-alerts/routes)",
  organizer_alert:
    "no direct API rights; the alert outbox, ids only: written by the producers' triggers and the system-only flag scan for the organizer's own members, read and moved only by the system-only claim, ack and settle (organizer-alerts)",
  level_item: "global reward map, no API writes; one item per configured level (profile-items)",
  achievement_item:
    "platform-wide catalog with no tenant, no direct API rights; one item per achievement, written only by the console door admin_achievement_save, read through the caller-bound own_level_rewards and questify_sync; no organizer read exists (achievement-rewards)",
  player_item:
    "no direct API rights; own_locker/equip/seen caller-bound and forged access tested in profile-items",
  player_equipment:
    "no direct API rights; caller-bound equipment setters and public-safe read tested in profile-items",
  platform_setting: "platform-wide settings; only a Questify admin writes (test/settings)",
  translation: "platform-wide texts; only a Questify admin writes (test/translations)",
  auth_throttle: "keyed by a one-way tag, not by a person; no data to leak (test/auth)",
  platform_send_budget:
    "the platform send budget (cap and window per channel); read-only to the API, set by the owner (test/players/send-budget)",
  schema_migration: "the migration record; the API role has no rights on it (outsider suite)",
  player_acceptance:
    "a player reads only their own rows (policy on app_player_id()); no write right at all, the definers record acceptances (test/db/player-legal)",
  player_contact_challenge:
    "no right for the API role at all; a contact change is reached only through definers bound to the calling player (test/db/contact-change)",
  player_contact_return:
    "no right for the API role at all; Questify's own, not an organizer's; opened only by the console's admin door, read and used only through the doors bound to its link's token, purged by sweep_player_sign_in (test/db/contact-return)",
  player_login_challenge:
    "no right for the API role at all; a challenge is reached only through definers bound to its token (test/db/player-sign-in)",
  player_refresh:
    "no right for the API role at all; a refresh token is rotated only through a definer bound to it (test/db/player-sign-in)",
  player_sign_in_device:
    "no right for the API role at all; listed, labelled and ended only through definers bound to the caller's own access token or a refresh token just issued (test/db/signed-in-devices)",
  player_reauth_challenge:
    "no right for the API role at all; asked and confirmed only through definers bound to the caller's own access token and family (test/db/signed-in-devices)",
  staff_reauth_challenge:
    "no right for the API role at all; asked and confirmed only through definers bound to the caller's own session token (test/db/signed-in-devices)",
  username_history:
    "no right for the API role at all; written by a trigger on player and read by the console later (test/db/usernames)",
  username_word:
    "no right for the API role at all; read by the username check inside the definers (test/db/usernames)",
  full_name_allow:
    "no right for the API role at all; Questify-wide name words the full-name check skips, no player id; seeded by migration and edited by the admin doors admin_name_allow_add and admin_name_allow_remove (0185), read by full_name_blocked inside the definers (test/db/full-name-filter, test/db/name-allow-console)",
  full_name_probe:
    "no right for the API role at all; the corpus' abusive names, Questify-wide test data with no player id; seeded by migration 0185, read only inside admin_name_allow_add (test/db/name-allow-console)",
  full_name_recheck:
    "no right for the API role at all; one Questify-wide sweep row holding an answer key and no name; written by the list doors and full_name_recheck (test/db/full-name-filter)",
  timezone_name:
    "no right for the API role at all; the server's IANA zone names, no tenant or player data; copied from pg_timezone_names by migration 0180 and by the definer event_timezone_guard, read only by it (test/db/event-timezone)",
  username_retired:
    "no right for the API role at all; holds no player id; written by admin_rename_player, read by the username check inside the definers (test/db/console-players)",
  player_admin_action:
    "no right for the API role at all; Questify-wide, not an organizer's; written and read only by the console's admin doors, deleted by erase_rows (test/db/console-players)",
  content_report:
    "no right for the API role at all; Questify's queue, not an organizer's; written by report_content for the calling player and read and closed only by the console's admin doors, purged and erased by definers (test/db/content-reports)",
  staff_email_change:
    "no right for the API role at all; Questify's own support record of a staff account, not an organizer's; written and read only by the console's admin doors and the token-bound public doors (owner_email_view, owner_email_confirm, owner_email_stop, owner_email_hold_notice), purged by owner_email_purge (test/db/owner-email-change)",
  team_alert:
    "no right for the API role at all; ids only, Questify's own outbox; written by the report trigger and owner_email_stop, claimed and answered only by the worker's definers (test/db/report-urgency)",
  player_block:
    "no right for the API role at all; a player's own list, not an organizer's; written and read only by the player-bound doors (block_player, unblock_player, own_blocks) and the masked reads, deleted by erase_rows both ways (test/db/player-blocks)",
  ranking_repair:
    "no right for the API role at all; marks are set by definers and triggers and claimed by the repair tick (test/db/ranking)",
  manual_award_key:
    "no right for the API role at all; written and read only by the award and removal definers (test/db/awards)",
  flag: "no right for the API role at all; raised by a trigger on completions, read and closed only through the team's definers inside their events (test/db/flags)",
  event_result:
    "no right for the API role at all; written and read only through the owner's confirm and reveal definers and the results reads inside the caller's event (test/db/results)",
  result_place:
    "no right for the API role at all; written by confirm_results and reveal_results, read through results_places and event_results (test/db/results)",
  player_session:
    "no right for the API role at all; a token is looked up only through player_session_owner(hash) (test/db/completion-engine)",
  player_fingerprint:
    "no right for the API role at all; written by the sign-in and contact-change definers, read and cleared by erase_player (test/db/account-deletion)",
  erased_mark:
    "no right for the API role at all; holds no player id; written by erase_player, read inside the join, welcome and sign-in definers (test/db/account-deletion)",
  player_deletion_challenge:
    "no right for the API role at all; reached only through definers bound to its token or deletion token (test/db/account-deletion)",
  player_xp:
    "no right for the API role at all; Questify-wide, not an organizer's; written by the ledger's XP trigger, read only through own_level for the calling player (test/db/xp)",
  xp_board:
    "no right for the API role at all; Questify-wide, not an organizer's; a cache of xp_entry written only by xp_apply under the player's player_xp lock, read through questify_ranking and the admin's season doors (test/db/questify-ranking)",
  xp_entry:
    "no right for the API role at all; append-only, written by the ledger's XP trigger (test/db/xp)",
  level_reached:
    "no right for the API role at all; append-only, written by the ledger's XP trigger, read through own_level (test/db/xp)",
  xp_level:
    "platform-wide curve; no right for the API role, read inside the XP definers (test/db/xp)",
  level_title:
    "platform-wide titles; no right for the API role, read through own_level (test/db/xp)",
  quest_vote:
    "no right for the API role at all; written by vote_quest, read by the voter through member_vote and member_poll, as counts by the event's team through quest_vote_counts and by a player the poll's policy allows through poll_results (test/db/vote-quiz, test/db/live-polls)",
  survey_response:
    "no right for the API role at all; written by submit_survey, read by the event's team as totals and texts with names not shown through survey_summary; players read only whether they answered, through member_survey (test/db/challenge-survey-share)",
  category_bonus:
    "no right for the API role at all; written by pay_category_bonus inside the paying definers, read by the player through own_bonus, own_category_bonus and member_event_quests (test/db/category-rules)",
  category_reveal:
    "no right for the API role at all; written by reveal_category for the calling player and by record_completion on a staff manual award, read inside the player's definers through sees_category (test/db/categories-hidden)",
  quest_item_miss:
    "no right for the API role at all; written by give_item inside the paying definers, read by the player through own_quest_item, own_bonus and own_category_bonus and by the team through quest_items and quest_item_misses (test/db/quest-items)",
  completion_position:
    "no right and no policy for the API role at all; holds rounded distances, accuracy and the mocked mark (never a coordinate), written by keep_position inside record_completion, read by the event's team only as flag_detail's lines (test/db/location)",
  game_round:
    "no right and no policy for the API role at all; written by start_game_round and finish_game_round for the calling player, by the sweep and the leave trigger; read by its own player through game_round_for_replay and member_game (another player's round is no row, QC404), and by the event's team only as flag_detail's lines (test/db/games)",
  meet_pass:
    "no right and no policy for the API role at all; holds only a token's SHA-256 hash, written by issue_meet_pass for the calling player, read through meet_pass_state for its own player and by meet_player by hash (test/db/meet)",
  meeting:
    "no right and no policy for the API role at all; written by meet_player after both payments, read only inside the meet definers; no team read exists (test/db/meet)",
  passport_stamp:
    "no right for the API role at all; written by stamp_step for the calling player, read by the player through member_passport and member_event_quests and by the event's team as step ids through stamped_steps and submitters_of (test/db/passport)",
  quiz_attempt:
    "no right for the API role at all; written by quiz_start, quiz_next, quiz_answer and the sweep, read by the player through member_quiz (test/db/vote-quiz)",
  quiz_answer:
    "no right for the API role at all; written by quiz_next and quiz_answer, read by the player through member_quiz (test/db/vote-quiz)",
  submission:
    "no right for the API role at all; written by submit_quest and the review definers, read by the player through own_submissions and by the event's team through event_submissions and operator_submissions (test/db/submissions)",
  photo_wall:
    "no right and no policy for the API role at all; written by set_photo_wall for the event's own team (award_event_of) with eligible photos of that event only (a composite key to submission (id, event_id), B1) and cleared by own_photo_on_screen and the release trigger; read by the event's screen (screen_photos: screen_event), its members (member_photo_wall: session_member) and its team (event_photo_wall, event_wall_candidates) (test/db/photo-wall)",
  media_object:
    "no right and no policy for the API role at all; written by media_reserve for the calling player's own active enrollment (its key built from the row's own organizer and event, held by a CHECK), media_stored and media_release for that player's own slot, attached by submit_quest and open_ticket to the caller's own submission or ticket only (photo_to_attach: same player, event and purpose), deleted by the sweep, the purge and the holders' triggers; its key is read only by the seat-checked readers event_submissions, operator_submissions, event_tickets, operator_ticket and console_ticket and, for the player's own photo alone, own_submissions (test/db/media; the photo case below crosses organizers, events in one organizer, and players). Organizer images (0194): written by media_image_reserve, _stored and _release for the calling staff member's own slot in an event of their organizer and scope (award_event_of), named by media_images_use inside the caller's event only, read by event_image_key (an active member of that event) and team_image_key (award_event_of), swept by media_sweep_images on the system seat (test/db/organizer-images; the organizer image case below)",
  media_reconcile_run:
    "no tenant data: one row, the daily media reconcile's last start, read and written only by media_reconcile_claim on the system seat (test/security/media-outsider)",
  media_delete:
    "no right and no policy for the API role at all; written only by media_object's delete trigger and media_stored (a swept slot's own key shape), read and cleared only by the media worker's system-seat doors (media_delete_claim, _done, _failed refuse any player, staff or device seat; test/db/media)",
  ticket:
    "no right and no policy for the API role at all; written by open_ticket for the calling player's own active enrollment, by the answer doors inside the caller's event (award_event_of, help_operator) and by the sweep, erasure and the rehearsal wipe; read by its sender through own_tickets, by the event's team through event_tickets and by an operator of the event through operator_ticket and operator_inbox (test/db/tickets, which also crosses organizers, events and players); T-312 adds open_platform_ticket (the caller's own, no event), staff_escalate_ticket inside the caller's event (award_event_of), and Questify's queue for an active platform admin only (app_admin_id re-read), exactly the rows with queue = 'questify' (test/db/tickets-center crosses organizers A and B and the admin who is also a member)",
  community_goal:
    "no right for the API role at all; written by save_community_goal and delete_community_goal inside the caller's event, by the settling definers in the system context and by the event switch's trigger; read by the event's team through community_goals and by its active members through live_state (test/db/community)",
  community_step:
    "no right for the API role at all; written with its goal by save_community_goal, read through community_goals and live_state (test/db/community)",
  community_reach:
    "no right for the API role at all; written by the settling definers in the system context, read through community_goals and live_state (test/db/community)",
  community_contributor:
    "no right for the API role at all; written by the settling definers in the system context, read only as the calling member's own `contributed` in live_state (test/db/community)",
  community_payout:
    "no right for the API role at all; written by the settling definers and pay_community_batch in the system context, read as counts by the event's team through community_goals and community_paying and as the calling member's own `mine` in live_state (test/db/community)",
  boost:
    "no right for the API role at all; written by save_boost, delete_boost and end_boost inside the caller's event (award_event_of) and deleted by the rehearsal wipe; read by the event's team through event_boosts and by its active members through boost_in_force in member_event_quests, live_state and the payers (test/db/flash-boosts)",
  nfc_tag:
    "no right for the API role at all; written by register_nfc_tag for an operator of the tag's event (nfc_writer), and by move_nfc_tag, revoke_nfc_tag and revoke_quest_nfc_tags inside the caller's event (award_event_of); read by tap_quest only for a member of the tag's event, by operator_nfc_tags for the calling operator's own writes and by quest_nfc_tags for the event's team (test/db/nfc-tags)",
  nfc_tap:
    "no right for the API role at all; written by tap_quest beside the calling player's own completion and removed with it; read as counts by the event's team through quest_nfc_tags and by raise_nfc_flag for the tapping member (test/db/nfc-tags)",
  desk_sale:
    "no right for the API role at all; written by desk_offer_sale (an operator with hand_over in the sale's event, desk_operator), accept_desk_sale and decline_desk_sale (the sale's own player only), withdraw_desk_sale (an operator of its event), the rehearsal wipe and erasure; read by desk_sale_state (an operator of its event) and my_desk_sales (the caller's own live offers) (test/desk/desk-sale crosses organizers and players)",
  device_request:
    "no right for the API role at all; belongs to no tenant until claimed: written by open_device_request and renew_device_request (a hash of the browser's own secret and code) and turned into a paired device by operator_claim_device and team_claim_device only for the caller's own event; read by device_session for its own secret and by preview_device for the caller's event (test/db/devices)",
  quest_first_bonus:
    "no right for the API role at all; written by set_quest_first_bonus inside the caller's event (award_event_of) and deleted with its quest or a draft event; read as counts by first_bonus_left (an active member of the event or its team in scope, nothing for anyone else), live_state and member_event_quests for the calling member, and own_first_bonus for the caller's own completion (test/db/first-bonus crosses organizers and players)",
  quest_bonus_slot:
    "no right for the API role at all; holds no personal data beyond an enrollment id the ledger already names; claimed only by pay_first_bonus inside the payers for the paying enrollment, freed by the rehearsal wipe, added and removed by set_quest_first_bonus inside the caller's event; read as counts by first_bonus_left and as the calling member's own place by member_event_quests and own_first_bonus, and by the team through member_ledger (award_event_of) (test/db/first-bonus)",
  event_streak:
    "no right for the API role at all; written by set_event_streak only for an owner of the event's organizer within their events (AN404 otherwise), read by event_streak_settings (award_event_of), own_event_streak for an active member and the ledger_streak trigger (test/security cross-tenant streak doors, test/db/event-streak)",
  event_streak_day:
    "no right for the API role at all; append-only; holds no personal data beyond an enrollment id the ledger already names; written only by the ledger_streak trigger for the paying enrollment; read as the calling member's own by own_event_streak and own_streak_bonus, and by the team through member_ledger (award_event_of) (test/db/event-streak)",
  questify_streak_day:
    "no right for the API role at all; append-only, no tenant: a player's own Questify days, written by the ledger_streak trigger for the paying enrollment's player; read only for the caller by own_daily_streak and questify_sync, never by an organizer (test/security cross-tenant streak doors, test/db/daily-streak)",
  streak_scan_quiet:
    "no right for the API role at all, no tenant and no personal data: one row per Questify day (a date and a time) written and read only by the system-only streak scan push_due_streak (test/db/push-reminders)",
  questify_streak_milestone:
    "platform-wide data with no tenant and no direct API rights; append-only; seeded by migration, read through the caller-bound own_daily_streak and questify_sync (test/db/daily-streak)",
  questify_streak_reward:
    "no right for the API role at all; append-only, no tenant: written only by questify_sync for the calling player under their player_xp lock, read only for the caller (test/db/daily-streak)",
  kiosk_scan:
    "no right for the API role at all; holds no personal data (a completion id, a device id, tenant ids); written only by kiosk_complete_quest for app_device_id's own kiosk beside the completion it paid, read as a count by device_json in the caller's event or own pairings (test/db/kiosks)",
  paired_device:
    "no right for the API role at all; written by the claims inside the caller's event (device_operator, award_event_of), by revoke_device, revoke_devices and the removal triggers; read by device_session for its own secret, by the device definers only for app_device_id's own row, and by event_devices and operator_devices for the caller's event or own pairings (test/db/devices)",
  big_screen:
    "no right for the API role at all; holds scene names only; written by set_big_screen inside the caller's event (award_event_of; AN404 for another organizer's, tested in test/db/big-screen), read by event_big_screen the same way and by the screen doors for the calling device's own event (test/db/big-screen)",
  finale:
    "no right for the API role at all; holds a time and a goal id only; written by set_finale and clear_finale (owner only) inside the caller's event (award_event_of; AN404 for another organizer's, tested in test/db/finale), read by event_finale the same way and by screen_finale and device_view for the calling device's own event (test/db/finale)",
  daily_cadence:
    "platform-wide schedule data with no tenant and no right for the API role; written only by the admin-checked, audited daily_cadence_set for tomorrow, rows whose day has come frozen for every role (test/db/daily-content)",
  daily_question:
    "platform-wide content with no tenant and no right for the API role; written by the admin-checked, audited console doors; a player sees a question's right option only after answering it (test/security/daily-players, test/db/daily-challenge)",
  daily_challenge:
    "platform-wide content with no tenant and no right for the API role; written by the admin-checked, audited console doors for future periods only (frozen once started for every role), read by the caller-bound own_daily and the player doors (test/db/daily-content)",
  daily_challenge_question:
    "platform-wide content with no tenant and no right for the API role; written with its challenge by daily_challenge_set, frozen with it (test/db/daily-content)",
  daily_word:
    "platform-wide content with no tenant and no right for the API role; written by the admin-checked console doors, never updated; the word reaches a player only once that player's game is over (test/security/daily-players, test/db/daily-word)",
  word_guess_list:
    "platform-wide word list with no tenant and no right for the API role; written by the admin-checked word_list_change and daily_word_set, read by the guess door's check and word_list_page (test/db/daily-content)",
  daily_play:
    "no right for the API role at all; append-only, no tenant: written only by the player doors for the calling player (no door takes a player id), read only for the caller by own_daily and as counts by the console (test/security/daily-players)",
  daily_answer:
    "no right for the API role at all; append-only, no tenant: the calling player's own answers, written and read only through the caller's play (test/security/daily-players, test/db/daily-challenge)",
  daily_guess:
    "no right for the API role at all; append-only, no tenant: the calling player's own guesses, written and read only through the caller's play (test/security/daily-players, test/db/daily-word)",
  daily_finish:
    "no right for the API role at all; append-only, no tenant: one per play of the calling player under their player_xp lock, kept on the tombstone; read for the caller and as counts by the console (test/db/daily-challenge)",
};

/** A seat holding ids that own no row anywhere, so any row a bare write reaches is someone else's. */
const emptyHanded = (seat: Seat): RequestContext =>
  seat === "organizer"
    ? { organizerId: randomUUID(), staffUserId: randomUUID() }
    : seat === "staff"
      ? { staffUserId: randomUUID() }
      : { playerId: randomUUID() };

/** Thrown to roll a probe back after reading its result. */
class Rollback extends Error {
  constructor(readonly rowCount: number) {
    super("rollback");
  }
}

/** Runs one statement in the seat's context, reports the rows it touched, and rolls it back. */
async function touched(
  db: TestDatabase,
  context: RequestContext,
  sql: string,
  values: unknown[] = [],
): Promise<number> {
  try {
    await withRequestContext(db.app, context, async () => {
      throw new Rollback((await db.app.query(sql, values)).rowCount ?? 0);
    });
  } catch (error) {
    if (error instanceof Rollback) {
      return error.rowCount;
    }
    throw error;
  }
  throw new Error("unreachable: the probe always rolls back");
}

/** Like `touched`, but a refusal by grant counts as reaching nothing; any other error fails the test. */
async function reached(
  db: TestDatabase,
  context: RequestContext,
  sql: string,
  values: unknown[] = [],
): Promise<number> {
  try {
    return await touched(db, context, sql, values);
  } catch (error) {
    expect(String(error), sql).toMatch(/permission denied/);
    return 0;
  }
}

async function updatableColumns(db: TestDatabase, table: string): Promise<string[]> {
  const { rows } = await db.owner.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.column_privileges
     WHERE grantee = 'questify_app' AND privilege_type = 'UPDATE' AND table_schema = 'public' AND table_name = $1
     ORDER BY 1`,
    [table],
  );
  return rows.map((row) => row.column_name);
}

async function mayDelete(db: TestDatabase, table: string): Promise<boolean> {
  const { rows } = await db.owner.query<{ ok: boolean }>(
    "SELECT has_table_privilege('questify_app', $1, 'DELETE') AS ok",
    [`public.${table}`],
  );
  return rows[0]?.ok === true;
}

/** A value of the column taken from any row, to write without reading the column (no read rule applies). */
async function sampleValue(
  db: TestDatabase,
  table: string,
  column: string,
): Promise<string | null> {
  const { rows } = await db.owner.query<{ value: string | null }>(
    `SELECT "${column}"::text AS value FROM ${table} LIMIT 1`,
  );
  return rows[0]?.value ?? null;
}

/** Two organizers, each with an owner, a session, a sign-in challenge, a reset link, an audit entry and add-ons. */
async function seedFixtures(db: TestDatabase): Promise<Fixtures> {
  const base = await seedTwoTenants(db.owner);
  const run = (sql: string, values: unknown[]) => db.owner.query<{ id: string }>(sql, values);
  const publicEventB = (
    await run(
      "INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at) VALUES ($1, 'TABUK2', 'Open Day', 'live', now() - interval '1 hour', now() + interval '30 days') RETURNING id",
      [base.orgB],
    )
  ).rows[0]?.id;
  if (publicEventB === undefined) {
    throw new Error("Fixture: the public event of organizer B was not created.");
  }
  const staffA = await createStaff(db.owner, { email: "owner@najd.test" });
  const staffB = await createStaff(db.owner, { email: "owner@tabuk.test" });
  const categoryB = (await run("SELECT id FROM category WHERE event_id = $1", [base.eventB]))
    .rows[0]?.id;
  if (categoryB === undefined) {
    throw new Error("Fixture: organizer B's event has no General category.");
  }
  const f: Fixtures = { ...base, publicEventB, staffA, staffB, categoryB };
  for (const [org, staff, events] of [
    [f.orgA, staffA, [f.eventA]],
    [f.orgB, staffB, [f.eventB, publicEventB]],
  ] as const) {
    await run(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [org, staff],
    );
    await run("INSERT INTO staff_session (staff_user_id, token_hash) VALUES ($1, $2)", [
      staff,
      hash(),
    ]);
    await run(
      "INSERT INTO staff_login_challenge (staff_user_id, token_hash, code_hash, expires_at) VALUES ($1, $2, $3, now() + interval '5 minutes')",
      [staff, hash(), hash()],
    );
    await run(
      "INSERT INTO staff_password_reset (staff_user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')",
      [staff, hash()],
    );
    for (const document of ["organizer_terms", "organizer_dpa", "organizer_content_rules"]) {
      await run(
        "INSERT INTO organizer_acceptance (organizer_id, document, version, accepted_by) VALUES ($1, $2, '0.1', $3)",
        [org, document, staff],
      );
    }
    await run(
      "INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at) VALUES ($1, $2, 'editor', $3, $4, now() + interval '7 days')",
      [org, `invited.${org.slice(0, 8)}@team.test`, hash(), staff],
    );
    await run(
      "INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type) VALUES ('staff', $1, $2, 'event.seed', 'event')",
      [staff, org],
    );
    await run(
      "INSERT INTO organizer_feature_override (organizer_id, feature, enabled) VALUES ($1, 'ranking', true)",
      [org],
    );
    for (const event of events) {
      await run(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [event, org],
      );
      await run(
        "INSERT INTO feature_request (organizer_id, event_id, feature, requested_by) VALUES ($1, $2, 'bigScreen', $3)",
        [org, event, staff],
      );
      await run(
        "INSERT INTO event_exclusion (organizer_id, event_id, kind, value, created_by) VALUES ($1, $2, 'email_domain', 'seeded.sa', $3)",
        [org, event, staff],
      );
      await run(
        "INSERT INTO event_activation_request (event_id, organizer_id, state, requested_by) VALUES ($1, $2, 'pending', $3)",
        [event, org, staff],
      );
      await run(
        "INSERT INTO event_limit_alert (event_id, organizer_id, level, players) VALUES ($1, $2, 80, 8)",
        [event, org],
      );
      await run(
        "INSERT INTO content_hold (kind, target_id, organizer_id, event_id, reason_code, note, held_by) VALUES ('reward', gen_random_uuid(), $2, $1, 'spam', 'A seeded hold note', $3)",
        [event, org, staff],
      );
      rehearsalSeeds += 1;
      await run("INSERT INTO event_rehearsal (event_id, organizer_id, code) VALUES ($1, $2, $3)", [
        event,
        org,
        `SEED-${"ABCDEFGHJK".charAt(rehearsalSeeds)}222`,
      ]);
      await run(
        "INSERT INTO event_join_field (event_id, kind, label_en, position) VALUES ($1, 'custom', 'Seeded', 0)",
        [event],
      );
      await run(
        "INSERT INTO event_guest (event_id, kind, value) VALUES ($1, 'email', 'seeded@guest.test')",
        [event],
      );
      await run(
        "INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value) SELECT n.id, j.id, n.organizer_id, n.event_id, 'Seeded' FROM enrollment n JOIN event_join_field j ON j.event_id = n.event_id WHERE n.event_id = $1",
        [event],
      );
      await run(
        "INSERT INTO quest (event_id, category_id, type, title_en, points) SELECT $1, id, 'scan_qr', 'Seeded', 5 FROM category WHERE event_id = $1",
        [event],
      );
      // A passport and its step in one transaction: a passport is never left with fewer steps than it needs.
      await run("BEGIN", []);
      await run(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config, verification)
         SELECT $1, id, 'passport', 'Seeded passport', 5, '{"needed":1}', '{}' FROM category WHERE event_id = $1`,
        [event],
      );
      await run(
        "INSERT INTO passport_step (event_id, quest_id, name_en) SELECT $1, id, 'Seeded' FROM quest WHERE event_id = $1 AND type = 'passport'",
        [event],
      );
      await run("COMMIT", []);
      await run(
        "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Seeded', 1, 5)",
        [event],
      );
      await run(
        "INSERT INTO rank_prize (event_id, rank_from, rank_to, kind, name_en) VALUES ($1, 1, 1, 'experience', 'Seeded')",
        [event],
      );
      await run(
        "INSERT INTO quest_item (event_id, name_en, stock_total) VALUES ($1, 'Seeded', 5)",
        [event],
      );
    }
  }
  for (const [reward, event] of [
    [CODE_REWARD_A, f.eventA],
    [CODE_REWARD_B, f.eventB],
  ] as const) {
    await run(
      "INSERT INTO reward (id, event_id, kind, name_en, price, stock_total) VALUES ($1, $2, 'digital', 'Code', 1, 1)",
      [reward, event],
    );
    await run(
      "INSERT INTO reward_code (organizer_id, event_id, reward_id, code_cipher, code_hash) SELECT organizer_id, event_id, id, $2, $3 FROM reward WHERE id = $1",
      [reward, randomBytes(40), randomBytes(32)],
    );
  }
  // One real completion and its points on each side, made by the completion engine itself (migration 0012).
  for (const [player, event] of [
    [f.playerA, f.eventA],
    [f.playerB, f.eventB],
  ] as const) {
    await db.owner.query("BEGIN");
    await db.owner.query("SELECT set_config('app.player_id', $1, true)", [player]);
    await db.owner.query(
      "SELECT complete_quest((SELECT id FROM quest WHERE event_id = $1 LIMIT 1), 'qr', 1, NULL, 'seed', NULL)",
      [event],
    );
    // And one reservation, made by the shop itself (migration 0024).
    await db.owner.query(
      "SELECT reserve_reward((SELECT id FROM reward WHERE event_id = $1 LIMIT 1), 'seed')",
      [event],
    );
    await db.owner.query("COMMIT");
  }
  // One operator on each side, limited to one quest, and one open personal invite (migration 0026).
  for (const [assignment, org, event, staff] of [
    [ASSIGNMENT_A, f.orgA, f.eventA, f.staffA],
    [ASSIGNMENT_B, f.orgB, f.eventB, f.staffB],
  ] as const) {
    const { rows } = await db.owner.query<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`crew_${assignment.slice(-1)}`],
    );
    await run(
      "INSERT INTO staff_assignment (id, organizer_id, event_id, player_id) VALUES ($1, $2, $3, $4)",
      [assignment, org, event, rows[0]?.id],
    );
    await run(
      "INSERT INTO staff_assignment_quest (assignment_id, event_id, quest_id) SELECT $1, event_id, id FROM quest WHERE event_id = $2 LIMIT 1",
      [assignment, event],
    );
    await run(
      "INSERT INTO operator_invite (organizer_id, event_id, kind, label, abilities, created_by, expires_at) VALUES ($1, $2, 'personal', 'Crew', '{scan_quests}', $3, now() + interval '1 day')",
      [org, event, staff],
    );
  }
  // One bulk award on each side, with its points and its note (migration 0030).
  for (const [org, event, staff] of [
    [f.orgA, f.eventA, f.staffA],
    [f.orgB, f.eventB, f.staffB],
  ] as const) {
    const bulk = await run(
      "INSERT INTO bulk_award (organizer_id, event_id, staff_user_id, amount, reason, requested, awarded, skipped, idempotency_key) VALUES ($1, $2, $3, 5, 'Seed', 1, 1, 0, 'seed') RETURNING id",
      [org, event, staff],
    );
    const entry = await run(
      "INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor, staff_user_id) SELECT organizer_id, event_id, id, 'award', 5, 5, 'staff', $2 FROM enrollment WHERE event_id = $1 LIMIT 1 RETURNING id",
      [event, staff],
    );
    await run(
      "INSERT INTO ledger_note (entry_id, organizer_id, event_id, bulk_id) VALUES ($1, $2, $3, $4)",
      [entry.rows[0]?.id, org, event, bulk.rows[0]?.id],
    );
  }
  // One change set with one item on each side (migration 0099).
  for (const [org, event, staff] of [
    [f.orgA, f.eventA, f.staffA],
    [f.orgB, f.eventB, f.staffB],
  ] as const) {
    const set = await run(
      "INSERT INTO change_set (organizer_id, event_id, created_by) VALUES ($1, $2, $3) RETURNING id",
      [org, event, staff],
    );
    await run(
      "INSERT INTO change_set_item (change_set_id, organizer_id, event_id, position, op, target, body) VALUES ($1, $2, $3, 0, 'add', 'quest', '{}')",
      [set.rows[0]?.id, org, event],
    );
  }
  // One guided setup row on each side (migration 0100).
  for (const [org, event, staff] of [
    [f.orgA, f.eventA, f.staffA],
    [f.orgB, f.eventB, f.staffB],
  ] as const) {
    await run("INSERT INTO event_setup (event_id, organizer_id, updated_by) VALUES ($1, $2, $3)", [
      event,
      org,
      staff,
    ]);
  }
  // Rows past their retention, which the sweeps may remove whoever runs them.
  await run(
    "INSERT INTO staff_session (staff_user_id, token_hash, created_at, last_seen_at, revoked_at) VALUES ($1, $2, now() - interval '40 days', now() - interval '40 days', now() - interval '35 days')",
    [staffB, hash()],
  );
  await run(
    "INSERT INTO staff_login_challenge (staff_user_id, token_hash, code_hash, expires_at, created_at) VALUES ($1, $2, $3, now() - interval '2 days', now() - interval '2 days')",
    [staffB, hash(), hash()],
  );
  await run(
    "INSERT INTO staff_password_reset (staff_user_id, token_hash, expires_at, created_at) VALUES ($1, $2, now() - interval '2 days', now() - interval '2 days')",
    [staffB, hash()],
  );
  await run(
    "INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at) VALUES ($1, 'aged@team.test', 'editor', $2, $3, now() - interval '40 days')",
    [f.orgB, hash(), staffB],
  );
  for (const [email, age] of [
    [SIGNUP_A, "0 seconds"],
    [SIGNUP_B, "0 seconds"],
    [SIGNUP_B, "2 days"],
  ] as const) {
    await run(
      `INSERT INTO staff_signup (token_hash, code_hash, email, organizer_name, accepted_terms, accepted_dpa, accepted_content, expires_at, created_at)
       VALUES ($1, $2, $3, 'Pending Co', '0.1', '0.1', '0.1', now() + interval '10 minutes', now() - interval '${age}')`,
      [hash(), hash(), email],
    );
  }
  return f;
}

const contextFor = (f: Fixtures, seat: Seat): RequestContext =>
  seat === "organizer"
    ? { organizerId: f.orgA, staffUserId: f.staffA }
    : seat === "staff"
      ? { staffUserId: f.staffA }
      : { playerId: f.playerA };

const probes = Object.entries(OWNED).flatMap(([table, owned]) =>
  owned.probes.map((probe) => [table, probe.seat, probe] as const),
);

describe.skipIf(TEST_DATABASE_URL === undefined)("cross-tenant isolation (database)", () => {
  let db: TestDatabase;
  let f: Fixtures;

  beforeAll(async () => {
    db = await createTestDatabase();
    f = await seedFixtures(db);
  });
  afterAll(async () => {
    await db.close();
  });

  /** `flagged`: the seat also carries the admin flag, with no admin account behind it (a forged flag, 0191). */
  const asA = <T extends Record<string, unknown>>(
    seat: Seat,
    sql: string,
    values: unknown[],
    flagged = false,
  ) =>
    withRequestContext(
      db.app,
      flagged ? { ...contextFor(f, seat), isAdmin: true } : contextFor(f, seat),
      async () => db.app.query<T>(sql, values),
    );

  const count = async (
    seat: Seat | "owner",
    sql: string,
    values: unknown[],
    flagged = false,
  ): Promise<number> => {
    const query = `SELECT count(*)::int AS n FROM ${sql}`;
    const result =
      seat === "owner"
        ? await db.owner.query<{ n: number }>(query, values)
        : await asA<{ n: number }>(seat, query, values, flagged);
    return result.rows[0]?.n ?? -1;
  };

  const press = (seat: Seat, event: string, category: string) =>
    asA(seat, "SELECT * FROM send_category_hint($1, $2, $3, $4)", [
      event,
      category,
      randomUUID(),
      randomUUID(),
    ]);

  it("keeps all announcement doors inside the caller's tenant and membership", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      const calls = [
        ["SELECT announcement_list($1)", [f.eventB]],
        ["SELECT announcement_list($1, true, now(), $2)", [f.eventB, randomUUID()]],
        ["SELECT * FROM announcement_preview($1)", [f.eventB]],
        [
          "SELECT * FROM announcement_send($1, '{}'::jsonb, NULL, $2, $3)",
          [f.eventB, randomUUID(), randomUUID()],
        ],
        ["SELECT announcement_cancel($1, $2, $3)", [f.eventB, randomUUID(), randomUUID()]],
      ] as const;
      for (const [sql, values] of calls)
        expect(await refusal(asA(seat, sql, [...values]))).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT member_announcements($1, 50)", [f.eventB]))).toBe(
        "AM403",
      );
    }
    expect(await count("owner", "announcement WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the session doors inside the caller's tenant, membership and assignment (T-505, T-505b)", async () => {
    const foreign = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO event_session (organizer_id, event_id, kind, title_en, starts_at, ends_at, access, created_by)
         VALUES ($1, $2, 'talk', 'B talk', now() + interval '1 day', now() + interval '2 days' - interval '23 hours', 'open', $3)
         RETURNING id`,
        [f.orgB, f.eventB, f.staffB],
      )
    ).rows[0]?.id as string;
    for (const seat of ["organizer", "staff", "player"] as const) {
      const team = [
        ["SELECT session_authorize($1)", [f.eventB]],
        ["SELECT session_list($1)", [f.eventB]],
        ["SELECT session_save($1, '{}'::jsonb, NULL, $2)", [f.eventB, randomUUID()]],
        ["SELECT session_save($1, '{}'::jsonb, $2, $3)", [f.eventB, foreign, randomUUID()]],
        ["SELECT session_import($1, '[]'::jsonb, $2)", [f.eventB, randomUUID()]],
        ["SELECT session_delete($1, $2, $3)", [f.eventB, foreign, randomUUID()]],
        [
          "SELECT session_registration_set($1, $2, false, NULL, $3)",
          [f.eventB, foreign, randomUUID()],
        ],
        [
          "SELECT * FROM session_message($1, $2, '{}'::jsonb, $3, $4)",
          [f.eventB, foreign, "0".repeat(64), randomUUID()],
        ],
        ["SELECT session_bulk_count($1, $2)", [f.eventB, foreign]],
        [
          "SELECT * FROM bulk_award($1, NULL, NULL, $2, 5, 'Talk', $3, $4)",
          [f.eventB, foreign, randomUUID(), randomUUID()],
        ],
      ] as const;
      for (const [sql, values] of team)
        expect(await refusal(asA(seat, sql, [...values])), sql).toBe("AN404");
      for (const sql of [
        "SELECT member_sessions($1)",
        "SELECT session_register($1, $2, false)",
        "SELECT session_cancel($1, $2)",
      ]) {
        expect(
          await refusal(asA(seat, sql, [f.eventB, foreign].slice(0, sql.includes("$2") ? 2 : 1))),
          sql,
        ).toBe("AM403");
      }
      expect(
        await refusal(asA(seat, "SELECT session_check_in($1, $2, 1)", [foreign, randomUUID()])),
        seat,
      ).toBe(seat === "player" ? "OP403" : "42501");
      expect(await refusal(asA(seat, "SELECT operator_sessions($1)", [f.eventB])), seat).toBe(
        seat === "player" ? "OP403" : "42501",
      );
    }
    // Organizer A's own event naming B's session: the session is not found there (T-505b).
    expect(
      await refusal(asA("organizer", "SELECT session_bulk_count($1, $2)", [f.eventA, foreign])),
    ).toBe("SS404");
    expect(await count("owner", "bulk_award WHERE session_id = $1", [foreign])).toBe(0);
    expect(await count("owner", "event_session WHERE event_id = $1", [f.eventB])).toBe(1);
    expect(await count("owner", "session_registration WHERE event_id = $1", [f.eventB])).toBe(0);
    expect(await count("owner", "session_attendance WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the map doors inside the caller's tenant and membership (T-506)", async () => {
    const foreign = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO event_map (organizer_id, event_id, name_en, position, created_by)
         VALUES ($1, $2, 'B floor', 1, $3) RETURNING id`,
        [f.orgB, f.eventB, f.staffB],
      )
    ).rows[0]?.id as string;
    const draft = JSON.stringify({ nameEn: "Forged" });
    const pin = JSON.stringify({ kind: "booth", nameEn: "Forged", x: 1, y: 1 });
    for (const seat of ["organizer", "staff", "player"] as const) {
      const team = [
        ["SELECT map_authorize($1)", [f.eventB]],
        ["SELECT map_list($1)", [f.eventB]],
        ["SELECT map_save($1, $2::jsonb, NULL, $3)", [f.eventB, draft, randomUUID()]],
        ["SELECT map_save($1, $2::jsonb, $3, $4)", [f.eventB, draft, foreign, randomUUID()]],
        ["SELECT map_delete($1, $2, $3)", [f.eventB, foreign, randomUUID()]],
        ["SELECT map_order($1, ARRAY[$2]::uuid[], $3)", [f.eventB, foreign, randomUUID()]],
        [
          "SELECT map_pin_save($1, $2, $3::jsonb, NULL, $4)",
          [f.eventB, foreign, pin, randomUUID()],
        ],
        ["SELECT map_pin_delete($1, $2, $3, $4)", [f.eventB, foreign, randomUUID(), randomUUID()]],
      ] as const;
      for (const [sql, values] of team)
        expect(await refusal(asA(seat, sql, [...values])), `${seat} ${sql}`).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT member_maps($1)", [f.eventB])), seat).toBe("AM403");
    }
    expect(await count("owner", "event_map WHERE event_id = $1", [f.eventB])).toBe(1);
    expect(await count("owner", "map_pin WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the sponsor doors inside the caller's tenant and membership (T-507)", async () => {
    const foreign = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO sponsor (organizer_id, event_id, name_en, tier, created_by)
         VALUES ($1, $2, 'B sponsor', 'gold', $3) RETURNING id`,
        [f.orgB, f.eventB, f.staffB],
      )
    ).rows[0]?.id as string;
    const draft = JSON.stringify({ nameEn: "Forged", tier: "gold" });
    for (const seat of ["organizer", "staff", "player"] as const) {
      const team = [
        ["SELECT sponsor_authorize($1)", [f.eventB]],
        ["SELECT sponsor_list($1)", [f.eventB]],
        ["SELECT sponsor_save($1, $2::jsonb, NULL, $3)", [f.eventB, draft, randomUUID()]],
        ["SELECT sponsor_save($1, $2::jsonb, $3, $4)", [f.eventB, draft, foreign, randomUUID()]],
        ["SELECT sponsor_delete($1, $2, $3)", [f.eventB, foreign, randomUUID()]],
        [
          "SELECT sponsor_tag_set($1, 'quest', $2, $3, $4)",
          [f.eventB, randomUUID(), foreign, randomUUID()],
        ],
      ] as const;
      for (const [sql, values] of team)
        expect(await refusal(asA(seat, sql, [...values])), `${seat} ${sql}`).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT member_sponsors($1)", [f.eventB])), seat).toBe(
        "AM403",
      );
    }
    expect(await count("owner", "sponsor WHERE event_id = $1", [f.eventB])).toBe(1);
    expect(await count("owner", "sponsor_tag WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the duplicate doors inside the caller's tenant (T-601, 0215)", async () => {
    const before = await count("owner", "category WHERE event_id = $1", [f.eventB]);
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const [from, to] of [
        [f.eventB, f.eventA],
        [f.eventA, f.eventB],
        [f.eventB, f.eventB],
      ] as const) {
        for (const [sql, values] of [
          ["SELECT event_copy_setup($1, $2, $3)", [from, to, randomUUID()]],
          ["SELECT * FROM event_copy_pictures($1, $2)", [from, to]],
          ["SELECT event_copy_pictures_done($1, $2, $3::uuid[])", [from, to, [randomUUID()]]],
        ] as const) {
          expect(
            await refusal(asA(seat, sql, [...values])),
            `${seat} ${sql} ${from} to ${to}`,
          ).toBe("AN404");
        }
      }
    }
    expect(await count("owner", "media_object WHERE request_key LIKE 'copy:%'", [])).toBe(0);
    expect(await count("owner", "category WHERE event_id = $1", [f.eventB])).toBe(before);
    expect(await count("owner", "audit_log WHERE action = 'event.duplicate'", [])).toBe(0);
  });

  it("keeps the template door inside the caller's tenant and the list to the team (T-601b)", async () => {
    const before = await count("owner", "category WHERE event_id = $1", [f.eventB]);
    const questsBefore = await count("owner", "quest WHERE event_id = $1", [f.eventB]);
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(
        await refusal(
          asA(seat, "SELECT event_apply_template($1, 'festival', $2)", [f.eventB, randomUUID()]),
        ),
        `${seat} onto B's event`,
      ).toBe("AN404");
    }
    expect(await refusal(asA("player", "SELECT event_templates()", []))).toBe("AN404");
    expect(await count("owner", "category WHERE event_id = $1", [f.eventB])).toBe(before);
    expect(await count("owner", "quest WHERE event_id = $1", [f.eventB])).toBe(questsBefore);
    expect(await count("owner", "audit_log WHERE action = 'event.template'", [])).toBe(0);
  });

  it("keeps the rating and survey-link doors inside the caller's tenant and membership (T-508)", async () => {
    const foreign = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, visible, type_config)
         VALUES ($1, $2, 'survey', 'B survey', 10, 1, true,
                 '{"questions":[{"id":"q","kind":"rating","text":{"ar":null,"en":"Q"},"required":true}]}')
         RETURNING id`,
        [f.eventB, f.categoryB],
      )
    ).rows[0]?.id as string;
    for (const seat of ["organizer", "staff", "player"] as const) {
      const team = [
        ["SELECT quest_rating_scores($1)", [f.eventB]],
        ["SELECT survey_share_state($1, $2)", [f.eventB, foreign]],
        [
          "SELECT survey_share_save($1, $2, repeat('a', 64), $3)",
          [f.eventB, foreign, randomUUID()],
        ],
        ["SELECT survey_share_revoke($1, $2, $3)", [f.eventB, foreign, randomUUID()]],
        ["SELECT survey_summary($1, $2)", [f.eventB, foreign]],
      ] as const;
      for (const [sql, values] of team)
        expect(await refusal(asA(seat, sql, [...values])), `${seat} ${sql}`).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT rate_quest($1, 'up')", [foreign])), seat).toBe(
        "QR404",
      );
      expect(
        (await asA(seat, "SELECT member_quest_rating($1) AS r", [foreign])).rows[0]?.["r"] ?? null,
        seat,
      ).toBeNull();
    }
    expect(await count("owner", "survey_share WHERE event_id = $1", [f.eventB])).toBe(0);
    expect(await count("owner", "quest_rating WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the control room's reads inside the caller's tenant and membership (T-603)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT * FROM control_feed($1, 30)",
        "SELECT * FROM control_counts($1)",
        "SELECT * FROM control_done($1)",
      ]) {
        expect(await refusal(asA(seat, sql, [f.eventB])), `${seat} ${sql}`).toBe("AN404");
      }
    }
  });

  it("keeps the operator activity and the staff briefing inside the caller's tenant and membership (T-617)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT operator_activity($1, 5)", [f.eventB])), seat).toBe(
        "AN404",
      );
      expect(
        await refusal(
          asA(seat, "SELECT * FROM staff_briefing_send($1, '{}'::jsonb, $2, $3)", [
            f.eventB,
            "key",
            randomUUID(),
          ]),
        ),
        seat,
      ).toBe("AN404");
    }
  });

  it("keeps the platform health, numbers, overview and admin sessions from every tenant seat (T-709, 0220)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT console_health()",
        "SELECT console_live()",
        "SELECT console_numbers()",
        "SELECT console_queues()",
        "SELECT console_admin_accounts(900, 28800)",
        "SELECT console_admin_sessions(gen_random_uuid(), 900, 28800)",
        "SELECT admin_end_session(gen_random_uuid(), 'A reason long enough', gen_random_uuid())",
      ]) {
        expect(await refusal(asA(seat, sql, [])), `${seat} ${sql}`).toBe("QE403");
      }
    }
  });

  it("keeps the App Review demo's doors from every tenant seat, and its accounts out of every tenant (T-710)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT console_review_demo()",
        "SELECT console_review_demo_close(gen_random_uuid())",
        "SELECT console_review_demo_create('+966500000730', '\\x00', '\\x00', ARRAY['shop'], gen_random_uuid())",
      ]) {
        expect(await refusal(asA(seat, sql, [])), `${seat} ${sql}`).toBe("QE403");
      }
    }
    const [demo] = (
      await db.owner.query<{ player: string }>(
        `WITH p AS (INSERT INTO player (username) VALUES ('rd_cross_reviewer') RETURNING id),
              r AS (INSERT INTO review_demo_player (player_id, role) SELECT id, 'reviewer' FROM p RETURNING player_id)
         SELECT (SELECT player_id FROM r) AS player`,
      )
    ).rows;
    const assignA =
      "INSERT INTO staff_assignment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)";
    expect(await refusal(db.owner.query(assignA, [f.orgA, f.eventA, demo?.player]))).toBe("RD404");
    expect(
      await refusal(
        db.owner.query(
          "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
          [f.orgB, f.eventB, demo?.player],
        ),
      ),
    ).toBe("RD404");
  });

  it("keeps the feature usage of every organizer from every tenant seat (T-714)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(
        await refusal(
          asA(seat, "SELECT console_feature_usage(NULL, NULL, 50, ARRAY['shop', 'cheers'])", []),
        ),
        seat,
      ).toBe("QE403");
    }
  });

  it("keeps a support view inside its one event, read-only, and its log from every tenant seat (T-712)", async () => {
    const admin =
      (
        await db.owner.query<{ id: string }>(
          `INSERT INTO staff_user (email, password_hash, platform_role)
           VALUES ('view-cross@questify.test', 'h', 'admin') RETURNING id`,
        )
      ).rows[0]?.id ?? "";
    const otherA =
      (
        await db.owner.query<{ id: string }>(
          `INSERT INTO event (organizer_id, join_code, name_en, status, access, starts_at, ends_at)
           VALUES ($1, 'XVIEW1', 'Other A', 'live', 'private', now() - interval '1 hour', now() + interval '1 day')
           RETURNING id`,
          [f.orgA],
        )
      ).rows[0]?.id ?? "";
    const grant = await withRequestContext(
      db.app,
      { isAdmin: true, staffUserId: admin },
      async () =>
        db.app.query<{ grant_id: string }>("SELECT * FROM support_open($1, 'view', $2, NULL)", [
          f.eventA,
          "Checking the board for organizer A",
        ]),
    );
    const view = (organizerId: string, sql: string, values: unknown[]) =>
      withRequestContext(db.app, { organizerId, staffUserId: admin, readOnly: true }, async () =>
        db.app.query(sql, values),
      );
    const tickets = "SELECT * FROM event_tickets($1, 'open', NULL, NULL, 10)";
    expect((await view(f.orgA, tickets, [f.eventA])).rows).toEqual([]);
    for (const [organizer, event] of [
      [f.orgA, otherA],
      [f.orgB, f.eventB],
      [f.orgA, f.eventB],
    ] as const) {
      expect(await refusal(view(organizer, tickets, [event])), `${organizer} ${event}`).toBe(
        "AN404",
      );
    }
    expect(
      (await view(f.orgB, "SELECT app_organizer_id() AS org, app_event_scope() AS scope", [])).rows,
    ).toEqual([{ org: null, scope: [] }]);
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(
        await refusal(
          asA(seat, "SELECT support_view_log($1, 'GET /events', '{}'::jsonb, NULL)", [
            grant.rows[0]?.grant_id,
          ]),
        ),
        seat,
      ).toBe("SG404");
    }
    await db.owner.query(
      "UPDATE support_grant SET closed_at = now(), close_kind = 'admin' WHERE admin_id = $1",
      [admin],
    );
  });

  it("keeps the console player tools from every tenant seat (T-704)", async () => {
    const note = "'A note long enough to pass'";
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT console_player_search('username', 'abc', gen_random_uuid())",
        "SELECT console_player_record($1, gen_random_uuid())",
        "SELECT console_player_ledger($1, NULL, NULL, gen_random_uuid())",
        `SELECT console_player_contact($1, 'support_request', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_rename_player($1, 'other_name', 'spam', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_reset_player_sign_in($1, 'other', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_contact_return_open($1, 'phone', '+966500000000', '\\x00', '\\x00', 'other', ${note}, gen_random_uuid())`,
        "SELECT admin_contact_return_unsent(gen_random_uuid(), gen_random_uuid())",
      ]) {
        const values = sql.includes("$1") ? [f.playerA] : [];
        expect(await refusal(asA(seat, sql, values)), `${seat} ${sql}`).toBe("QE403");
      }
    }
  });

  it("keeps the ban and word-list doors from every tenant seat, and a player's blocks to that player (T-705)", async () => {
    const note = "'A note long enough to pass'";
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        `SELECT * FROM admin_ban_player($1, 'spam', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_lift_ban($1, 'other', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_revoke_tiers($1, '[{"achievementId": "quests-done", "tier": "bronze"}]', 'cheating', ${note}, gen_random_uuid())`,
        `SELECT * FROM admin_restore_tiers($1, '[{"achievementId": "quests-done", "tier": "bronze"}]', 'mistake', ${note}, gen_random_uuid())`,
        "SELECT console_words(NULL, NULL, NULL, NULL)",
        "SELECT admin_word_add('gnarl', 'word', 'en', gen_random_uuid())",
        "SELECT admin_word_remove('gnarl', gen_random_uuid())",
        "SELECT console_retired_usernames(NULL, NULL)",
        "SELECT admin_unretire_username('gnarl', gen_random_uuid())",
        "SELECT console_name_allow(NULL, NULL, NULL)",
        "SELECT admin_name_allow_add('gnarlan', gen_random_uuid())",
        "SELECT admin_name_allow_remove('nasser', gen_random_uuid())",
      ]) {
        const values = sql.includes("$1") ? [f.playerB] : [];
        expect(await refusal(asA(seat, sql, values)), `${seat} ${sql}`).toBe("QE403");
      }
    }
    await db.owner.query("INSERT INTO player_block (blocker_id, blocked_id) VALUES ($1, $2)", [
      f.playerB,
      f.playerA,
    ]);
    try {
      for (const seat of ["organizer", "staff", "player"] as const) {
        const blocks = await asA<{ r: unknown[] }>(seat, "SELECT own_blocks() AS r", []).then(
          (result) => result.rows[0]?.r,
          () => [],
        );
        expect(blocks, seat).toEqual([]);
      }
      expect(await refusal(asA("organizer", "SELECT block_player('khalid_m')", []))).toBe("42501");
    } finally {
      await db.owner.query("DELETE FROM player_block WHERE blocker_id = $1", [f.playerB]);
    }
  });

  it("keeps the moderation doors from every tenant seat and reports bound to a player (T-705b)", async () => {
    const note = "'A note long enough to pass'";
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT console_reports(NULL, gen_random_uuid())",
        "SELECT console_report('event', $1, gen_random_uuid())",
        "SELECT admin_report_resolve('event', $1, 'dismissed', gen_random_uuid())",
        "SELECT console_flags(gen_random_uuid())",
        `SELECT * FROM admin_unpublish('quest', $1, 'spam', ${note}, gen_random_uuid())`,
        `SELECT admin_republish('quest', $1, ${note}, gen_random_uuid())`,
      ]) {
        const values = sql.includes("$1") ? [f.eventB] : [];
        expect(await refusal(asA(seat, sql, values)), `${seat} ${sql}`).toBe("QE403");
      }
    }
    for (const seat of ["organizer", "staff"] as const) {
      expect(
        await refusal(
          asA(seat, "SELECT report_content('event', $1, NULL, NULL, 'spam', NULL)", [f.eventA]),
        ),
        seat,
      ).toBe("42501");
    }
    expect(
      await refusal(
        asA("player", "SELECT report_content('event', $1, NULL, NULL, 'spam', NULL)", [f.eventB]),
      ),
    ).toBe("RP404");
  });

  it("keeps the catalog editors from every tenant seat (T-709b to T-709d)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT admin_xp_table()",
        "SELECT admin_xp_table_save('{}', NULL, true, gen_random_uuid())",
        "SELECT admin_xp_table_preview('{}')",
        "SELECT admin_items()",
        "SELECT admin_item_save('level-2', '{}', NULL, gen_random_uuid())",
        "SELECT admin_item_create('{}', gen_random_uuid())",
        "SELECT admin_templates()",
        "SELECT admin_template_save('conference', '{}', NULL, gen_random_uuid())",
        "SELECT admin_achievements()",
        "SELECT admin_achievement_save('quests-done', '{}', NULL, true, gen_random_uuid())",
        "SELECT admin_amounts()",
        "SELECT admin_amounts_save('{}', NULL, gen_random_uuid())",
        "SELECT admin_home_layout()",
        "SELECT admin_home_layout_save('{}', NULL, gen_random_uuid())",
        "SELECT admin_level_titles()",
        "SELECT admin_level_titles_save('{}', NULL, gen_random_uuid())",
        "SELECT admin_player_intro()",
        "SELECT admin_player_intro_save('{}', NULL, gen_random_uuid())",
      ]) {
        expect(await refusal(asA(seat, sql, [])), `${seat} ${sql}`).toBe("QE403");
      }
    }
  });

  it("keeps the go-live checklist inside the caller's tenant and membership (T-618)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT event_readiness($1)", [f.eventB])), seat).toBe(
        "AN404",
      );
    }
  });

  it("keeps the inbox counts inside the caller's tenant and membership (T-616)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT event_inbox($1)", [f.eventB])), seat).toBe("AN404");
    }
  });

  it("keeps an organizer's name with its own owner (0223)", async () => {
    const editor = await addMember(db.owner, f.orgA, "editor");
    const seats: readonly RequestContext[] = [
      contextFor(f, "organizer"),
      contextFor(f, "staff"),
      contextFor(f, "player"),
      { organizerId: f.orgB, staffUserId: f.staffA },
      { organizerId: f.orgB, staffUserId: f.staffA, isAdmin: true },
      {},
    ];
    const rename = (context: RequestContext, org: string, name = "Taken Over") =>
      withRequestContext(db.app, context, () =>
        db.app.query<{ name: string }>("SELECT organizer_rename($1, $2, NULL) AS name", [
          org,
          name,
        ]),
      );
    for (const context of seats) {
      expect(await refusal(rename(context, f.orgB)), JSON.stringify(context)).toBe("QE403");
    }
    expect(
      await refusal(rename({ organizerId: f.orgA, staffUserId: editor }, f.orgA)),
      "an editor of the organizer",
    ).toBe("QE403");
    expect(await refusal(rename(contextFor(f, "organizer"), f.orgA, "x"))).toBe("23514");
    expect(await refusal(rename(contextFor(f, "organizer"), f.orgA, " spaced "))).toBe("23514");
    const names = "SELECT count(*)::int AS n FROM organizer WHERE name = 'Taken Over'";
    expect((await db.owner.query<{ n: number }>(names)).rows[0]?.n).toBe(0);
  });

  it("keeps the analytics inside the caller's tenant and membership (T-607)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT analytics_authorize($1)",
        "SELECT analytics_participation($1)",
        "SELECT analytics_quests($1)",
        "SELECT analytics_economy($1)",
        "SELECT analytics_activity($1)",
        "SELECT export_players($1, '-infinity', gen_random_uuid(), 10)",
        "SELECT export_redemptions($1, '-infinity', gen_random_uuid(), 10)",
        "SELECT export_submissions($1, '-infinity', 0, 10)",
        "SELECT export_surveys($1)",
        "SELECT export_completions($1, '-infinity', 0, 10)",
        "SELECT export_start($1, 'players', NULL, gen_random_uuid())",
        "SELECT export_start($1, 'report_view', NULL, gen_random_uuid())",
        "SELECT analytics_sponsor($1, gen_random_uuid())",
      ]) {
        expect(await refusal(asA(seat, sql, [f.eventB])), `${seat} ${sql}`).toBe("AN404");
      }
    }
  });

  it("keeps the live points edits inside the caller's tenant and membership (T-604)", async () => {
    const [questB] = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points) VALUES ($1, $2, 'scan_qr', 'B', 5)
         RETURNING id`,
        [f.eventB, f.categoryB],
      )
    ).rows;
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const [sql, values] of [
        [
          "SELECT * FROM apply_past_points($1, $2, 0, $3, $4)",
          [f.eventB, questB?.id, randomUUID(), randomUUID()],
        ],
        ["SELECT * FROM quest_points_impact($1, $2, 10)", [f.eventB, questB?.id]],
        [
          "SELECT * FROM delete_played_quest($1, $2, true, NULL, $3)",
          [f.eventB, questB?.id, randomUUID()],
        ],
        ["SELECT * FROM past_points_replay($1, 'k')", [f.eventB]],
      ] as const) {
        expect(await refusal(asA(seat, sql, [...values])), `${seat} ${sql}`).toBe("AN404");
      }
    }
    const [row] = (
      await db.owner.query<{ deleted_at: Date | null }>(
        "SELECT deleted_at FROM quest WHERE id = $1",
        [questB?.id],
      )
    ).rows;
    expect(row?.deleted_at).toBeNull();
  });

  it("keeps pause and skip inside the caller's tenant and membership (T-603b)", async () => {
    const [questB] = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points) VALUES ($1, $2, 'scan_qr', 'B', 5)
         RETURNING id`,
        [f.eventB, f.categoryB],
      )
    ).rows;
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT set_quest_paused($1, $2, true, $3)",
        "SELECT set_step_skipped($1, $2, true, $3)",
      ]) {
        expect(
          await refusal(asA(seat, sql, [f.eventB, questB?.id, randomUUID()])),
          `${seat} ${sql}`,
        ).toBe("AN404");
      }
    }
    const [row] = (
      await db.owner.query<{ paused_at: Date | null }>(
        "SELECT paused_at FROM quest WHERE id = $1",
        [questB?.id],
      )
    ).rows;
    expect(row?.paused_at).toBeNull();
  });

  it("keeps the Cheers doors inside the caller's tenant and membership (T-509)", async () => {
    for (const seat of ["organizer", "staff", "player"] as const) {
      const team = [
        ["SELECT event_cheers($1)", [f.eventB]],
        ["SELECT start_cheers_moment($1, 5, $2)", [f.eventB, randomUUID()]],
        ["SELECT stop_cheers_moment($1, $2)", [f.eventB, randomUUID()]],
      ] as const;
      for (const [sql, values] of team)
        expect(await refusal(asA(seat, sql, [...values])), `${seat} ${sql}`).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT send_cheer($1, 'heart')", [f.eventB])), seat).toBe(
        "CH404",
      );
      expect(
        (await asA(seat, "SELECT member_cheers($1) AS r", [f.eventB])).rows[0]?.["r"] ?? null,
        seat,
      ).toBeNull();
    }
    expect(await count("owner", "cheers_moment WHERE event_id = $1", [f.eventB])).toBe(0);
    expect(await count("owner", "cheer WHERE event_id = $1", [f.eventB])).toBe(0);
  });

  it("keeps the streak doors inside their tenant and their player (T-405)", async () => {
    const organizer = contextFor(f, "organizer");
    expect(
      await refusal(
        asA("organizer", "SELECT set_event_streak($1, true, 5, '{}', '{}', $2)", [
          f.eventB,
          randomUUID(),
        ]),
      ),
    ).toBe("AN404");
    expect(await refusal(asA("organizer", "SELECT event_streak_settings($1)", [f.eventB]))).toBe(
      "AN404",
    );
    expect(await refusal(asA("organizer", "SELECT event_streak_settings($1)", [f.eventA]))).toBe(
      "none",
    );
    expect(await count("owner", "event_streak WHERE event_id = $1", [f.eventB])).toBe(0);
    expect((await asA("player", "SELECT * FROM own_event_streak($1)", [f.eventB])).rows).toEqual(
      [],
    );
    expect(
      (await asA("player", "SELECT * FROM own_event_streak($1)", [f.eventA])).rows,
    ).toHaveLength(1);
    // An organizer seat has no player: no daily streak and no streak bonus of anyone's completion.
    const seen = await withRequestContext(db.app, organizer, async () =>
      db.app.query("SELECT own_daily_streak() AS d"),
    );
    expect(seen.rows).toEqual([{ d: null }]);
    // No door the API role holds reads the Questify days apart from the caller-bound two.
    const { rows } = await db.owner.query<{ name: string }>(
      `SELECT p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND has_function_privilege('questify_app', p.oid, 'EXECUTE')
         AND p.prosrc ~ '(questify_streak_day|daily_streak_of|daily_streak_length|questify_streak_reward)'
       ORDER BY 1`,
    );
    expect(rows.map((row) => row.name)).toEqual(["own_daily_streak", "questify_sync"]);
  });

  it("keeps the invitation doors inside their tenant (T-409)", async () => {
    await db.owner.query(
      `INSERT INTO platform_setting (key, value) VALUES ('features', '{"invitationCampaigns": {"enabled": true}}')
       ON CONFLICT (key) DO UPDATE SET value = platform_setting.value || excluded.value`,
    );
    const { rows } = await db.owner.query<{ id: string }>(
      `INSERT INTO invitation_campaign (organizer_id, event_id, request_id, fingerprint, size)
       VALUES ($1, $2, gen_random_uuid(), 'b', 50) RETURNING id`,
      [f.orgB, f.publicEventB],
    );
    const theirs = rows[0]?.id;
    const key = randomUUID();
    expect(await refusal(asA("organizer", "SELECT invitation_list($1)", [f.publicEventB]))).toBe(
      "IV404",
    );
    expect(
      await refusal(
        asA("organizer", `SELECT invitation_request($1, '{"size": 50}', $2)`, [
          f.publicEventB,
          key,
        ]),
      ),
    ).toBe("IV404");
    for (const event of [f.publicEventB, f.eventA]) {
      expect(
        await refusal(
          asA("organizer", "SELECT invitation_cancel($1, $2, $3)", [event, theirs, key]),
        ),
      ).toBe("IV404");
    }
    for (const seat of ["staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT invitation_list($1)", [f.publicEventB]))).toBe(
        "IV404",
      );
    }
    // Only an active platform admin reaches the console's doors; a team seat is refused like anyone else.
    expect(await refusal(asA("organizer", "SELECT invitation_admin_get($1)", [theirs]))).toBe(
      "QY403",
    );
    expect(
      await count("owner", "invitation_campaign WHERE state = 'requested' AND id = $1", [theirs]),
    ).toBe(1);
    await db.owner.query("DELETE FROM invitation_campaign WHERE id = $1", [theirs]);
  });

  it("keeps the notification center, mutes and devices to the calling player (T-501)", async () => {
    await db.owner.query(
      `INSERT INTO notice_kind (kind, class, priority, ttl) VALUES ('tenant_probe', 'personal', 0, '1 day')`,
    );
    const { rows } = await db.owner.query<{ id: string; player_id: string }>(
      `WITH n AS (INSERT INTO notice (kind, player_id, audience, dedupe, expires_at, fanned_at)
                  SELECT 'tenant_probe', p, 'player', 'tenant_probe:' || p, now() + interval '1 day', now()
                  FROM unnest(ARRAY[$1::uuid, $2::uuid]) p RETURNING id, player_id)
       INSERT INTO notification (notice_id, player_id) SELECT id, player_id FROM n RETURNING id, player_id`,
      [f.playerA, f.playerB],
    );
    const mine = rows.find((row) => row.player_id === f.playerA)?.id;
    const theirs = rows.find((row) => row.player_id === f.playerB)?.id;
    const listed = await asA<{ r: Array<{ id: number }> }>(
      "player",
      "SELECT own_notifications(NULL, 50) AS r",
      [],
    );
    expect(listed.rows[0]?.r.map((row) => String(row.id))).toEqual([mine]);
    await asA("player", "SELECT mark_notifications_read($1::bigint[])", [[theirs]]);
    expect(await count("owner", "notification WHERE id = $1 AND read_at IS NULL", [theirs])).toBe(
      1,
    );
    await asA("player", "SELECT mark_notifications_read(NULL)", []);
    expect(await count("owner", "notification WHERE id = $1 AND read_at IS NULL", [theirs])).toBe(
      1,
    );
    // A team seat has no player: no center, no topics, no device, and no table right at all.
    for (const seat of ["organizer", "staff"] as const) {
      expect(await refusal(asA(seat, "SELECT own_notifications(NULL, 50)", []))).toBe("PN401");
      expect(await refusal(asA(seat, "SELECT mark_notifications_read(NULL)", []))).toBe("PN401");
      expect(await refusal(asA(seat, "SELECT own_push_topics()", []))).toBe("PN401");
      expect(await refusal(asA(seat, "SELECT set_push_topics('{rank}', '{}')", []))).toBe("PN401");
      expect(await refusal(asA(seat, "SELECT push_device_remove($1)", [Buffer.alloc(32)]))).toBe(
        "PN401",
      );
      expect(
        (await asA<{ n: number }>(seat, "SELECT own_unread_notifications() AS n", [])).rows,
      ).toEqual([{ n: 0 }]);
    }
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const table of [
        "notification",
        "notice",
        "push_device",
        "push_send",
        "push_topic_mute",
        "push_topic_on",
        "event_topic_off",
        "notice_kind",
      ]) {
        expect(await refusal(asA(seat, `SELECT 1 FROM ${table} LIMIT 1`, [])), table).toBe("42501");
      }
      expect(await refusal(asA(seat, "SELECT * FROM push_claim('{fcm}', 1)", []))).toBe("PN403");
      // The due scans write notices for every tenant's reservations and event moments: the system seat only
      // (T-501d, T-501e; T-501f's streak and shop scans too).
      expect(await refusal(asA(seat, "SELECT push_due()", []))).toBe("PN403");
      // The invitation hand-off writes promotional notices for every tenant's campaigns: the system seat only (T-501f).
      expect(await refusal(asA(seat, "SELECT invitation_push_hand()", []))).toBe("IV403");
    }
    await db.owner.query("DELETE FROM notice WHERE kind = 'tenant_probe'");
    await db.owner.query("DELETE FROM notice_kind WHERE kind = 'tenant_probe'");
  });

  it("keeps organizer alert switches to the calling member and the rank push and alert sender to the system (T-503)", async () => {
    // B's owner has switched one type off: A's seat must neither read nor change it.
    await db.owner.query(
      "INSERT INTO organizer_alert_switch (organizer_id, staff_user_id, alert_type, enabled) VALUES ($1, $2, 'activated', false)",
      [f.orgB, f.staffB],
    );
    const outboxOfB = await count("owner", "organizer_alert WHERE organizer_id = $1", [f.orgB]);
    // A's member reads and sets only their own switches, and only for their own organizer.
    const own = await asA<{ r: Record<string, boolean> }>(
      "organizer",
      "SELECT own_alert_switches($1) AS r",
      [f.orgA],
    );
    expect(own.rows[0]?.r["activated"]).toBe(true);
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT own_alert_switches($1)", [f.orgB])), seat).toBe(
        "AL404",
      );
      expect(
        await refusal(
          asA(seat, "SELECT set_own_alert_switches($1, $2::jsonb, NULL)", [
            f.orgB,
            JSON.stringify({
              activated: true,
              stock_low: true,
              codes_low: true,
              new_flags: true,
              content_unpublished: true,
              support_access: true,
              size_limit: true,
            }),
          ]),
        ),
        seat,
      ).toBe("AL404");
      for (const table of ["organizer_alert_switch", "organizer_alert", "rank_top_snapshot"]) {
        expect(await refusal(asA(seat, `SELECT 1 FROM ${table} LIMIT 1`, [])), table).toBe("42501");
        expect(await refusal(asA(seat, `DELETE FROM ${table}`, [])), table).toBe("42501");
      }
      // The sender, the flag scan and the rank tick write for every tenant: the system seat only.
      for (const call of [
        "SELECT * FROM alert_claim(5)",
        "SELECT alert_settle(true)",
        "SELECT alert_scan_flags(10)",
        "SELECT * FROM rank_push_events(10)",
      ]) {
        expect(await refusal(asA(seat, call, [])), call).toBe("PN403");
      }
      expect(await refusal(asA(seat, "SELECT rank_push_diff($1)", [f.eventB])), seat).toBe("PN403");
    }
    expect(
      await count("owner", "organizer_alert_switch WHERE organizer_id = $1 AND enabled", [f.orgB]),
    ).toBe(0);
    expect(await count("owner", "organizer_alert WHERE organizer_id = $1", [f.orgB])).toBe(
      outboxOfB,
    );
    await db.owner.query("DELETE FROM organizer_alert_switch WHERE organizer_id = $1", [f.orgB]);
  });

  it("keeps the hidden-category hint to the team that edits the event, and the reveal to the fan-out (T-501g)", async () => {
    const hidden = async (event: string) =>
      (
        await db.owner.query<{ id: string }>(
          "INSERT INTO category (event_id, name_en, hidden) VALUES ($1, 'Secret garden', true) RETURNING id",
          [event],
        )
      ).rows[0]?.id ?? "";
    const mine = await hidden(f.eventA);
    const theirs = await hidden(f.eventB);
    // B's event, B's category, and B's category through A's own event: A's team finds nothing to hint.
    for (const [event, category] of [
      [f.eventB, theirs],
      [f.eventA, theirs],
    ] as const) {
      expect(await refusal(press("organizer", event, category))).toBe("AN404");
      expect(
        await refusal(
          asA("organizer", "SELECT * FROM category_hint_preview($1, $2)", [event, category]),
        ),
      ).toBe("AN404");
    }
    // Staff on their own and a player have no organizer or no staff seat: no event of A's or B's is theirs to hint.
    for (const seat of ["staff", "player"] as const) {
      for (const [event, category] of [
        [f.eventA, mine],
        [f.eventB, theirs],
      ] as const) {
        expect(await refusal(press(seat, event, category)), seat).toBe("AN404");
        expect(
          await refusal(
            asA(seat, "SELECT * FROM category_hint_preview($1, $2)", [event, category]),
          ),
          seat,
        ).toBe("AN404");
      }
    }
    expect(await count("owner", "notice WHERE kind = 'category_hint'", [])).toBe(0);
    // Nobody but the fan-out writes a reveal: no seat runs it, reads the table or writes to it.
    for (const seat of ["organizer", "staff", "player"] as const) {
      expect(await refusal(asA(seat, "SELECT push_fan_out()", [])), seat).toBe("PN403");
      expect(await refusal(asA(seat, "SELECT 1 FROM category_reveal LIMIT 1", [])), seat).toBe(
        "42501",
      );
      expect(
        await refusal(
          asA(
            seat,
            "INSERT INTO category_reveal (organizer_id, event_id, enrollment_id, category_id) VALUES ($1, $2, $3, $4)",
            [f.orgB, f.eventB, randomUUID(), theirs],
          ),
        ),
        seat,
      ).toBe("42501");
    }
    // A's own team hints A's own category; B's stays untouched.
    expect((await press("organizer", f.eventA, mine)).rows).toEqual([
      { sent: true, replayed: false },
    ]);
    expect(
      await count("owner", "notice WHERE kind = 'category_hint' AND event_id = $1", [f.eventA]),
    ).toBe(1);
    expect(
      await count("owner", "notice WHERE kind = 'category_hint' AND event_id = $1", [f.eventB]),
    ).toBe(0);
    expect(
      await count("owner", "category_reveal WHERE category_id = ANY ($1)", [[mine, theirs]]),
    ).toBe(0);
    await db.owner.query("DELETE FROM notice WHERE kind = 'category_hint'");
    await db.owner.query("DELETE FROM category WHERE id = ANY ($1)", [[mine, theirs]]);
  });

  it("keeps name display inside the caller's tenant: no change to B's setting, no name or notice of B's players (T-615)", async () => {
    const setting =
      "UPDATE event SET name_display = 'full_name', name_audience = 'everyone' WHERE id = $1 RETURNING id";
    expect((await asA("organizer", setting, [f.eventB])).rows).toEqual([]);
    expect(
      await count("owner", "event WHERE id = $1 AND name_display = 'username'", [f.eventB]),
    ).toBe(1);
    const [enrollmentB] = (
      await db.owner.query<{ id: string }>(
        "SELECT id FROM enrollment WHERE event_id = $1 AND player_id = $2",
        [f.eventB, f.playerB],
      )
    ).rows;
    expect(enrollmentB?.id).toBeDefined();
    const doors: readonly [string, unknown[], string | "empty"][] = [
      ["SELECT player_name_display($1) AS display", [f.eventB], "null"],
      ["SELECT * FROM ranking_names($1, ARRAY[$2::uuid])", [f.eventB, enrollmentB?.id], "QR403"],
      ["SELECT join_name_notice($1, 'everyone')", [enrollmentB?.id], "42501"],
      ["SELECT desk_full_name($1, 'khalid_m')", [f.eventB], "OP403"],
      ["SELECT * FROM event_results($1)", [f.eventB], "empty"],
    ];
    for (const [sql, values, expected] of doors) {
      for (const seat of ["organizer", "staff", "player"] as const) {
        const outcome = await refusal(asA(seat, sql, values));
        if (expected === "null" || expected === "empty") {
          expect(outcome, `${seat} ${sql}`).toBe("none");
        } else {
          expect(outcome, `${seat} ${sql}`).toBe(expected);
        }
      }
    }
    expect((await asA("player", doors[0]?.[0] ?? "", [f.eventB])).rows).toEqual([
      { display: null },
    ]);
    expect((await asA("player", doors[4]?.[0] ?? "", [f.eventB])).rows).toEqual([]);
    expect(
      await count("owner", "enrollment WHERE event_id = $1 AND name_notice IS NOT NULL", [
        f.eventB,
      ]),
    ).toBe(0);
  });

  it("keeps the recap to the calling player and their own events (T-410)", async () => {
    const recap = "SELECT status_now FROM event_recap($1)";
    expect((await asA("player", recap, [f.eventA])).rows).toEqual([{ status_now: "live" }]);
    for (const event of [f.eventB, f.publicEventB]) {
      expect((await asA("player", recap, [event])).rows).toEqual([]);
    }
    // A team seat has no player: no recap of anyone, its own events included.
    for (const seat of ["organizer", "staff"] as const) {
      expect((await asA(seat, recap, [f.eventA])).rows).toEqual([]);
    }
    // B's event: organizer A can neither change its window nor see it move.
    const days = "UPDATE event SET shop_days_after = 9 WHERE id = $1 RETURNING id";
    expect((await asA("organizer", days, [f.eventB])).rows).toEqual([]);
    expect(await count("owner", "event WHERE id = $1 AND shop_days_after = 9", [f.eventB])).toBe(0);
  });

  it("gives no seat a hand in archiving: A's call moves B's events by the rule alone, as the system (T-411)", async () => {
    // B's private events: one due (ended 31 days ago, revealed, nothing held), one not (its shop still open).
    const ended = async (code: string, endedAgo: string) => {
      const { rows } = await db.owner.query<{ id: string }>(
        `INSERT INTO event (organizer_id, join_code, name_en, status, access, starts_at, ends_at)
         VALUES ($1, $2, 'Archive B', 'ended', 'private', now() - $3::interval - interval '1 day',
                 now() - $3::interval)
         RETURNING id`,
        [f.orgB, code, endedAgo],
      );
      await db.owner.query(
        `INSERT INTO event_result (event_id, organizer_id, revealed_at, claim_until)
         VALUES ($1, $2, now(), now() + interval '1 day')`,
        [rows[0]?.id, f.orgB],
      );
      return rows[0]?.id ?? "";
    };
    const due = await ended("ARCHB1", "31 days");
    const notDue = await ended("ARCHB2", "1 day");
    const untouched = [f.eventA, f.eventB, f.publicEventB, notDue];
    const before = await db.owner.query<{ id: string; status: string }>(
      "SELECT id, status FROM event WHERE id = ANY($1) ORDER BY id",
      [untouched],
    );
    for (const seat of ["organizer", "staff", "player"] as const) {
      await asA(seat, "SELECT archive_ended_events()", []);
    }
    const after = await db.owner.query(
      "SELECT id, status FROM event WHERE id = ANY($1) ORDER BY id",
      [untouched],
    );
    expect(after.rows).toEqual(before.rows);
    // The due one goes by the rule, once, audited as the system: no seat of A is named on B's row.
    const moved = await db.owner.query(
      `SELECT e.status, a.actor_type, a.actor_id, a.organizer_id FROM event e
       JOIN audit_log a ON a.event_id = e.id AND a.after ->> 'status' = 'archived' WHERE e.id = $1`,
      [due],
    );
    expect(moved.rows).toEqual([
      { status: "archived", actor_type: "system", actor_id: null, organizer_id: f.orgB },
    ]);
    // Organizer A can write no status, B's event included: the column was never granted.
    for (const event of [f.eventA, f.eventB]) {
      expect(
        await refusal(
          asA("organizer", "UPDATE event SET status = 'archived' WHERE id = $1", [event]),
        ),
      ).toBe("42501");
    }
  });

  it("keeps photos inside the caller's tenant, event scope and player: no row, no key, no attach (T-301b)", async () => {
    const owner = async (sql: string, values: unknown[]) =>
      (await db.owner.query<{ id: string }>(sql, values)).rows[0]?.id ?? "";
    const photoQuest = (event: string) =>
      owner(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
         SELECT $1, id, 'submission', 'Show us', 10, '{"accepts": ["photo"]}' FROM category WHERE event_id = $1 LIMIT 1
         RETURNING id`,
        [event],
      );
    /** A stored, attached photo of `player` with its pending submission and an open ticket holding another one. */
    const photosOf = async (org: string, event: string, player: string) => {
      if ((await owner("SELECT id FROM category WHERE event_id = $1 LIMIT 1", [event])) === "") {
        await owner(
          "INSERT INTO category (event_id, name_en) VALUES ($1, 'General') RETURNING id",
          [event],
        );
      }
      const quest = await photoQuest(event);
      const enrollment = await owner(
        "SELECT id FROM enrollment WHERE event_id = $1 AND player_id = $2",
        [event, player],
      );
      const object = (purpose: string) =>
        owner(
          `INSERT INTO media_object (id, organizer_id, event_id, purpose, key, uploaded_by_player, request_key, state,
                                     bytes, width, height, stored_at, attached_at)
           SELECT i, $1::uuid, $2::uuid, $3::text, 'o/' || $1::text || '/e/' || $2::text || '/' || $3::text || '/' || i || '.jpg', $4, i::text,
                  'attached', 10, 10, 10, now(), now()
           FROM gen_random_uuid() i RETURNING id`,
          [org, event, purpose, player],
        );
      const photo = await object("submission");
      await owner(
        `INSERT INTO submission (organizer_id, event_id, enrollment_id, quest_id, kind, photo, points, status,
                                 idempotency_key)
         VALUES ($1, $2, $3, $4, 'photo', $5::uuid, 10, 'pending', $5::text) RETURNING id`,
        [org, event, enrollment, quest, photo],
      );
      const ticketPhoto = await object("ticket");
      const ticket = await owner(
        `INSERT INTO ticket (player_id, organizer_id, event_id, enrollment_id, kind, body, idempotency_key, photo)
         VALUES ($1, $2, $3, $4, 'problem', 'Look', $5::text, $5::uuid) RETURNING id`,
        [player, org, event, enrollment, ticketPhoto],
      );
      return { quest, photo, ticket };
    };
    const b = await photosOf(f.orgB, f.eventB, f.playerB);
    for (const seat of ["organizer", "staff", "player"] as const) {
      for (const sql of [
        "SELECT * FROM event_submissions($1, 'pending', NULL, 50)",
        "SELECT * FROM event_tickets($1, 'open', NULL, NULL, 50)",
      ]) {
        expect(await refusal(asA(seat, sql, [f.eventB])), `${seat} ${sql}`).toBe("AN404");
      }
      // The answers that hold a quest are the sender's own (0212): nobody of A sees that one waits in B's event.
      const held = await asA(seat, "SELECT * FROM own_held_answers($1)", [f.eventB]);
      expect(held.rows, `${seat} own_held_answers`).toEqual([]);
      // So are the answers themselves, with the key of their photo (0255).
      const answers = await asA(seat, "SELECT * FROM own_submissions($1)", [f.eventB]);
      expect(answers.rows, `${seat} own_submissions`).toEqual([]);
    }
    const sender = await withRequestContext(db.app, { playerId: f.playerB }, async () =>
      db.app.query("SELECT quest_id, waiting FROM own_held_answers($1)", [f.eventB]),
    );
    expect(sender.rows).toEqual([{ quest_id: b.quest, waiting: true }]);
    const theirs = await withRequestContext(db.app, { playerId: f.playerB }, async () =>
      db.app.query("SELECT photo_key FROM own_submissions($1)", [f.eventB]),
    );
    expect(theirs.rows).toEqual([
      { photo_key: `o/${f.orgB}/e/${f.eventB}/submission/${b.photo}.jpg` },
    ]);
    expect(
      await refusal(asA("player", "SELECT * FROM operator_submissions($1, NULL, 50)", [f.eventB])),
    ).toBe("OP403");
    expect(
      await refusal(asA("player", "SELECT * FROM operator_ticket($1, $2)", [f.eventB, b.ticket])),
    ).toBe("OP403");
    expect(
      await refusal(
        asA("player", "SELECT * FROM operator_inbox($1, NULL, NULL, NULL, 50)", [f.eventB]),
      ),
    ).toBe("OP403");

    // Player A, a member of A's event, can neither attach, store nor release B's photo.
    const questA = await (async () => {
      if ((await owner("SELECT id FROM category WHERE event_id = $1 LIMIT 1", [f.eventA])) === "") {
        await owner(
          "INSERT INTO category (event_id, name_en) VALUES ($1, 'General') RETURNING id",
          [f.eventA],
        );
      }
      return photoQuest(f.eventA);
    })();
    await db.owner.query(
      `INSERT INTO player_acceptance (player_id, document, version, method)
       SELECT $1, 'community_guidelines', '1.0', 'submission' WHERE NOT EXISTS (
         SELECT 1 FROM player_acceptance WHERE player_id = $1 AND document = 'community_guidelines')`,
      [f.playerA],
    );
    expect(
      await refusal(
        asA("player", "SELECT * FROM submit_quest($1, NULL, '1.0', $2, $3)", [
          questA,
          randomUUID(),
          b.photo,
        ]),
      ),
    ).toBe("SM404");
    expect(
      await refusal(
        asA("player", "SELECT * FROM open_ticket($1, 'problem', NULL, NULL, 'x', $2, $3)", [
          f.eventA,
          randomUUID(),
          b.photo,
        ]),
      ),
    ).toBe("SM404");
    const keyB = `o/${f.orgB}/e/${f.eventB}/submission/${b.photo}.jpg`;
    expect(
      await refusal(asA("player", "SELECT media_stored($1, $2, 1, 1, 1)", [b.photo, keyB])),
    ).toBe("SM404");
    expect((await asA("player", "SELECT media_release($1) AS ok", [b.photo])).rows).toEqual([
      { ok: false },
    ]);
    expect(
      await refusal(
        asA("player", "SELECT * FROM media_reserve('submission', NULL, $1, 'k')", [b.quest]),
      ),
    ).toBe("QC404");
    expect(
      await count("owner", "media_object WHERE id = $1 AND state = 'attached'", [b.photo]),
    ).toBe(1);

    // An editor scoped to one of A's events gets no key of A's other event.
    const otherA = await owner(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, 'NAJD9', 'Other', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [f.orgA],
    );
    await db.owner.query(
      "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
      [f.orgA, otherA, f.playerA],
    );
    await photosOf(f.orgA, otherA, f.playerA);
    const scoped = await addMember(db.owner, f.orgA, "editor", [f.eventA]);
    const seat = { organizerId: f.orgA, staffUserId: scoped };
    const scopedRead = (sql: string) =>
      refusal(withRequestContext(db.app, seat, async () => db.app.query(sql, [otherA])));
    expect(await scopedRead("SELECT * FROM event_submissions($1, 'pending', NULL, 50)")).toBe(
      "AN404",
    );
    expect(await scopedRead("SELECT * FROM event_tickets($1, 'open', NULL, NULL, 50)")).toBe(
      "AN404",
    );
    const own = await asA<{ photo_key: string }>(
      "organizer",
      "SELECT * FROM event_submissions($1, 'pending', NULL, 50)",
      [otherA],
    );
    expect(own.rows.map((row) => row.photo_key)).toEqual([
      expect.stringMatching(`^o/${f.orgA}/e/${otherA}/`),
    ]);
  });

  it("keeps the photo wall inside its event: no candidates, no pick, no wall of another tenant (ADR-830)", async () => {
    for (const seat of ["organizer", "staff"] as const) {
      expect(
        await refusal(asA(seat, "SELECT * FROM event_wall_candidates($1, NULL, 10)", [f.eventB])),
        seat,
      ).toBe("AN404");
      expect(await refusal(asA(seat, "SELECT * FROM event_photo_wall($1)", [f.eventB])), seat).toBe(
        "AN404",
      );
      expect(
        await refusal(asA(seat, "SELECT set_photo_wall($1, '{}', gen_random_uuid())", [f.eventB])),
        seat,
      ).toBe("AN404");
    }
    expect(await refusal(asA("player", "SELECT * FROM member_photo_wall($1)", [f.eventB]))).toBe(
      "AM403",
    );
    const on = await asA<{ on: boolean }>("player", "SELECT member_photo_wall_on($1) AS on", [
      f.eventB,
    ]);
    expect(on.rows).toEqual([{ on: false }]);
    expect(
      await refusal(asA("player", "SELECT own_photo_on_screen($1, 1, false)", [f.eventB])),
    ).toBe("PW404");
  });

  it("keeps organizer images inside the caller's tenant, event and scope: no key, no naming (ADR-829)", async () => {
    const image = async (org: string, event: string, purpose = "logo") =>
      (
        await db.owner.query<{ id: string }>(
          `INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, request_key, state, bytes, width,
                                     height, stored_at)
           SELECT i, $1::uuid, $2::uuid, $3::text, CASE WHEN $3 = 'logo' THEN 'png' ELSE 'jpeg' END,
                  'o/' || $1::text || '/e/' || $2::text || '/' || $3::text || '/' || i
                    || CASE WHEN $3 = 'logo' THEN '.png' ELSE '.jpg' END, i::text, 'stored', 10, 10, 10, now()
           FROM gen_random_uuid() i RETURNING id`,
          [org, event, purpose],
        )
      ).rows[0]?.id ?? "";
    const imageB = await image(f.orgB, f.eventB);
    const imageA = await image(f.orgA, f.eventA);
    for (const seat of ["organizer", "staff"] as const) {
      expect(
        await refusal(asA(seat, "SELECT team_image_key($1, $2)", [f.eventB, imageB])),
        seat,
      ).toBe("AN404");
      expect(
        await refusal(asA(seat, "SELECT * FROM media_image_reserve($1, 'logo', 'k')", [f.eventB])),
        seat,
      ).toBe("AN404");
    }
    // Naming B's image from A's own event: the id is no image of A's event (same answer as a made-up id).
    expect(
      await refusal(
        asA("organizer", "SELECT media_images_use($1, $2::uuid[], '{logo}', '{logo}')", [
          f.eventA,
          [imageB],
        ]),
      ),
    ).toBe("MI422");
    expect(
      await refusal(
        asA("organizer", "SELECT media_images_use($1, $2::uuid[], '{logo}', '{logo}')", [
          f.eventB,
          [imageB],
        ]),
      ),
    ).toBe("AN404");
    // A's player gets nothing of B's event, and B's image is no image of A's event.
    expect(await refusal(asA("player", "SELECT event_image_key($1, $2)", [f.eventB, imageB]))).toBe(
      "AM403",
    );
    const crossed = await asA<{ key: string | null }>(
      "player",
      "SELECT event_image_key($1, $2) AS key",
      [f.eventA, imageB],
    );
    expect(crossed.rows).toEqual([{ key: null }]);
    const mine = await asA<{ key: string | null }>(
      "player",
      "SELECT event_image_key($1, $2) AS key",
      [f.eventA, imageA],
    );
    expect(mine.rows[0]?.key).toBe(`o/${f.orgA}/e/${f.eventA}/logo/${imageA}.png`);
    // The logo on a passport stamp (0214): only of an event the player is in, whatever its branding names.
    const stamp = async (event: string, playerId = f.playerA) =>
      (
        await withRequestContext(db.app, { playerId }, async () =>
          db.app.query<{ key: string | null }>("SELECT own_stamp_logo_key($1) AS key", [event]),
        )
      ).rows[0]?.key;
    const brand = (event: string, logo: string) =>
      db.owner.query(
        "UPDATE event SET config = jsonb_build_object('branding', jsonb_build_object('logo', $2::text)) WHERE id = $1",
        [event, logo],
      );
    await brand(f.eventA, imageB);
    expect(await stamp(f.eventA)).toBeNull();
    await brand(f.eventA, imageA);
    await brand(f.eventB, imageB);
    expect(await stamp(f.eventA)).toBe(`o/${f.orgA}/e/${f.eventA}/logo/${imageA}.png`);
    expect(await stamp(f.eventB)).toBeNull();
    expect(await stamp(f.eventB, f.playerB)).toContain(imageB);
    // An editor scoped to another of A's events gets no key of eventA.
    const elsewhere = (
      await db.owner.query<{ id: string }>(
        `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'NAJD8', 'Other', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [f.orgA],
      )
    ).rows[0]?.id;
    const scoped = await addMember(db.owner, f.orgA, "editor", [elsewhere ?? ""]);
    expect(
      await refusal(
        withRequestContext(db.app, { organizerId: f.orgA, staffUserId: scoped }, async () =>
          db.app.query("SELECT team_image_key($1, $2)", [f.eventA, imageA]),
        ),
      ),
    ).toBe("AN404");
  });

  it("shows an event's public card and pictures its own things only, never by another event's ids (0211)", async () => {
    const picture = async (org: string, event: string, purpose: "logo" | "picture") => {
      const extension = purpose === "logo" ? "png" : "jpg";
      const { rows } = await db.owner.query<{ id: string; key: string }>(
        `INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, request_key, state, bytes, width,
                                   height, stored_at)
         SELECT i, $1::uuid, $2::uuid, $3::text, $4, 'o/' || $1::text || '/e/' || $2::text || '/' || $3::text || '/' || i
                  || '.' || $5::text, i::text, 'stored', 10, 10, 10, now()
         FROM gen_random_uuid() i RETURNING id, key`,
        [org, event, purpose, purpose === "logo" ? "png" : "jpeg", extension],
      );
      return rows[0] ?? { id: "", key: "" };
    };
    /** One open event of an organizer with a sponsor, a reward and its branding; `code` opens its card. */
    const openEvent = async (org: string, code: string) => {
      const one = async (sql: string, values: unknown[]) =>
        (await db.owner.query<{ id: string }>(sql, values)).rows[0]?.id ?? "";
      const event = await one(
        `INSERT INTO event (organizer_id, join_code, name_en, status, access, starts_at, ends_at, desk_location_en)
         VALUES ($1, $2, $2, 'live', 'unlisted', now() - interval '1 hour', now() + interval '1 day', 'Hall') RETURNING id`,
        [org, code],
      );
      const logo = await picture(org, event, "logo");
      const prize = await picture(org, event, "picture");
      const staff = await addMember(db.owner, org, "editor");
      const sponsor = await one(
        `INSERT INTO sponsor (organizer_id, event_id, name_en, tier, created_by, logo)
         VALUES ($1, $2, $3, 'gold', $4, $5) RETURNING id`,
        [org, event, `Sponsor of ${code}`, staff, logo.id],
      );
      const reward = await one(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total, image) VALUES ($1, 'item', $2, 5, 5, $3)
         RETURNING id`,
        [event, `Reward of ${code}`, prize.id],
      );
      return { event, code, logo, prize, sponsor, reward };
    };
    const a = await openEvent(f.orgA, "CARDA1");
    const b = await openEvent(f.orgB, "CARDB1");
    /** Nobody signed in: the seat of the public page. */
    const anyone = <T extends Record<string, unknown>>(sql: string, values: unknown[]) =>
      withRequestContext(db.app, {}, async () => db.app.query<T>(sql, values));
    const card = async (code: string) =>
      JSON.stringify((await anyone("SELECT public_event_card($1) AS card", [code])).rows);
    expect(await card(a.code)).toContain(a.reward);
    for (const theirs of [b.reward, b.sponsor, "CARDB1", b.event]) {
      expect(await card(a.code)).not.toContain(theirs);
    }
    const key = async (code: string, what: string, target: string | null) =>
      (
        await anyone<{ key: string | null }>(
          "SELECT key FROM public_event_picture($1, $2, $3, false)",
          [code, what, target],
        )
      ).rows[0]?.key;
    expect(await key(a.code, "sponsor", a.sponsor)).toBe(a.logo.key);
    expect(await key(a.code, "prize", a.reward)).toBe(a.prize.key);
    expect(await key(a.code, "sponsor", b.sponsor)).toBeNull();
    expect(await key(a.code, "prize", b.reward)).toBeNull();
    // branding that names B's logo is no logo of A's event
    await db.owner.query(
      "UPDATE event SET config = jsonb_build_object('branding', jsonb_build_object('logo', $2::text)) WHERE id = $1",
      [a.event, b.logo.id],
    );
    expect(await key(a.code, "logo", null)).toBeNull();
    // neither on the stamp a stranger sees of it once it is over (0253): only the event whose logo it is shows it
    await db.owner.query(
      "UPDATE event SET access = 'public', ends_at = now() - interval '1 minute' WHERE id = ANY($1)",
      [[a.event, b.event]],
    );
    const stampLogo = async (image: string) =>
      (await anyone<{ key: string | null }>("SELECT public_stamp_logo_key($1) AS key", [image]))
        .rows[0]?.key;
    expect([await stampLogo(a.logo.id), await stampLogo(b.logo.id)]).toEqual([null, null]);
    await db.owner.query(
      "UPDATE event SET config = jsonb_build_object('branding', jsonb_build_object('logo', $2::text)) WHERE id = $1",
      [b.event, b.logo.id],
    );
    expect(await stampLogo(b.logo.id)).toBe(b.logo.key);
    await db.owner.query("UPDATE event SET access = 'unlisted' WHERE id = ANY($1)", [
      [a.event, b.event],
    ]);
    // the private event of the fixture keeps its rewards, whatever id is asked for
    expect(await key("TABUK1", "prize", b.reward)).toBeNull();
  });

  it("classifies every table as owned (tested here) or shared (with a reason)", async () => {
    const { rows } = await db.owner.query<{ name: string }>(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1`,
    );
    expect(rows.map((row) => row.name)).toEqual(
      [...Object.keys(OWNED), ...Object.keys(SHARED)].toSorted(),
    );
  });

  /** The three rules every probe holds A's seat to; `flagged` adds a forged admin flag to the seat (0191). */
  const probeRules = (table: string, spec: (typeof probes)[number][2], flagged: boolean) => {
    const theirs = () => spec.theirs(f);
    const where = `${table} WHERE ${spec.column} = $1`;

    it("shows A none of B's rows, apart from what is public by design", async () => {
      const open = spec.publicRows?.(f);
      const expected =
        open === undefined
          ? 0
          : await count("owner", `${where} AND (${open.sql})`, [theirs(), ...open.values]);
      expect(await count(spec.seat, where, [theirs()], flagged)).toBe(expected);
    });

    it("lets A change none of B's rows it can see, through any column it may update", async () => {
      // A sample value, not the column itself: the API role may write a column it cannot read (`set_by`, 0167).
      for (const column of await updatableColumns(db, table)) {
        const result = await asA(
          spec.seat,
          `UPDATE ${table} SET "${column}" = $2 WHERE ${spec.column} = $1`,
          [theirs(), await sampleValue(db, table, column)],
          flagged,
        );
        expect(result.rowCount, `${table}.${column}`).toBe(0);
      }
    });

    it("refuses A writing a row in B's name", async () => {
      const forged = spec.forge(f);
      await expect(asA(spec.seat, forged.sql, forged.values, flagged)).rejects.toThrow(
        spec.forgeRefusedBy ?? POLICY,
      );
    });
  };

  describe.each(probes)("%s, from the %s seat", (table, _seat, spec) => {
    it("has rows of both sides to test against", async () => {
      const where = `${table} WHERE ${spec.column} = $1`;
      expect(await count("owner", where, [spec.mine(f)])).toBeGreaterThan(0);
      expect(await count("owner", where, [spec.theirs(f)])).toBeGreaterThan(0);
      if (spec.ownRowsHidden === undefined) {
        expect(await count(spec.seat, where, [spec.mine(f)])).toBeGreaterThan(0);
      }
    });

    probeRules(table, spec, false);
  });

  // Migration 0191: the admin flag alone, forged on A's seat with no active admin account behind it, opens no rule.
  describe.each(probes)("%s, from the %s seat with a forged admin flag", (table, _seat, spec) => {
    probeRules(table, spec, true);
  });

  describe.each(probes)("%s, bare writes from an empty-handed %s seat", (table, seat) => {
    // No WHERE and no column read, so the read rule does not narrow the rows: only the update and delete rules do.
    it("reaches no row through any column it may update", async () => {
      for (const column of await updatableColumns(db, table)) {
        const value = await sampleValue(db, table, column);
        const sql = `UPDATE ${table} SET "${column}" = $1`;
        expect(await reached(db, emptyHanded(seat), sql, [value]), column).toBe(0);
      }
    });

    it("deletes nothing, or only rows past their retention", async () => {
      const sweep = OWNED[table]?.sweep;
      const expected =
        sweep === undefined ? 0 : await count("owner", `${table} WHERE ${sweep("")}`, []);
      if (sweep !== undefined) {
        expect(expected, "an aged row is seeded to test the sweep boundary").toBeGreaterThan(0);
      }
      if (await mayDelete(db, table)) {
        expect(await reached(db, emptyHanded(seat), `DELETE FROM ${table}`)).toBe(expected);
      } else {
        await expect(touched(db, emptyHanded(seat), `DELETE FROM ${table}`)).rejects.toThrow(
          /permission denied/,
        );
      }
    });
  });
});

/**
 * Bare writes from A's real seats. A real member can be widened by a rule that the empty-handed seat never meets
 * (for example an owner check on the caller's organizer instead of the row's), and A's own rows make the row count
 * useless. So this database gets test-only detector triggers: for the API's role, touching one of B's rows (outside a
 * retention sweep) raises, and every other row is skipped so no guard of A's own rows can hide it.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("cross-tenant isolation (real seats)", () => {
  const DETECTED = "cross-tenant detector";
  let db: TestDatabase;
  let f: Fixtures;

  beforeAll(async () => {
    db = await createTestDatabase();
    f = await seedFixtures(db);
    await db.owner.query(`
      CREATE FUNCTION test_detect_reach() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION '${DETECTED}: % reached a row of B', TG_TABLE_NAME;
      END $$;
      CREATE FUNCTION test_skip_row() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RETURN NULL;
      END $$;`);
    for (const [table, owned] of Object.entries(OWNED)) {
      for (const [index, probe] of owned.probes.entries()) {
        const sweep = owned.sweep === undefined ? "" : ` AND NOT (${owned.sweep("OLD.")})`;
        // Trigger names sort first ("a0", "a1"), so they run before the table's own guards.
        await db.owner.query(
          `CREATE TRIGGER a0_detect_${index} BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW
           WHEN (current_user = 'questify_app' AND OLD.${probe.column}::text = '${probe.theirs(f)}'${sweep})
           EXECUTE FUNCTION test_detect_reach()`,
        );
      }
      await db.owner.query(
        `CREATE TRIGGER a1_skip BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW
         WHEN (current_user = 'questify_app') EXECUTE FUNCTION test_skip_row()`,
      );
    }
  });
  afterAll(async () => {
    await db.close();
  });

  it("has a detector on every owned table, and it fires when a B row is reached", async () => {
    const { rows } = await db.owner.query<{ table: string; n: number }>(
      `SELECT c.relname AS table, count(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       WHERE t.tgname LIKE 'a0_detect_%' GROUP BY 1 ORDER BY 1`,
    );
    expect(rows).toEqual(
      Object.entries(OWNED)
        .map(([table, owned]) => ({ table, n: owned.probes.length }))
        .toSorted((a, b) => a.table.localeCompare(b.table)),
    );
    // A Questify admin may remove any team member, so this reaches B's row on purpose.
    const admin =
      (
        await db.owner.query<{ id: string }>(
          `INSERT INTO staff_user (email, password_hash, platform_role)
           VALUES ('detector-admin@questify.test', 'h', 'admin') RETURNING id`,
        )
      ).rows[0]?.id ?? "";
    const remove = "DELETE FROM organizer_member WHERE organizer_id = $1";
    await expect(
      touched(db, { isAdmin: true, staffUserId: admin }, remove, [f.orgB]),
    ).rejects.toThrow(new RegExp(DETECTED));
    // The admin flag alone, with no admin account, is now refused (migration 0191): it reaches no row.
    expect(await touched(db, { isAdmin: true }, remove, [f.orgB])).toBe(0);
  });

  describe.each(probes)("%s, bare writes from A's %s seat", (table, seat) => {
    it("touches none of B's rows through any column it may update", async () => {
      for (const column of await updatableColumns(db, table)) {
        const value = await sampleValue(db, table, column);
        const sql = `UPDATE ${table} SET "${column}" = $1`;
        expect(await reached(db, contextFor(f, seat), sql, [value]), column).toBe(0);
      }
    });

    it("deletes none of B's rows", async () => {
      expect(await reached(db, contextFor(f, seat), `DELETE FROM ${table}`)).toBe(0);
    });
  });
});
