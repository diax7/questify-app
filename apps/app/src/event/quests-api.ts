import {
  isQuestType,
  questFactsSchema,
  questValue,
  type LocalizedText,
  type QuestFacts,
  type StreakBonus,
} from "@questify/shared";
import { levelUpOf, type LevelUp } from "#src/questify/level.ts";
import { streakBonusPaidOf } from "#src/streaks/event-streak.ts";
import type { AuthedResult, Session } from "#src/api/session.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { isLit } from "#src/event/lantern.ts";
import type { Position } from "#src/event/location.ts";
import { purseAfter } from "#src/event/purse-read.ts";
import { inTurn, questsOf } from "#src/event/quest-list.ts";
import { lockNoteOf, type CommunityLock } from "#src/event/unlock.ts";
import {
  firstBonusPaidOf,
  questFirstBonusOf,
  type FirstBonusPaid,
  type QuestFirstBonus,
} from "#src/event/first-bonus.ts";

/**
 * Where a quest stands for this player, decided by the server (`questState` in `apps/api/src/home/home.ts`). A newer
 * server may send a state this app does not know (F-282): it is shown without an action, never refused.
 */
export type QuestState =
  | "done"
  | "not_live"
  | "paused"
  | "locked"
  | "not_yet"
  | "closed"
  | "open"
  | (string & {});

/**
 * Why a quest is shut: a community goal not yet reached (T-306c), or its category (T-304): not opened yet, waiting on
 * another category, or in order. A lock this build does not know is read as none and shows "Locked" (F-282).
 */
export type QuestLock =
  | "community_locked"
  | "category_not_started"
  | "category_locked"
  | "order_locked";

const LOCKS: readonly string[] = [
  "community_locked",
  "category_not_started",
  "category_locked",
  "order_locked",
];

/** A quest as `GET /v1/events/{id}/quests` gives it (T-113, T-114), with the organizer's optional facts (R29, FR-221). */
export type Quest = QuestFacts &
  Readonly<{
    id: string;
    title: Bilingual;
    description: Bilingual;
    /** A type this app version may not know (F-282): shown without an action. */
    type: string;
    /** Base value of one attempt, including every question for a quiz. */
    points: number;
    quizMaxPoints?: number;
    repeatCap: number;
    opensAt: string | null;
    closesAt: string | null;
    /** How many times this player completed it, in its category's current day or week when it refreshes (T-304c). */
    done: number;
    /** The points this player earned from it, from the ledger. */
    earned: number;
    /** How it is verified (FR-301): `quest_qr` the printed code, `my_qr` staff scanning My QR. */
    verification: readonly string[];
    state: QuestState;
    /** This player's answers to it that wait for the event's team (ADR-845); 0 from an older API. */
    waiting: number;
    /** What those pay once they are approved, with the boost that ran as they were sent; null while none waits. */
    waitingPoints: number | null;
    /** A vote the organizer opens live, on the big screen too (ADR-220). */
    livePoll: boolean;
    /** A step the event's team skipped (T-603b): its category is done without it; false from an older API. */
    skipped: boolean;
    /** Why its category keeps it shut, when its state is `locked`; null otherwise or from an older API. */
    lock: QuestLock | null;
    /** A passport's progress (T-304b): steps stamped of those it needs; null for other types or an older API. */
    steps: Readonly<{ done: number; needed: number }> | null;
    /** The item its first completion still gives while stock is left (T-304d); null for none or an older API. */
    item: Bilingual | null;
    /** A location quest's spot (T-303b); null for other types, a malformed one or an older API. */
    place: Readonly<{ lat: number; lng: number; radiusM: number }> | null;
    /** A meet quest's daily cap and this player's meetings today (T-303c); null for other types or an older API. */
    meet: Readonly<{ dailyCap: number; today: number }> | null;
    /** A game quest's attempts left (null when unlimited) and whether it passed (T-305); null for other types. */
    game: Readonly<{ attemptsLeft: number | null; passed: boolean }> | null;
    /** A submission quest's kinds (T-301b): text, photo or both; null for other types or an older API (text). */
    submission: Readonly<{ accepts: readonly string[] }> | null;
    /** The community goal holding it shut, its category's included (T-306c); null when free or from an older API. */
    communityLock: CommunityLock | null;
    /** A flash quest's end (T-307): it is listed only inside its window; null for any other quest or an older API. */
    flash: Readonly<{ closesAt: string }> | null;
    /** The boost doubling its category now (T-307); null when none or from an older API. */
    boost: RunningBoost | null;
    /** Its first-N bonus (T-313): the ribbon's `left` follows `/live`; null when none or from an older API. */
    firstBonus: QuestFirstBonus | null;
  }>;

