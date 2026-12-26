import { PENDING_KIND, type EventStreak, type QuestFacts, type ShopWindow } from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { lockNoteOf, type CommunityLock } from "#src/community/lock-note";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { pickGoal, type Goal, type GoalReward } from "#src/home/goal";
import { factsOf, wordsOf, type FactsRow } from "#src/quests/facts";
import {
  readFirstBonuses,
  type FirstBonusCache,
  type FirstBonusCount,
} from "#src/quests/first-bonus";
import {
  categoriesWithoutSwitchedOff,
  switchedOffTypes,
  withoutSwitchedOff,
} from "#src/quests/switched-off";
import { nextQuest, readHeldAnswers, type HeldAnswer } from "#src/quests/up-next";
import { resultsFor, type MyPrize } from "#src/results/results";
import type { SettingsService } from "#src/settings/service";
import { homeWindowOf, type EventShopRow } from "#src/rewards/shop-window";
import { readOwnEventStreak } from "#src/streaks/streaks";
import { readPendingPoints } from "#src/submissions/submissions";
import { readUnreadTickets } from "#src/tickets/tickets";
import { reviewDemoFlag } from "#src/review-demo/codes";

export type HomeDeps = Readonly<{
  pool: Pool;
  settings: SettingsService;
  /** The per-event 2-second cache of the first-N bonus counts (T-313, ADR-263), shared with the live read. */
  firstBonus: FirstBonusCache;
  /** Whether this server stores photos (T-301b): Home says so, and the app's help form offers a photo only then. */
  photos?: boolean;
}>;

type Text = Readonly<{ ar: string | null; en: string | null }>;

/**
 * A quest as the event's members see it (`member_event_quests`, migration 0021), with the facts its organizer gave (0216): all of
 * them null while the quest is locked for this player.
 */
export type MemberQuest = Readonly<{
  id: string;
  title: Text;
  description: Text;
  type: string;
  points: number;
  /** Total base points for all questions at this member's frozen rate, before bonuses. */
  quizMaxPoints?: number | undefined;
  repeatCap: number;
  opensAt: Date | null;
  closesAt: Date | null;
  /** How many times the calling player completed it, in its category's current period (T-304c). */
  done: number;
  /** The points it brought the calling player in that same period, from the ledger (migrations 0022 and 0260). */
  earned: number;
  /** How it is verified (FR-301): `my_qr` alone means the player shows their My QR to staff (migration 0026). */
  verification: readonly string[];
  /** Why its category keeps it shut for this player now, or null (T-304, migration 0044). */
  lock: QuestLock | null;
  /** A passport's progress (T-304b): the steps this player stamped of those it needs; null for other types. */
  steps: Readonly<{ done: number; needed: number }> | null;
  /** The quest item its first completion still gives this player while stock is left (T-304d), or null. */
  item: Text | null;
  /** A location quest's spot (T-303b), so the app can say how far it is; null for every other type. */
  place: Readonly<{ lat: number; lng: number; radiusM: number }> | null;
  /** A meet quest's daily cap and this player's meetings today, either side (T-303c); null for every other type. */
  meet: Readonly<{ dailyCap: number; today: number }> | null;
  /** A game quest's attempts left (null when unlimited) and whether a round passed (T-305); null for other types. */
  game: Readonly<{ attemptsLeft: number | null; passed: boolean }> | null;
  /** The community goal holding it shut, its category's included (T-306c, ADR-228); null when free. */
  communityLock: CommunityLock | null;
  /** A flash quest's end (T-307, FR-251): listed only inside its window; null for every other quest. */
  flash: Readonly<{ closesAt: Date }> | null;
  /** The boost doubling its category for this player now (T-307, FR-252), or null. */
  boost: RunningBoost | null;
  /** Its first-N bonus (T-313, FR-1840), or null: `left` from the 2-second cache, `mine` this player's own place. */
  firstBonus: QuestFirstBonus | null;
  /** A vote the organizer opens live on the big screen (ADR-220); the same for every player. */
  livePoll: boolean;
  /** Paused by the organizer (T-603b): it accepts no new start until resumed. */
  paused: boolean;
  /** Skipped by the organizer (T-603b): its category counts as done without it. */
  skipped: boolean;
  /** A submission quest's kinds (T-301b): `text`, `photo` or both, so the app offers the camera; null otherwise. */
  submission: Readonly<{ accepts: readonly string[] }> | null;
}> &
  Readonly<QuestFacts>;