/** A boost in force (T-307): the quest pays its points times `multiplier` until `endsAt`. */
export type RunningBoost = Readonly<{ multiplier: number; endsAt: string }>;

/** A running boost as sent, or null for anything missing or not well formed. */
export function runningBoostOf(value: unknown): RunningBoost | null {
  return isRecord(value) &&
    typeof value["multiplier"] === "number" &&
    typeof value["endsAt"] === "string"
    ? { multiplier: value["multiplier"], endsAt: value["endsAt"] }
    : null;
}

/** The boost a payment was made with (T-307): `points` already holds the multiplied amount. */
export type Boosted = Readonly<{ multiplier: number }>;

/** The boost in a payment's answer, or null when there is none, it is not well formed, or the API is older. */
export function boostedOf(value: unknown): Boosted | null {
  return isRecord(value) && typeof value["multiplier"] === "number" && value["multiplier"] > 1
    ? { multiplier: value["multiplier"] }
    : null;
}

/**
 * Whether a quest of a type this app version does not know still offers its printed QR (F-282): a type added after this
 * build that keeps a quest QR completes by scanning it.
 */
export const scanFallback = (quest: Pick<Quest, "type" | "state" | "verification">): boolean =>
  quest.state === "open" && !isQuestType(quest.type) && quest.verification.includes("quest_qr");

/** A category's rules (T-304, FR-231 to FR-235); an older API sends none, read as no rules. */
export type CategoryRules = Readonly<{
  orderMode: "any" | "in_order";
  opensAt: string | null;
  unlockAfter: Readonly<{ id: string; name: Bilingual }> | null;
  /** settled: paid, or since removed or withheld; a settled bonus is never paid again, so it is not promised. */
  bonus: Readonly<{ points: number; earned: number; settled: boolean; item: Bilingual | null }>;
  /** How often its quests start again (T-304c, FR-236); `resetsAt` is the next start, null for none. */
  refresh: "none" | "daily" | "weekly";
  resetsAt: string | null;
  /** The community goal locking the category as a whole (T-306c), shown once as its note; null when free. */
  communityLock: CommunityLock | null;
  /** The boost doubling the category now (T-307); null when none or from an older API. */
  boost: RunningBoost | null;
}>;

export type Category = Readonly<{ id: string; name: Bilingual; quests: readonly Quest[] }> &
  CategoryRules;

/**
 * A quest item a payment gave (FR-522) or missed (FR-1617, T-304d): `pending` waits at the prize desk;
 * `out_of_stock` and `claim_closed` paid the points only.
 */
export type ItemGiven = Readonly<{
  name: Bilingual;
  outcome: ItemOutcome;
  /** A pending item's claim deadline and the event's zone; it may be the desk's closing soon (ADR-205). */
  until: Readonly<{ at: string; timeZone: string }> | null;
}>;

export type ItemOutcome = "pending" | "out_of_stock" | "claim_closed";

const OUTCOMES: readonly string[] = ["pending", "out_of_stock", "claim_closed"];

/** The item in a payment's answer, or null when there is none or it is not well formed (a newer outcome too). */
export function itemGivenOf(value: unknown): ItemGiven | null {
  return isRecord(value) && isText(value["name"]) && OUTCOMES.includes(String(value["outcome"]))
    ? {
        name: value["name"],
        outcome: value["outcome"] as ItemOutcome,
        until: untilOf(value["until"]),
      }
    : null;
}

function untilOf(value: unknown): ItemGiven["until"] {
  return isRecord(value) && typeof value["at"] === "string" && typeof value["timeZone"] === "string"
    ? { at: value["at"], timeZone: value["timeZone"] }
    : null;
}

/** A category's completion bonus, paid with the completion that finished it (FR-231): points (0 for item only). */
export type Bonus = Readonly<{ points: number; category: Bilingual; item: ItemGiven | null }>;

/** The bonus in a payment's answer, or null when there is none or it is not well formed. */
export function bonusOf(value: unknown): Bonus | null {
  return isRecord(value) && typeof value["points"] === "number" && isText(value["category"])
    ? { points: value["points"], category: value["category"], item: itemGivenOf(value["item"]) }
    : null;
}

export type QuestsView = Readonly<{
  event: Readonly<{
    statusNow: string;
    timezone: string;
    /** The event's own times; null without one or from an older API. */
    startsAt: string | null;
    endsAt: string | null;
  }>;
  /**
   * The next quest by the server's rule, the one Home names (ADR-845); null when nothing is open for this player now. An
   * older API leaves it out: `nextStop` then finds one.
   */
  upNextId?: string | null;
  categories: readonly Category[];
}>;

export type QuestsAnswer =
  | Readonly<{ kind: "quests"; view: QuestsView }>
  /** A pending member of a private event (403 `membership_pending`): waiting, and the event stays on the phone. */
  | Readonly<{ kind: "pending" }>
  | Readonly<{ kind: "gone" }>
  | Readonly<{ kind: "network" }>
  | Readonly<{ kind: "signed_out" }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isText = (value: unknown): value is Bilingual =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

const isTime = (value: unknown) => value === null || typeof value === "string";

const timeOf = (value: unknown): string | null => (typeof value === "string" ? value : null);

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

const NUMBERS = ["points", "repeatCap", "done", "earned"] as const;

const isVerification = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) && value.every((item) => typeof item === "string"));

const hasQuestText = (value: Record<string, unknown>): boolean =>
  typeof value["id"] === "string" &&
  typeof value["type"] === "string" &&
  isText(value["title"]) &&
  isText(value["description"]);

const hasQuestState = (value: Record<string, unknown>): boolean =>
  isTime(value["opensAt"]) &&
  isTime(value["closesAt"]) &&
  typeof value["state"] === "string" &&
  isVerification(value["verification"]) &&
  NUMBERS.every((key) => typeof value[key] === "number");

const isQuest = (value: unknown): value is Quest =>
  isRecord(value) && hasQuestText(value) && hasQuestState(value);

const isCategory = (value: unknown): value is Category =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  isText(value["name"]) &&
  Array.isArray(value["quests"]) &&
  value["quests"].every(isQuest);

/** An API from before T-205 sends no verification: a scan quest then has its printed code only. */
const withVerification = (quest: Quest): Quest => ({
  ...quest,
  points: questValue(quest),
  verification:
    (quest.verification as readonly string[] | undefined) === undefined
      ? quest.type === "scan_qr"
        ? ["quest_qr"]
        : []
      : quest.verification,
  ...questFactsSchema.parse(quest),
  waiting: isCount(quest.waiting) ? quest.waiting : 0,
  waitingPoints: isCount(quest.waitingPoints) ? quest.waitingPoints : null,
  livePoll: quest.livePoll === true,
  skipped: quest.skipped === true,
  lock: LOCKS.includes(String(quest.lock)) ? quest.lock : null,
  steps: progressOf(quest.steps),
  item: isText(quest.item) ? quest.item : null,
  place: placeOf(quest.place),
  meet: meetOf(quest.meet),
  game: gameOf(quest.game),
  submission: submissionOf(quest.submission),
  communityLock: lockNoteOf(quest.communityLock),
  flash: flashOf(quest.flash),
  boost: runningBoostOf(quest.boost),
  firstBonus: questFirstBonusOf(quest.firstBonus),
});