/** A quest's first-N bonus as a player sees it: `mine` once they got it, else null. */
export type QuestFirstBonus = Readonly<{
  points: number;
  slots: number;
  left: number;
  mine: Readonly<{ place: number }> | null;
}>;

/** A boost in force for this player (T-307): what the quest pays is its points times `multiplier` until `endsAt`. */
export type RunningBoost = Readonly<{ multiplier: number; endsAt: Date }>;

/**
 * Why a quest is shut (ADR-201): a community goal not yet reached (T-306c, checked first), or its category's gates:
 * not opened yet, waiting on another category, or an earlier quest in order.
 */
export type QuestLock =
  | "community_locked"
  | "category_not_started"
  | "category_locked"
  | "order_locked";

/** A category's rules as the player sees them (FR-230 to FR-235). */
export type CategoryRules = Readonly<{
  orderMode: "any" | "in_order";
  opensAt: Date | null;
  /** The category that unlocks this one, or null. */
  unlockAfter: Readonly<{ id: string; name: Text }> | null;
  /**
   * The completion bonus, what it brought this player (0 before, the bonus after, less a removal), and whether it is
   * settled: paid, or since removed or withheld, so it is never paid again.
   */
  bonus: Readonly<{ points: number; earned: number; settled: boolean; item: Text | null }>;
  /**
   * How often its quests start again (T-304c, FR-236): `done`, `earned`, the gates and the bonus count this period
   * only; the points themselves stay. `resetsAt` is the next period's start, null for none.
   */
  refresh: "none" | "daily" | "weekly";
  resetsAt: Date | null;
  /** The community goal locking the category as a whole (T-306c), shown once as a category note; null when free. */
  communityLock: CommunityLock | null;
  /** The boost doubling the category for this player now (T-307), or null. */
  boost: RunningBoost | null;
}>;

export type MemberCategory = Readonly<{ id: string; name: Text; quests: MemberQuest[] }> &
  CategoryRules;

export type UpNext = Pick<
  MemberQuest,
  "title" | "points" | "type" | "quizMaxPoints" | "placeName" | "minutes" | "submission"
> &
  Readonly<{ questId: string }>;

export type EventStatusNow = "draft" | "scheduled" | "live" | "ended" | "archived";

export type Home = Readonly<{
  event: Readonly<{
    id: string;
    name: Text;
    venue: Text;
    startsAt: Date | null;
    endsAt: Date | null;
    timezone: string;
    statusNow: EventStatusNow;
    /** The caller is a rehearsal account (T-211): everything they do is erased at go-live. */
    rehearsal: boolean;
    /**
     * An in-person event with a venue pin (T-303b, ADR-208): the app may explain location once after joining, while
     * the platform's location switch is on. Never the pin itself.
     */
    locationPrompt: boolean;
  }>;
  standing:
    | Readonly<{
        status: "active";
        score: number;
        balance: number;
        /** Points waiting on the team's review, shown apart from the balance (FR-409, T-301). */
        pendingPoints: number;
        questsDone: number;
        questsTotal: number;
      }>
    /** Waiting for the team's decision (FR-1819), or on a full event's waiting list (FR-1821). */
    | Readonly<{ status: "pending"; waitlisted: boolean }>
    /** The team declined the request (ADR-167): Home says so, nothing else. */
    | Readonly<{ status: "declined" }>;
  upNext: UpNext | null;
  /**
   * The pinned reward or the next reachable one (FR-803, T-213); null with no shop, once it has closed (T-410), or with
   * nothing to reach.
   */
  goal: Goal | null;
  /**
   * The shop's window as the shop shows it to this player (T-410, ADR-338): its state, when it closes and when the
   * desk's hours end before that; null while the shop switch is off and for a member who is not active.
   */
  shopWindow: ShopWindow | null;
  /** The caller's rank prize while it waits at the desk, once the winners are revealed (FR-1718, T-214). */
  win: MyPrize | null;
  /**
   * Set once the owner revealed the winners (T-307b, FR-407): the app plays the full-screen finale celebration once. `place`
   * is the caller's own place when it is among the frozen ones, else null; nobody else's place or score is carried.
   */
  finale: Readonly<{ place: number | null }> | null;
  rankingOn: boolean;
  /** The team answered the player's requests (T-310): Home's strip while any answer is unseen, whatever the switch. */
  help: Readonly<{ unread: number }>;
  /** The player's own event day streak (T-405, FR-417); null while it is off or for a member who is not active. */
  streak: EventStreak | null;
  /** The App Review reviewer in the demo event while the window is open (T-710b): the scanner offers its picker. */
  reviewDemo?: true;
}>;

/**
 * The status a player's play is judged by: a rehearsal account plays a Draft or Scheduled event as if it were live
 * (ADR-159); everyone else by the event's own status.
 */
export function playStatus(statusNow: EventStatusNow, rehearsal: boolean): EventStatusNow {
  return rehearsal && (statusNow === "draft" || statusNow === "scheduled") ? "live" : statusNow;
}

/** Finished means done to its repeat cap: nothing is left to do in it, so it is never up next. */
export const finished = (quest: MemberQuest): boolean => quest.done >= quest.repeatCap;

/**
 * A quest's lantern burns from its first payment on (ADR-881), also while it can be done again: the count of Home, the
 * trail and the story (`lit_quests`, migration 0263).
 */
export const lit = (quest: Pick<MemberQuest, "done">): boolean => quest.done > 0;

export type QuestState = "done" | "not_live" | "paused" | "locked" | "not_yet" | "closed" | "open";

/**
 * Where a quest stands for this player now, the one rule for Home's Up next and the Quests tab: finished first, then
 * the event not live, then a pause by the organizer (T-603b), then its category's lock (T-304), then the quest's
 * window (open from `opensAt`, closed at `closesAt`). `now` is the database's.
 */
/** Paused by the organizer (T-603b) first, then shut by its category (T-304); null when neither holds it. */
const heldState = (quest: MemberQuest): "paused" | "locked" | null => {
  if (quest.paused) {
    return "paused";
  }
  return quest.lock === null ? null : "locked";
};

export function questState(quest: MemberQuest, statusNow: EventStatusNow, now: Date): QuestState {
  if (finished(quest)) {
    return "done";
  }
  if (statusNow !== "live") {
    return "not_live";
  }
  const held = heldState(quest);
  if (held !== null) {
    return held;
  }
  if (quest.opensAt !== null && quest.opensAt > now) {
    return "not_yet";
  }
  return quest.closesAt !== null && quest.closesAt <= now ? "closed" : "open";
}

/** Open for this player now: the event is live, the quest's window holds `now`, and they have not finished it. */
export const isOpen = (quest: MemberQuest, statusNow: EventStatusNow, now: Date): boolean =>
  questState(quest, statusNow, now) === "open";

/** Every one of the player's answers that holds a quest; an event with no quest that takes answers has none. */
const heldAnswers = async (
  client: PoolClient,
  eventId: string,
  quests: readonly MemberQuest[],
): Promise<HeldAnswer[]> =>
  quests.some((quest) => quest.type === "submission") ? readHeldAnswers(client, eventId) : [];

/** The next quest (ADR-845) of the quests this player is shown, by the event's pin and the database's clock. */
function nextOf(
  quests: readonly MemberQuest[],
  row: Pick<StandingRow, "status_now" | "rehearsal" | "now" | "focus_quest_id">,
  held: readonly HeldAnswer[],
): MemberQuest | undefined {
  const status = playStatus(row.status_now, row.rehearsal);
  const open = quests.filter((quest) => isOpen(quest, status, row.now));
  return nextQuest(open, row.focus_quest_id, held);
}

/** The next quest as Home shows it. */
const upNextOf = (quest: MemberQuest | undefined): UpNext | null =>
  quest === undefined
    ? null
    : {
        questId: quest.id,
        title: quest.title,
        points: quest.points,
        type: quest.type,
        quizMaxPoints: quest.quizMaxPoints,
        placeName: quest.placeName,
        minutes: quest.minutes,
        submission: quest.submission,
      };