/** A flash quest's end as sent, or null for anything missing or not well formed. */
function flashOf(value: unknown): Quest["flash"] {
  return isRecord(value) && typeof value["closesAt"] === "string"
    ? { closesAt: value["closesAt"] }
    : null;
}

/** A submission quest's kinds as sent, or null for anything missing or not well formed. */
function submissionOf(value: unknown): Quest["submission"] {
  return isRecord(value) &&
    Array.isArray(value["accepts"]) &&
    value["accepts"].every((kind) => typeof kind === "string")
    ? { accepts: value["accepts"] as string[] }
    : null;
}

/** A game quest's attempts and pass as sent, or null for anything missing or not well formed. */
function gameOf(value: unknown): Quest["game"] {
  return isRecord(value) &&
    typeof value["passed"] === "boolean" &&
    (value["attemptsLeft"] === null || typeof value["attemptsLeft"] === "number")
    ? { attemptsLeft: value["attemptsLeft"] as number | null, passed: value["passed"] }
    : null;
}

/** A meet quest's caps as sent, or null for anything missing or not well formed. */
function meetOf(value: unknown): Quest["meet"] {
  return isRecord(value) &&
    typeof value["dailyCap"] === "number" &&
    typeof value["today"] === "number"
    ? { dailyCap: value["dailyCap"], today: value["today"] }
    : null;
}

/** A location quest's spot as sent, or null for anything missing or not well formed. */
function placeOf(value: unknown): Quest["place"] {
  return isRecord(value) &&
    typeof value["lat"] === "number" &&
    typeof value["lng"] === "number" &&
    typeof value["radiusM"] === "number"
    ? { lat: value["lat"], lng: value["lng"], radiusM: value["radiusM"] }
    : null;
}

/** A passport's progress as sent, or null for anything missing or not well formed. */
function progressOf(value: unknown): Quest["steps"] {
  return isRecord(value) && typeof value["done"] === "number" && typeof value["needed"] === "number"
    ? { done: value["done"], needed: value["needed"] }
    : null;
}

/** The category's unlock-after note as sent, or null for anything missing or not well formed. */
function unlockAfterOf(value: unknown): CategoryRules["unlockAfter"] {
  return isRecord(value) && typeof value["id"] === "string" && isText(value["name"])
    ? { id: value["id"], name: value["name"] }
    : null;
}

/** A category's bonus as sent: each field on its own, nothing promised for what is missing. */
function categoryBonusOf(value: unknown): CategoryRules["bonus"] {
  const bonus = isRecord(value) ? value : {};
  return {
    points: typeof bonus["points"] === "number" ? bonus["points"] : 0,
    earned: typeof bonus["earned"] === "number" ? bonus["earned"] : 0,
    settled: bonus["settled"] === true,
    item: isText(bonus["item"]) ? bonus["item"] : null,
  };
}

const stringOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
const numberOrNull = (value: unknown): number | null => (typeof value === "number" ? value : null);

/** A category's rules as sent, or none for anything missing or not well formed (an older API). */
function rulesOf(category: Record<string, unknown>): CategoryRules {
  return {
    orderMode: category["orderMode"] === "in_order" ? "in_order" : "any",
    opensAt: stringOrNull(category["opensAt"]),
    unlockAfter: unlockAfterOf(category["unlockAfter"]),
    bonus: categoryBonusOf(category["bonus"]),
    refresh:
      category["refresh"] === "daily" || category["refresh"] === "weekly"
        ? category["refresh"]
        : "none",
    resetsAt: stringOrNull(category["resetsAt"]),
    communityLock: lockNoteOf(category["communityLock"]),
    boost: runningBoostOf(category["boost"]),
  };
}