type QuestRow = Readonly<{
  category_id: string;
  category_name_ar: string | null;
  category_name_en: string | null;
  quest_id: string;
  title_ar: string | null;
  title_en: string | null;
  description_ar: string | null;
  description_en: string | null;
  type: string;
  points: number;
  quiz_max_points: number | null;
  repeat_cap: number;
  opens_at: Date | null;
  closes_at: Date | null;
  done: number;
  /** bigint: pg returns it as text. */
  earned: string;
  verification: string[];
  order_mode: "any" | "in_order";
  category_opens_at: Date | null;
  unlock_after: string | null;
  unlock_after_name_ar: string | null;
  unlock_after_name_en: string | null;
  completion_bonus: number;
  /** bigint: pg returns it as text. */
  bonus_earned: string;
  bonus_settled: boolean;
  lock: QuestLock | null;
  steps_done: number | null;
  steps_needed: number | null;
  refresh: "none" | "daily" | "weekly";
  resets_at: Date | null;
  item_ar: string | null;
  item_en: string | null;
  bonus_item_ar: string | null;
  bonus_item_en: string | null;
  /** numeric: pg returns them as text. */
  place_lat: string | null;
  place_lng: string | null;
  place_radius_m: number | null;
  daily_cap: number | null;
  met_today: number | null;
  game_left: number | null;
  game_passed: boolean | null;
  community_lock: unknown;
  category_community_lock: unknown;
  flash_closes_at: Date | null;
  /** jsonb: `{boostId, multiplier, endsAt}` or null. */
  boost: Readonly<{ multiplier: number; endsAt: string }> | null;
  first_bonus_points: number | null;
  first_bonus_slots: number | null;
  first_bonus_place: number | null;
  paused: boolean;
  /** jsonb: a submission quest's `accepts`, or null for any other type. */
  submission_accepts: string[] | null;
  live_poll: boolean;
  skipped: boolean;
}> &
  FactsRow;

/** The running boost a row names, with its end as a time. */
const boostOf = (row: QuestRow): RunningBoost | null =>
  row.boost === null
    ? null
    : { multiplier: row.boost.multiplier, endsAt: new Date(row.boost.endsAt) };

const rulesOf = (row: QuestRow): CategoryRules => ({
  orderMode: row.order_mode,
  opensAt: row.category_opens_at,
  unlockAfter:
    row.unlock_after === null
      ? null
      : {
          id: row.unlock_after,
          name: { ar: row.unlock_after_name_ar, en: row.unlock_after_name_en },
        },
  bonus: {
    points: row.completion_bonus,
    earned: Number(row.bonus_earned),
    settled: row.bonus_settled,
    item: wordsOf(row.bonus_item_ar, row.bonus_item_en),
  },
  refresh: row.refresh,
  resetsAt: row.resets_at,
  communityLock: lockNoteOf(row.category_community_lock),
  boost: boostOf(row),
});

const asPlayer = <T>(deps: HomeDeps, playerId: string, work: (client: PoolClient) => Promise<T>) =>
  withConnection(deps.pool, (client) =>
    withRequestContext(client, { playerId }, () => work(client)),
  );

/** A row's first-N bonus with the cached count of what is left (the full N when the cache has not seen it yet). */
const firstBonusOf = (
  row: QuestRow,
  counts: ReadonlyMap<string, FirstBonusCount>,
): QuestFirstBonus | null =>
  row.first_bonus_points === null || row.first_bonus_slots === null
    ? null
    : {
        points: row.first_bonus_points,
        slots: row.first_bonus_slots,
        left: counts.get(row.quest_id)?.left ?? row.first_bonus_slots,
        mine: row.first_bonus_place === null ? null : { place: row.first_bonus_place },
      };

const stepsOf = (row: QuestRow): MemberQuest["steps"] =>
  row.steps_done === null || row.steps_needed === null
    ? null
    : { done: row.steps_done, needed: row.steps_needed };

const placeOf = (row: QuestRow): MemberQuest["place"] =>
  row.place_lat === null || row.place_lng === null || row.place_radius_m === null
    ? null
    : { lat: Number(row.place_lat), lng: Number(row.place_lng), radiusM: row.place_radius_m };

const meetOf = (row: QuestRow): MemberQuest["meet"] =>
  row.daily_cap === null || row.met_today === null
    ? null
    : { dailyCap: row.daily_cap, today: row.met_today };

const gameOf = (row: QuestRow): MemberQuest["game"] =>
  row.game_passed === null ? null : { attemptsLeft: row.game_left, passed: row.game_passed };

/** The type-specific extras of a quest row: a passport's steps, an item, a spot, a meet's caps, a game's attempts. */
const extrasOf = (row: QuestRow) => ({
  steps: stepsOf(row),
  item: wordsOf(row.item_ar, row.item_en),
  place: placeOf(row),
  meet: meetOf(row),
  game: gameOf(row),
  submission: row.submission_accepts === null ? null : { accepts: row.submission_accepts },
});