/** The next quest as the server names it, or nothing at all from an API that does not. */
const nextOf = (value: unknown): Pick<QuestsView, "upNextId"> =>
  value === null || typeof value === "string" ? { upNextId: value } : {};

/** Checks the answer's shape, so a changed API shows "can't load" instead of a broken screen. */
export function readQuests(body: unknown): QuestsView | undefined {
  if (!isRecord(body) || !isRecord(body["event"]) || !Array.isArray(body["categories"])) {
    return undefined;
  }
  const event = body["event"];
  return typeof event["statusNow"] === "string" &&
    typeof event["timezone"] === "string" &&
    body["categories"].every(isCategory)
    ? {
        event: {
          statusNow: event["statusNow"],
          timezone: event["timezone"],
          startsAt: timeOf(event["startsAt"]),
          endsAt: timeOf(event["endsAt"]),
        },
        ...nextOf(body["upNextId"]),
        categories: (body["categories"] as Category[]).map((category) => ({
          ...category,
          ...rulesOf(category),
          quests: category.quests.map(withVerification),
        })),
      }
    : undefined;
}

/**
 * As Home: only the server's definite answer (403 `not_enrolled` or 404) means this is no longer the player's event; a
 * pending member is told to wait and keeps it.
 */
export function questsAnswer(answer: AuthedResult): QuestsAnswer {
  if (answer.kind === "signed_out" || answer.kind === "network") {
    return { kind: answer.kind };
  }
  if (answer.kind === "error") {
    if (answer.code === "membership_pending") {
      return { kind: "pending" };
    }
    return { kind: answer.status === 403 || answer.status === 404 ? "gone" : "network" };
  }
  const view = readQuests(answer.body);
  return view === undefined ? { kind: "network" } : { kind: "quests", view };
}

/**
 * Reads the event's quests, and notes them for every screen that draws from the last list (`quest-list.ts`). What the list
 * says was paid without this phone hearing of it is brought into the purse as well.
 */
export async function fetchQuests(
  session: Pick<Session, "request">,
  eventId: string,
): Promise<QuestsAnswer> {
  const note = inTurn(eventId);
  const answer = questsAnswer(
    await session.request({
      method: "GET",
      path: `/v1/events/${encodeURIComponent(eventId)}/quests`,
    }),
  );
  const before = questsOf(eventId);
  if (answer.kind === "quests") note(answer.view);
  if (answer.kind === "gone") note(null);
  purseAfter(session, eventId, before, questsOf(eventId));
  return answer;
}

export type CategorySummary = Readonly<{
  earned: number;
  available: number;
  /** How many of its lanterns burn (`isLit`). */
  finished: number;
  total: number;
}>;

/**
 * A collapsed category's line (FR-230): points earned of those it can give, and quests done of its quests. Earned points
 * are shown as they are: after the organizer lowers a quest's points they can pass the points available.
 */
export function categorySummary(category: Pick<Category, "quests">): CategorySummary {
  return category.quests.reduce(
    (sum, quest) => ({
      earned: sum.earned + quest.earned,
      available: sum.available + quest.points * quest.repeatCap,
      finished: sum.finished + (isLit(quest) ? 1 : 0),
      total: sum.total + 1,
    }),
    { earned: 0, available: 0, finished: 0, total: 0 },
  );
}

/** What a category's header says of its rules in words (T-304), in this order. */
export type CategoryNote =
  | Readonly<{ kind: "community"; note: CommunityLock }>
  | Readonly<{ kind: "opens"; at: string }>
  | Readonly<{ kind: "unlockAfter"; name: Bilingual }>
  | Readonly<{ kind: "bonusItem"; name: Bilingual }>
  | Readonly<{ kind: "resets"; refresh: "daily" | "weekly"; at: string }>;

/**
 * A category header's notes: the community goal locking it as a whole (T-306c), first; when it opens and which
 * category unlocks it, while that keeps its quests shut; when it resets (T-304c); and the item that finishing it still
 * gives. That it is played in order, and the points of its bonus, are drawn and not told.
 */
export function categoryNotes(category: Category): CategoryNote[] {
  const notes = openingNotes(category);
  if (category.refresh !== "none" && category.resetsAt !== null) {
    notes.push({ kind: "resets", refresh: category.refresh, at: category.resetsAt });
  }
  const { item, settled } = category.bonus;
  if (item !== null && !settled) {
    notes.push({ kind: "bonusItem", name: item });
  }
  return notes;
}

function openingNotes(category: Category): CategoryNote[] {
  const locks = new Set(category.quests.map((quest) => quest.lock));
  const notes: CategoryNote[] =
    category.communityLock === null ? [] : [{ kind: "community", note: category.communityLock }];
  if (locks.has("category_not_started") && category.opensAt !== null) {
    notes.push({ kind: "opens", at: category.opensAt });
  }
  if (locks.has("category_locked") && category.unlockAfter !== null) {
    notes.push({ kind: "unlockAfter", name: category.unlockAfter.name });
  }
  return notes;
}

/** A quest by id in the latest data, so an open sheet shows the newest state, or nothing once it is gone. */
export function findQuest(categories: readonly Category[], questId: string): Quest | undefined {
  return categories.flatMap((category) => category.quests).find((quest) => quest.id === questId);
}

/** The reasons `quest_not_open` gives (API.md), with a category's locks (T-304). */
export type NotOpenReason =
  | "event_not_live"
  | "hidden"
  | "paused"
  | "not_started"
  | "ended"
  | "not_for_you"
  | QuestLock;

const NOT_OPEN: readonly string[] = [
  "event_not_live",
  "hidden",
  "paused",
  "not_started",
  "ended",
  "not_for_you",
  ...LOCKS,
];

/** A player's two numbers in the event after an answer that paid: what they can spend, and their place in the ranking. */
export type PlayerNumbers = Readonly<{
  /** Null from an answer that does not say it. */
  balance: number | null;
  /** Null for a player who is not ranked, and while the ranking cannot be read. */
  rank: number | null;
}>;

const playerNumbersOf = (body: Record<string, unknown>): PlayerNumbers => ({
  balance: numberOrNull(body["balance"]),
  rank: numberOrNull(body["rank"]),
});

/** Everything a paying answer says beside its points. Every route that pays says it in the same words. */
export type PaidExtras = PlayerNumbers &
  Readonly<{
    /** The event that paid, which for a scanned code can be another of the player's; null from an answer that does not say. */
    eventId: string | null;
    /** The server answered a stored key again: the first answer never arrived here, or its points were taken back. */
    replayed: boolean;
    /** The Questify level this completion reached first (T-401), or null. */
    levelUp: LevelUp | null;
    /** The category bonus this completion paid (T-304), or null. */
    bonus: Bonus | null;
    /** The quest item this completion gave or missed (T-304d), or null. */
    item: ItemGiven | null;
    /** The boost that doubled it (T-307), or null. */
    boost: Boosted | null;
    /** The first-N bonus it earned, or missed when `place` is null (T-313); null when none. */
    firstBonus: FirstBonusPaid | null;
    /** The event streak bonus it paid with its streak day (T-405b); null when none or from an older API. */
    streakBonus: StreakBonus | null;
  }>;

export const paidExtrasOf = (body: Record<string, unknown>): PaidExtras => ({
  ...playerNumbersOf(body),
  eventId: stringOrNull(body["eventId"]),
  replayed: body["replayed"] === true,
  levelUp: levelUpOf(body["levelUp"]),
  bonus: bonusOf(body["bonus"]),
  item: itemGivenOf(body["item"]),
  boost: boostedOf(body["boost"]),
  firstBonus: firstBonusPaidOf(body["firstBonus"]),
  streakBonus: streakBonusPaidOf(body["streakBonus"]),
});