const questOf = (row: QuestRow, counts: ReadonlyMap<string, FirstBonusCount>): MemberQuest => ({
  id: row.quest_id,
  title: { ar: row.title_ar, en: row.title_en },
  description: { ar: row.description_ar, en: row.description_en },
  type: row.type,
  points: row.points,
  quizMaxPoints: row.quiz_max_points ?? undefined,
  repeatCap: row.repeat_cap,
  opensAt: row.opens_at,
  closesAt: row.closes_at,
  done: row.done,
  earned: Number(row.earned),
  verification: row.verification,
  lock: row.lock,
  ...factsOf(row),
  ...extrasOf(row),
  communityLock: lockNoteOf(row.community_lock),
  flash: row.flash_closes_at === null ? null : { closesAt: row.flash_closes_at },
  boost: boostOf(row),
  firstBonus: firstBonusOf(row, counts),
  livePoll: row.live_poll,
  paused: row.paused,
  skipped: row.skipped,
});

async function questRows(
  client: PoolClient,
  eventId: string,
  counts: ReadonlyMap<string, FirstBonusCount> = new Map(),
): Promise<MemberCategory[]> {
  // Keep the summary independent of the question reader, which is deliberately closed while
  // a community goal holds the quiz. The same event and player scope apply to both reads.
  const { rows } = await client.query<QuestRow>(
    `SELECT q.*, v.maximum AS quiz_max_points
     FROM member_event_quests($1) q
     LEFT JOIN member_quiz_values($1) v ON v.quest_id = q.quest_id
     ORDER BY q.category_position, q.category_id, q.quest_position, q.quest_id`,
    [eventId],
  );
  const categories = new Map<string, MemberCategory>();
  for (const row of rows) {
    const category = categories.get(row.category_id) ?? {
      id: row.category_id,
      name: { ar: row.category_name_ar, en: row.category_name_en },
      ...rulesOf(row),
      quests: [],
    };
    category.quests.push(questOf(row, counts));
    categories.set(row.category_id, category);
  }
  return [...categories.values()];
}

/** A player's answers to one quest that wait for review, and what they pay when they are approved; null while none waits. */
type Waiting = Readonly<{ waiting: number; waitingPoints: number | null }>;

/** A quest in the list: where it stands for this player, and which of their answers to it wait for review. */
export type ListedQuest = MemberQuest & Waiting & Readonly<{ state: QuestState }>;

function waitingFor(questId: string, held: readonly HeldAnswer[]): Waiting {
  const answers = held.filter((answer) => answer.waiting && answer.questId === questId);
  return {
    waiting: answers.length,
    waitingPoints:
      answers.length === 0 ? null : answers.reduce((sum, answer) => sum + answer.points, 0),
  };
}

export type QuestsView =
  | Readonly<{
      kind: "quests";
      /** `startsAt` and `endsAt` are the event's own, so the app reads the list again when one of them passes. */
      event: Readonly<{
        statusNow: EventStatusNow;
        timezone: string;
        rehearsal: boolean;
        startsAt: Date | null;
        endsAt: Date | null;
      }>;
      /** The next quest (ADR-845), the one Home names; null with nothing to do now. */
      upNextId: string | null;
      categories: readonly (CategoryRules &
        Readonly<{ id: string; name: Text; quests: readonly ListedQuest[] }>)[];
    }>
  /** An enrollment waiting for the owner's approval (FR-1819): told so, and shown nothing else. */
  | Readonly<{ kind: "pending" }>
  /** A stranger, or a left, removed or banned member: the same whether or not the event exists. */
  | Readonly<{ kind: "not_member" }>;