/**
 * What the sheet does with a completion's answer. Never `gone`: a 403 or 404 here is about the quest or the
 * enrollment, and the tab's own read decides whether the event is still the player's.
 */
export type CompletionAnswer =
  | (PaidExtras & Readonly<{ kind: "completed"; points: number; score: number }>)
  /** A check-in refused for its position (T-303b); `distanceM` is the player's own rounded distance for not_here. */
  | Readonly<{
      kind: "location_refused";
      reason: LocationReason | undefined;
      distanceM: number | null;
    }>
  /** The platform's location switch is off: the QR is the way in (ADR-208). */
  | Readonly<{ kind: "location_off" }>
  /** A wrong code, in the API's own words. */
  | Readonly<{ kind: "wrong_code"; problem: LocalizedText | null }>
  /**
   * A meeting refused (T-303c): `reason` as the API says it (undefined for one this build does not know), the other's
   * username for already_met, the cap for daily_cap.
   */
  | Readonly<{
      kind: "meet_refused";
      reason: MeetReason | undefined;
      name: string | null;
      cap: number | null;
    }>
  | Readonly<{ kind: "not_open"; reason: NotOpenReason | undefined }>
  /** The quest's repeat cap is reached (FR-227). */
  | Readonly<{ kind: "limit" }>
  /** The quest or the membership changed meanwhile: close the sheet and read the tab again. */
  | Readonly<{ kind: "reload" }>
  | Readonly<{ kind: "wait"; seconds: number | null }>
  /** Questify paused play for a while (CW-03): the admin's own sentence, and nothing the player did wrong. */
  | Readonly<{ kind: "paused"; problem: LocalizedText | null }>
  /** Any other answer from the server, with what it said: try again, keeping the code. */
  | Readonly<{ kind: "failed"; problem?: LocalizedText }>
  | Readonly<{ kind: "network" }>
  | Readonly<{ kind: "signed_out" }>;

/** Why a meeting was refused (API.md `meet_refused`), and `off` while the event's meet quests are switched off. */
export type MeetReason =
  | "bad_code"
  | "expired"
  | "used"
  | "self"
  | "same_device"
  | "already_met"
  | "daily_cap"
  | "their_daily_cap"
  | "done"
  | "their_done"
  | "not_in_event"
  | "not_for_them"
  | "off";

const MEET_REASONS: readonly string[] = [
  "bad_code",
  "expired",
  "used",
  "self",
  "same_device",
  "already_met",
  "daily_cap",
  "their_daily_cap",
  "done",
  "their_done",
  "not_in_event",
  "not_for_them",
];

/** Why the server refused a check-in (API.md `location_refused`). */
export type LocationReason = "no_position" | "bad_position" | "stale" | "imprecise" | "not_here";

const LOCATION_REASONS: readonly string[] = [
  "no_position",
  "bad_position",
  "stale",
  "imprecise",
  "not_here",
];

type ErrorAnswer = Extract<AuthedResult, { kind: "error" }>;
type Refusal = Exclude<CompletionAnswer, { kind: "completed" | "signed_out" }>;

function locationRefusal(answer: ErrorAnswer): Refusal {
  const reason = String(answer.details["reason"]);
  const distance = answer.details["distanceM"];
  return {
    kind: "location_refused",
    reason: LOCATION_REASONS.includes(reason) ? (reason as LocationReason) : undefined,
    distanceM: typeof distance === "number" ? distance : null,
  };
}

function meetRefusal(answer: ErrorAnswer): Refusal {
  const reason = String(answer.details["reason"]);
  const name = answer.details["name"];
  const cap = answer.details["cap"];
  return {
    kind: "meet_refused",
    reason: MEET_REASONS.includes(reason) ? (reason as MeetReason) : undefined,
    name: typeof name === "string" ? name : null,
    cap: typeof cap === "number" ? cap : null,
  };
}

function notOpenRefusal(answer: ErrorAnswer): Refusal {
  const reason = String(answer.details["reason"]);
  return {
    kind: "not_open",
    reason: NOT_OPEN.includes(reason) ? (reason as NotOpenReason) : undefined,
  };
}

function waitRefusal(answer: ErrorAnswer): Refusal {
  const seconds = Number(answer.headers.get("retry-after"));
  return { kind: "wait", seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : null };
}

const wrongCode = (answer: ErrorAnswer): Refusal => ({
  kind: "wrong_code",
  problem: answer.message,
});

/** The refusals by the server's error code; a Map, so a code like "constructor" finds nothing. */
const REFUSALS: ReadonlyMap<string, (answer: ErrorAnswer) => Refusal> = new Map([
  ["location_refused", locationRefusal],
  ["feature_off", () => ({ kind: "location_off" as const })],
  ["meet_refused", meetRefusal],
  ["invalid_code", wrongCode],
  ["code_expired", wrongCode],
  ["quest_not_open", notOpenRefusal],
  ["already_completed", () => ({ kind: "limit" as const })],
  ["enrollment_inactive", () => ({ kind: "reload" as const })],
  ["not_found", () => ({ kind: "reload" as const })],
  ["too_many_attempts", waitRefusal],
]);

/**
 * A server error without a word of its own comes from somewhere on the way, not from Questify: it may have been paid, so
 * it is a lost answer, and the same key is sent again.
 */
export const isLost = ({ status, message }: Pick<ErrorAnswer, "status" | "message">): boolean =>
  status >= 500 && message === null;

/** What a door makes of a refusal it has no words of its own for: a pause, a lost answer, or what the server said. */
export function otherRefusal(
  answer: ErrorAnswer,
): Extract<CompletionAnswer, { kind: "paused" | "network" | "failed" }> {
  const { code, message } = answer;
  if (code === "maintenance") {
    return { kind: "paused", problem: message };
  }
  if (isLost(answer)) {
    return { kind: "network" };
  }
  return message === null ? { kind: "failed" } : { kind: "failed", problem: message };
}

function refusal(answer: ErrorAnswer): Refusal {
  const known = REFUSALS.get(answer.code);
  if (known !== undefined) {
    return known(answer);
  }
  return answer.status === 404 ? { kind: "reload" } : otherRefusal(answer);
}

export function completionAnswer(answer: AuthedResult): CompletionAnswer {
  if (answer.kind === "signed_out" || answer.kind === "network") {
    return { kind: answer.kind };
  }
  if (answer.kind === "error") {
    return refusal(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  if (typeof body["points"] !== "number" || typeof body["score"] !== "number") {
    return { kind: "failed" };
  }
  return {
    kind: "completed",
    points: body["points"],
    score: body["score"],
    ...paidExtrasOf(body),
  };
}

/**
 * How a completion is proven: a typed entry code (FR-202), a scanned quest QR's token (FR-201), a station's rotating
 * code (FR-314) or a location check-in (FR-215). A scan may carry the last known position (T-303b); a check-in carries its fresh one.
 */
export type Proof =
  | Readonly<{ type: "code"; code: string; position?: Position }>
  | Readonly<{ type: "qr"; code: string; position?: Position }>
  /** A station's rotating code (T-309): judged by the server against its 30-second window. */
  | Readonly<{ type: "screen"; code: string; position?: Position }>
  | Readonly<{ type: "location"; position: Position }>;

/**
 * Completes a quest with its proof; the server normalizes a typed code (`normalizeEntryCode`) and verifies a token.
 * The key is the caller's (`createSender`).
 */
export async function completeQuest(
  session: Pick<Session, "request">,
  questId: string,
  proof: Proof,
  idempotencyKey: string,
): Promise<CompletionAnswer> {
  return completionAnswer(
    await session.request({
      method: "POST",
      path: `/v1/quests/${encodeURIComponent(questId)}/complete`,
      body: { proof },
      headers: { "idempotency-key": idempotencyKey },
    }),
  );
}