/** The event's quests for an active member (T-114's tab), each with its state on the database's clock. */
export async function memberQuests(
  deps: HomeDeps,
  playerId: string,
  eventId: string,
): Promise<QuestsView> {
  const off = await switchedOffTypes(deps.settings, eventId, playerId);
  return asPlayer(deps, playerId, async (client) => {
    const row = await standingOf(client, playerId, eventId);
    if (row?.status === "pending") {
      return { kind: "pending" } as const;
    }
    if (row?.status !== "active") {
      return { kind: "not_member" } as const;
    }
    // Read only after the membership gate above: the cache is per event, whoever filled it.
    const counts = await deps.firstBonus.get(eventId, () => readFirstBonuses(client, eventId));
    const shown = categoriesWithoutSwitchedOff(
      await questRows(client, eventId, new Map(counts.map((count) => [count.questId, count]))),
      off,
    );
    const quests = shown.flatMap((category) => category.quests);
    const held = await heldAnswers(client, eventId, quests);
    const categories = shown.map((category) => ({
      ...category,
      quests: category.quests.map((quest) => ({
        ...quest,
        state: questState(quest, playStatus(row.status_now, row.rehearsal), row.now),
        ...waitingFor(quest.id, held),
      })),
    }));
    return {
      kind: "quests",
      event: {
        statusNow: row.status_now,
        timezone: row.timezone,
        rehearsal: row.rehearsal,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      },
      upNextId: nextOf(quests, row, held)?.id ?? null,
      categories,
    } as const;
  });
}

type StandingRow = Readonly<{
  status: string;
  waitlisted: boolean;
  score: string;
  balance: string;
  name_ar: string | null;
  name_en: string | null;
  venue_ar: string | null;
  venue_en: string | null;
  starts_at: Date | null;
  ends_at: Date | null;
  timezone: string;
  status_now: EventStatusNow;
  focus_quest_id: string | null;
  goal_reward_id: string | null;
  rehearsal: boolean;
  location_prompt: boolean;
  /** The database's clock: the same one that decided `status_now`, so "open" has one source. */
  now: Date;
}>;

/** The player's own enrollment and its event, read under their own rules (a player reads only their events). */
async function standingOf(
  client: PoolClient,
  playerId: string,
  eventId: string,
): Promise<StandingRow | undefined> {
  const { rows } = await client.query<StandingRow>(
    `SELECT n.status, n.waitlisted, n.score, n.balance, e.name_ar, e.name_en, e.venue_ar, e.venue_en, e.starts_at, e.ends_at,
            e.timezone, event_status_now(e.status, e.starts_at, e.ends_at) AS status_now, e.focus_quest_id,
            n.goal_reward_id,
            n.joined_via IS NOT DISTINCT FROM 'rehearsal' AS rehearsal,
            e.kind <> 'virtual' AND e.venue_lat IS NOT NULL AS location_prompt, now() AS now
     FROM enrollment n JOIN event e ON e.id = n.event_id JOIN player p ON p.id = n.player_id
     WHERE n.event_id = $1 AND n.player_id = $2 AND p.status = 'active'`,
    [eventId, playerId],
  );
  return rows[0];
}

type ShopRewardRow = Readonly<{
  id: string;
  kind: string;
  name_ar: string | null;
  name_en: string | null;
  price: number;
  stock_left: number;
  per_player_limit: number | null;
  held_by_me: number;
  opens_at: Date | null;
  closes_at: Date | null;
  community_lock: unknown;
  image: string | null;
}>;

/** The shop's rewards for the goal, in shop order (`shop_rewards`: the caller's own view, empty for a non-member). */
async function goalRewards(client: PoolClient, eventId: string): Promise<GoalReward[]> {
  const { rows } = await client.query<ShopRewardRow>("SELECT * FROM shop_rewards($1)", [eventId]);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: { ar: row.name_ar, en: row.name_en },
    price: row.price,
    stockLeft: row.stock_left,
    perPlayerLimit: row.per_player_limit,
    heldByMe: row.held_by_me,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    communityLock: lockNoteOf(row.community_lock),
    image: row.image ?? null,
  }));
}

/** Home with the shop switch off, or with no shop row for the caller: no window and no goal. */
const NO_SHOP = { shopWindow: null, goal: null } as const;

/**
 * The event Home (FR-801, FR-804): the event, the player's standing and progress, Up next, the goal (FR-803), and
 * whether the ranking is on. A pending member gets the event and "pending" only; anyone not active or pending gets null (403).
 */
export async function readHome(
  deps: HomeDeps,
  playerId: string,
  eventId: string,
): Promise<Home | null> {
  // Read first, so an event whose shop is off skips the shop's read. Safe before the membership check: it answers only
  // what the caller may see (as GET /config does), and nothing from it is returned to a non-member.
  const config = await deps.settings.forEvent(eventId, playerId);
  const rankingOn = config.kind === "ok" && config.config.features["ranking"]?.enabled !== false;
  const shopOn = config.kind === "ok" && config.config.features["shop"]?.enabled !== false;
  const off = await switchedOffTypes(deps.settings, eventId, playerId);
  const home = await asPlayer(deps, playerId, async (client) => {
    const row = await standingOf(client, playerId, eventId);
    if (row === undefined || !["active", "pending", "declined"].includes(row.status)) {
      return null;
    }
    const event = {
      id: eventId,
      name: { ar: row.name_ar, en: row.name_en },
      venue: { ar: row.venue_ar, en: row.venue_en },
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      timezone: row.timezone,
      statusNow: row.status_now,
      rehearsal: row.rehearsal,
      locationPrompt: row.location_prompt,
    };
    const help = { unread: await readUnreadTickets(client, eventId) };
    if (row.status === "pending" || row.status === "declined") {
      return {
        help,
        event,
        standing:
          row.status === "pending"
            ? { status: "pending" as const, waitlisted: row.waitlisted }
            : { status: "declined" as const },
        upNext: null,
        goal: null,
        shopWindow: null,
        win: null,
        finale: null,
        streak: null,
      };
    }
    const quests = withoutSwitchedOff(
      (await questRows(client, eventId)).flatMap((category) => category.quests),
      off,
    );
    const balance = Number(row.balance);
    return {
      help,
      event,
      standing: {
        status: "active" as const,
        score: Number(row.score),
        balance,
        pendingPoints: await readPendingPoints(client, eventId),
        questsDone: quests.filter(lit).length,
        questsTotal: quests.length,
      },
      upNext: upNextOf(nextOf(quests, row, await heldAnswers(client, eventId, quests))),
      ...(shopOn ? await shopAndGoal(client, eventId, row) : NO_SHOP),
      ...(row.status_now === "ended" ? await afterReveal(client, eventId) : NOT_REVEALED),
      streak: await readOwnEventStreak(client, eventId),
      // The App Review demo's QR picker (T-710b, ADR-565): only for the reviewer while the window is open.
      ...(await reviewDemoFlag(client, eventId)),
    };
  });
  return home === null ? null : { ...home, rankingOn };
}

/**
 * The shop's window as `event_shop` shows it to the caller and the goal it allows (none once the shop has closed);
 * neither without a shop row.
 */
async function shopAndGoal(
  client: PoolClient,
  eventId: string,
  row: StandingRow,
): Promise<Readonly<{ shopWindow: ShopWindow | null; goal: Goal | null }>> {
  // What a rehearsal account sees is open, the desk too.
  const { rows } = await client.query<
    EventShopRow & Readonly<{ desk_state: string; reservation_on: boolean }>
  >("SELECT state, closes_at, desk_closes, desk_state, reservation_on FROM event_shop($1)", [
    eventId,
  ]);
  const shop = rows[0];
  if (shop === undefined) {
    return NO_SHOP;
  }
  const rewards = await goalRewards(client, eventId);
  const goal = pickGoal(rewards, row.goal_reward_id, Number(row.balance), row.now, {
    state: shop.state,
    deskFinished: shop.desk_state === "finished",
    reservation: shop.reservation_on !== false,
  });
  return { shopWindow: homeWindowOf(shop), goal };
}

const NOT_REVEALED = { win: null, finale: null } as const;

/** The caller's revealed rank prize while it is still to collect, and the finale's mark once the winners are revealed. */
async function afterReveal(
  client: PoolClient,
  eventId: string,
): Promise<Pick<Home, "win" | "finale">> {
  const results = await resultsFor(client, eventId);
  return {
    win: results.me?.status === "reserved" ? results.me : null,
    finale: results.revealed
      ? { place: results.places.find((place) => place.mine)?.rank ?? null }
      : null,
  };
}

/**
 * One line of a player's points record (FR-410): a ledger entry as `member_activity` gives it (migration 0023), or an answer
 * of theirs that waits for review (`kind: "pending"`, migration 0212), whose points have not moved yet.
 */
export type ActivityEntry = Readonly<{
  id: string;
  at: Date;
  kind: string;
  scoreDelta: number;
  balanceDelta: number;
  /** What the line is about, whatever its kind, in both languages; null when it has no name (a welcome, an award). */
  title: Readonly<{ ar: string; en: string }> | null;
  /** What a waiting answer pays when it is approved; no other line has it. */
  points?: number;
  /** The prize a reservation, its return, its hand-over or a purchase is about; null for every other line. */
  rewardId: string | null;
  /** The reader of the app before 0212: a title only for a quest. */
  reason: Readonly<{ type: "quest"; questId: string; title: Text }> | Readonly<{ type: string }>;
  /** The boost that doubled this entry or its removal (T-307), shown as "×2"; null when none. */
  multiplier: number | null;
  /** A first-N bonus line's N (T-313), "First-{slots} bonus"; null for every other line. */
  bonusSlots: number | null;
  /** A streak bonus line's streak day (T-405), "Streak bonus, day {days}"; null for every other line. */
  streakDays: number | null;
}>;

type ActivityRow = Readonly<{
  id: string;
  at: Date;
  kind: string;
  score_delta: string;
  balance_delta: string;
  quest_id: string | null;
  title_ar: string | null;
  title_en: string | null;
  multiplier: number | null;
  bonus_slots: number | null;
  streak_days: number | null;
  reward_id: string | null;
}>;

export type ActivityView =
  /** `nextCursor` is the last ledger line of a full page: the lines before it come next. */
  | Readonly<{ kind: "entries"; entries: readonly ActivityEntry[]; nextCursor: string | null }>
  | Readonly<{ kind: "pending" }>
  | Readonly<{ kind: "not_member" }>;

/** A name to show: in one language only it stands for both; none at all is null. */
function nameOf(ar: string | null, en: string | null): ActivityEntry["title"] {
  const either = ar ?? en;
  return either === null ? null : { ar: ar ?? either, en: en ?? either };
}

const ledgerLine = (entry: ActivityRow): ActivityEntry => ({
  id: entry.id,
  at: entry.at,
  kind: entry.kind,
  scoreDelta: Number(entry.score_delta),
  balanceDelta: Number(entry.balance_delta),
  title: nameOf(entry.title_ar, entry.title_en),
  reason:
    entry.quest_id === null
      ? { type: entry.kind }
      : {
          type: "quest" as const,
          questId: entry.quest_id,
          title: { ar: entry.title_ar, en: entry.title_en },
        },
  rewardId: entry.reward_id,
  multiplier: entry.multiplier,
  bonusSlots: entry.bonus_slots,
  streakDays: entry.streak_days,
});

/** Its id is no ledger id, so it can never be a cursor. */
const pendingLine = (answer: HeldAnswer): ActivityEntry => ({
  id: `${PENDING_KIND}-${answer.submissionId}`,
  at: answer.sentAt,
  kind: PENDING_KIND,
  scoreDelta: 0,
  balanceDelta: 0,
  title: nameOf(answer.title.ar, answer.title.en),
  points: answer.points,
  reason: { type: "quest" as const, questId: answer.questId, title: answer.title },
  rewardId: null,
  multiplier: null,
  bonusSlots: null,
  streakDays: null,
});

type ActivityQuery = Readonly<{ eventId: string; beforeId: string | null; limit: number }>;

/** The answers that wait for review: the first lines of the first page. */
async function waitingLines(client: PoolClient, page: ActivityQuery): Promise<ActivityEntry[]> {
  if (page.beforeId !== null) return [];
  const held = await readHeldAnswers(client, page.eventId);
  return held.filter((answer) => answer.waiting).map(pendingLine);
}

/**
 * The player's own points record in the event, newest first: a page of ledger lines before `beforeId` (a ledger id), or the
 * first page. The first page begins with the answers that wait for review, over and above its `limit`.
 */
export async function memberActivity(
  deps: HomeDeps,
  playerId: string,
  page: ActivityQuery,
): Promise<ActivityView> {
  return asPlayer(deps, playerId, async (client) => {
    const row = await standingOf(client, playerId, page.eventId);
    if (row?.status === "pending") {
      return { kind: "pending" } as const;
    }
    if (row?.status !== "active") {
      return { kind: "not_member" } as const;
    }
    const { rows } = await client.query<ActivityRow>("SELECT * FROM member_activity($1, $2, $3)", [
      page.eventId,
      page.beforeId,
      page.limit,
    ]);
    return {
      kind: "entries",
      entries: [...(await waitingLines(client, page)), ...rows.map(ledgerLine)],
      nextCursor: rows.length === page.limit ? (rows.at(-1)?.id ?? null) : null,
    } as const;
  });
}
