import {
  goalShutSchema,
  isNameDisplay,
  questPlaceAndTimeSchema,
  questValue,
  type Equipment,
  type EventStreak,
  type NameDisplay,
  type QuestPlaceAndTime,
  type ShopWindow,
} from "@questify/shared";
import { fullNameOf } from "#src/event/full-name.ts";
import { equipmentOf } from "#src/questify/profile-api.ts";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { readFinale, type Finale } from "#src/event/finale.ts";
import { noteRank } from "#src/event/place.ts";
import type { Quest } from "#src/event/quests-api.ts";
import { readShopWindow, shopClosed } from "#src/event/shop-window.ts";
import { lockNoteOf, type CommunityLock } from "#src/event/unlock.ts";
import { eventStreakOf } from "#src/streaks/event-streak.ts";

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** The pinned reward or the next one in reach (FR-803, T-213); `left` 0 means it can be redeemed now. */
export type Goal = Readonly<{
  rewardId: string;
  name: Text;
  /** The organizer's picture of it (ADR-829); null for none, and from an older API. */
  image: string | null;
  price: number;
  left: number;
  pinned: boolean;
  soldOut: boolean;
  /** A pinned reward a community goal still locks (T-306c): the card names the goal instead of what is left. */
  communityLock: CommunityLock | null;
}>;

/** The goal on Home. The shop itself says why a prize cannot be had now; here the server says it (`goalShutOf`). */
export type HomeGoal = Goal &
  Readonly<{
    /** What keeps the player from reserving it now, whatever their points say; null for nothing, and from an older API. */
    shut: string | null;
    /** When it opens in the shop; null when it has no such time. */
    opensAt: string | null;
  }>;

/** The player's revealed rank prize while it waits at the desk (FR-1718, T-214). */
export type Win = Readonly<{
  rank: number;
  prize: Readonly<{ kind: string; name: Text }>;
  redemptionId: string;
  claimUntil: string | null;
}>;

/** `GET /v1/events/{id}/home` (T-113, API.md). */
export type Home = Readonly<{
  event: Readonly<{
    id: string;
    name: Text;
    venue: Text;
    startsAt: string | null;
    endsAt: string | null;
    timezone: string;
    statusNow: string;
    /** A rehearsal account (T-211): the strip shows, and the event goes when rehearsal ends. */
    rehearsal: boolean;
    /** An in-person event with a venue pin (T-303b): location may be explained once after joining. */
    locationPrompt: boolean;
  }>;
  standing:
    | Readonly<{
        status: "active";
        score: number;
        balance: number;
        /** Points waiting on the team's review (FR-409); 0 from a server before T-301. */
        pendingPoints: number;
        questsDone: number;
        questsTotal: number;
      }>
    /** Waiting for the organizer (FR-1819), or on a full event's waiting list (FR-1821). */
    | Readonly<{ status: "pending"; waitlisted: boolean }>
    /** The organizer declined the request (ADR-167). */
    | Readonly<{ status: "declined" }>;
  /** The one next quest (ADR-845), with where it is and how long it takes when the organizer said so (R29). */
  upNext:
    | (QuestPlaceAndTime &
        Readonly<{
          questId: string;
          title: Text;
          points: number;
          type: string;
          quizMaxPoints?: number;
          /** What an answer to it can be; an older API leaves it out. */
          submission?: Quest["submission"];
        }>)
    | null;
  /** The shop as this player sees it (T-410, ADR-338); null while the shop switch is off, and from an older API. */
  shopWindow: ShopWindow | null;
  /** Null once the shop has closed: the balance can no longer be redeemed, so no goal is shown (ADR-337). */
  goal: HomeGoal | null;
  win: Win | null;
  /** Set once the winners are revealed (T-307b): the full-screen finale celebration plays once. */
  finale: Finale | null;
  rankingOn: boolean;
  /** How many of the player's help-desk answers they have not seen (T-310); 0 from an older API. */
  helpUnread: number;
  /** The player's event day streak (T-405b); null while it is off, and from an older API. */
  streak: EventStreak | null;
  /** The App Review reviewer in the demo event (T-710b): the scanner offers its code picker. False from anyone else. */
  reviewDemo: boolean;
  /** This server stores photos (T-301b): the help form may offer one. False from an older API. */
  photos: boolean;
  /** The event's photo wall runs (T-504b): Home offers it. False from an older API and without a photo bucket. */
  photoWall: boolean;
}>;

/**
 * What Home shows for an answer. `gone` is the server's definite word that this is no longer the player's event (403
 * or 404): the phone forgets it. A network failure or anything unreadable is `network`: retry, and forget nothing.
 */
export type HomeAnswer =
  | Readonly<{ kind: "home"; home: Home }>
  | Readonly<{ kind: "gone" }>
  /** Questify suspended the event (T-701): the player stays a member and learns only that it is unavailable. */
  | Readonly<{ kind: "unavailable" }>
  | Readonly<{ kind: "network" }>
  | Readonly<{ kind: "signed_out" }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isText = (value: unknown): value is Text =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

const isTime = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

function readStanding(value: unknown): Home["standing"] | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (value["status"] === "pending") {
    return { status: "pending", waitlisted: value["waitlisted"] === true };
  }
  if (value["status"] === "declined") {
    return { status: "declined" };
  }
  const numbers = ["score", "balance", "questsDone", "questsTotal"] as const;
  if (value["status"] !== "active" || !numbers.every((key) => typeof value[key] === "number")) {
    return undefined;
  }
  const pending = value["pendingPoints"];
  return {
    status: "active",
    score: value["score"] as number,
    balance: value["balance"] as number,
    pendingPoints: typeof pending === "number" && pending > 0 ? pending : 0,
    questsDone: value["questsDone"] as number,
    questsTotal: value["questsTotal"] as number,
  };
}

function readUpNext(value: unknown): Home["upNext"] | undefined {
  if (value === null) {
    return null;
  }
  if (
    !isRecord(value) ||
    typeof value["questId"] !== "string" ||
    !isText(value["title"]) ||
    typeof value["points"] !== "number" ||
    typeof value["type"] !== "string"
  ) {
    return undefined;
  }
  const next = value as NonNullable<Home["upNext"]>;
  return { ...next, points: questValue(next), ...questPlaceAndTimeSchema.parse(value) };
}

/** Whether a goal carries every field its card cannot do without. */
const hasGoalShape = (
  goal: Record<string, unknown>,
): goal is Record<string, unknown> & Omit<Goal, "image" | "communityLock"> =>
  typeof goal["rewardId"] === "string" &&
  isText(goal["name"]) &&
  typeof goal["price"] === "number" &&
  typeof goal["left"] === "number" &&
  typeof goal["pinned"] === "boolean" &&
  typeof goal["soldOut"] === "boolean";

/** The goal, or null: an older API sends none, and a goal this app cannot read is left out rather than break Home. */
function readGoal(value: unknown): HomeGoal | null {
  if (!isRecord(value) || !hasGoalShape(value)) return null;
  const { rewardId, name, price, left, pinned, soldOut } = value;
  const image = typeof value["image"] === "string" ? value["image"] : null;
  const communityLock = lockNoteOf(value["communityLock"]);
  const said = goalShutSchema.safeParse(value).data;
  const now = { shut: said?.shut ?? null, opensAt: said?.opensAt ?? null };
  return { rewardId, name, image, price, left, pinned, soldOut, communityLock, ...now };
}

/**
 * The goal, or null. Whatever an older API sends, a closed shop shows no goal: it would say "you have enough" about
 * points that can no longer be spent (ADR-337).
 */
function goalFor(value: unknown, shopWindow: ShopWindow | null): HomeGoal | null {
  return shopClosed(shopWindow) ? null : readGoal(value);
}

/** The win, or null: an older API sends none, and one this app cannot read is left out. */
export function readWin(value: unknown): Win | null {
  return isRecord(value) &&
    typeof value["rank"] === "number" &&
    typeof value["redemptionId"] === "string" &&
    isTime(value["claimUntil"]) &&
    isRecord(value["prize"]) &&
    typeof value["prize"]["kind"] === "string" &&
    isText(value["prize"]["name"])
    ? (value as Win)
    : null;
}

/** Whether Home's event block carries every field the screen reads (the rehearsal flag may be missing). */
function hasEventShape(event: Record<string, unknown>): boolean {
  return (
    typeof event["id"] === "string" &&
    isText(event["name"]) &&
    isText(event["venue"]) &&
    isTime(event["startsAt"]) &&
    isTime(event["endsAt"]) &&
    hasStatusShape(event)
  );
}

function hasStatusShape(event: Record<string, unknown>): boolean {
  return (
    typeof event["timezone"] === "string" &&
    typeof event["statusNow"] === "string" &&
    (event["rehearsal"] === undefined || typeof event["rehearsal"] === "boolean")
  );
}

/** Checks Home's shape, so a changed API shows "can't load" instead of a broken screen. */
export function readHome(body: unknown): Home | undefined {
  if (!isRecord(body) || !isRecord(body["event"])) {
    return undefined;
  }
  const event = body["event"];
  const standing = readStanding(body["standing"]);
  const upNext = readUpNext(body["upNext"]);
  if (
    !hasEventShape(event) ||
    standing === undefined ||
    upNext === undefined ||
    typeof body["rankingOn"] !== "boolean"
  ) {
    return undefined;
  }
  // An older API sends no rehearsal flag: an ordinary member.
  // An older API sends neither flag: an ordinary member, and no location prompt.
  const read = {
    ...(event as Home["event"]),
    rehearsal: event["rehearsal"] === true,
    locationPrompt: event["locationPrompt"] === true,
  };
  const shopWindow = readShopWindow(body["shopWindow"]);
  return {
    event: read,
    standing,
    upNext,
    shopWindow,
    goal: goalFor(body["goal"], shopWindow),
    win: readWin(body["win"]),
    finale: readFinale(body["finale"]),
    rankingOn: body["rankingOn"],
    helpUnread: readUnread(body["help"]),
    streak: eventStreakOf(body["streak"]),
    reviewDemo: body["reviewDemo"] === true,
    photos: body["photos"] === true,
    photoWall: body["photoWall"] === true,
  };
}

/** Home's help-desk count: a whole number above 0, or 0 for anything else (an older API sends none). */
function readUnread(value: unknown): number {
  const unread = isRecord(value) ? value["unread"] : undefined;
  return typeof unread === "number" && Number.isInteger(unread) && unread > 0 ? unread : 0;
}

export function homeAnswer(answer: AuthedResult): HomeAnswer {
  if (answer.kind === "signed_out" || answer.kind === "network") {
    return { kind: answer.kind };
  }
  if (answer.kind === "error") {
    return { kind: errorKindOf(answer) };
  }
  const home = readHome(answer.body);
  return home === undefined ? { kind: "network" } : { kind: "home", home };
}

/** A refused Home: suspended (T-701), gone (403, 404), or anything else read as a network failure. */
function errorKindOf(
  answer: Readonly<{ status: number; code?: string | undefined }>,
): "unavailable" | "gone" | "network" {
  if (answer.code === "event_unavailable") {
    return "unavailable";
  }
  return answer.status === 403 || answer.status === 404 ? "gone" : "network";
}

/** Reads an event's Home. `keep` receives a good answer's body as the server sent it, for the phone's own copy. */
export async function fetchHome(
  session: Pick<Session, "request">,
  eventId: string,
  keep?: (body: unknown) => void,
): Promise<HomeAnswer> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/events/${encodeURIComponent(eventId)}/home`,
  });
  const home = homeAnswer(answer);
  if (home.kind === "home" && answer.kind === "ok") keep?.(answer.body);
  return home;
}

/**
 * A ranking row: public profile details only (FR-604); `avatar` may be one this app does not know (F-282). `score` is null
 * when the event shows places only (FR-1832): the server then sends no score, and nothing here draws one.
 */
export type RankRow = Readonly<{
  rank: number;
  username: string;
  /** The full name, only where the event shows it to every player and this player was told so (FR-1842); else null. */
  fullName: string | null;
  avatar: string;
  equipment?: Equipment;
  score: number | null;
  isMe: boolean;
  /**
   * A player the reader blocked (FR-1415, T-705): the place and score stay, the server sends no name, face or
   * equipment; `username` and `avatar` are empty and the row reads "Hidden name" and opens nothing.
   */
  hidden: boolean;
  /**
   * The player's Questify level, beside the name (T-404d, ADR-766); a blocked player's row keeps it. Absent from an older API,
   * and then the row draws no badge.
   */
  level?: number;
}>;

/**
 * `GET /v1/events/{id}/ranking` (T-106): the top rows and the player's own place. `today` says the event has a today's
 * ranking now (T-216); an older API without it has none. `scores` is false when the event shows places only (T-611).
 */
export type Ranking = Readonly<{
  rows: readonly RankRow[];
  me: Readonly<{
    rank: number;
    username: string;
    fullName: string | null;
    avatar: string;
    equipment?: Equipment;
    score: number | null;
    /**
     * The score of the player directly before, for a place the rows do not reach. Null where the event shows places only;
     * absent while the server does not send it.
     */
    nextScore?: number | null;
    level?: number;
  }> | null;
  total: number;
  today: boolean;
  scores: boolean;
  /** How the event names players: `username` unless it shows full names to every player (FR-1842). */
  names: NameDisplay;
}>;

/** The whole event's ranking, or today's points only (FR-610). */
export type RankingScope = "event" | "today";

/**
 * `off` hides the ranking (404 `ranking_off`); any other 403 or 404 is `gone`, the server's word that this is no longer
 * the player's event; anything else that fails is `network`.
 */
export type RankingAnswer =
  | Readonly<{ kind: "ranking"; ranking: Ranking }>
  | Readonly<{ kind: "off" }>
  | Readonly<{ kind: "today_off" }>
  | Readonly<{ kind: "gone" }>
  | Readonly<{ kind: "network" }>
  | Readonly<{ kind: "signed_out" }>;

/** A score is a number, or left out by the server on an event that shows places only. */
const isScore = (value: unknown): boolean => value === undefined || typeof value === "number";

/** How the event names players in an answer: `username` for anything but a known display (an older server sends none). */
const namesOf = (value: unknown): NameDisplay => (isNameDisplay(value) ? value : "username");

const isRow = (value: unknown): value is RankRow =>
  isRecord(value) &&
  typeof value["rank"] === "number" &&
  (value["hidden"] === true ||
    (typeof value["username"] === "string" && typeof value["avatar"] === "string")) &&
  isScore(value["score"]) &&
  typeof value["isMe"] === "boolean";

/** The level of a row when the answer holds a whole level from 1 up, else nothing (an older API sends none). */
const levelField = (value: unknown): { level?: number } =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 ? { level: value } : {};

/** A row as drawn: a hidden row keeps its place, score and level and nothing else of the player. */
function rowOf(row: RankRow, scores: boolean): RankRow {
  const score = scoreOf(row.score, scores);
  const { level, ...rest } = row;
  if (row.hidden === true) {
    return {
      rank: row.rank,
      username: "",
      fullName: null,
      avatar: "",
      score,
      isMe: false,
      hidden: true,
      ...levelField(level),
    };
  }
  return {
    ...rest,
    fullName: fullNameOf(row.fullName),
    score,
    hidden: false,
    ...(row.equipment === undefined ? {} : { equipment: equipmentOf(row.equipment) }),
    ...levelField(level),
  };
}

/** The player's own place as drawn: the names and score by the same rules as a row's. */
function meOf(me: Record<string, unknown>, scores: boolean): NonNullable<Ranking["me"]> {
  const { level, ...rest } = me;
  return {
    ...(rest as NonNullable<Ranking["me"]>),
    fullName: fullNameOf(me["fullName"]),
    score: scoreOf(me["score"], scores),
    ...(me["nextScore"] === undefined ? {} : { nextScore: scoreOf(me["nextScore"], scores) }),
    ...(me["equipment"] === undefined ? {} : { equipment: equipmentOf(me["equipment"]) }),
    ...levelField(level),
  };
}

/** The score to draw: only when the answer says scores are shown and this row carries one. */
const scoreOf = (value: unknown, scoresShown: boolean): number | null =>
  scoresShown && typeof value === "number" ? value : null;

/** The player's own place in an answer: nothing (null), or a place with its rank, names and an optional score. */
const isMe = (me: unknown): boolean =>
  me === null ||
  (isRecord(me) &&
    typeof me["rank"] === "number" &&
    typeof me["username"] === "string" &&
    typeof me["avatar"] === "string" &&
    isScore(me["score"]));

export function readRanking(body: unknown): Ranking | undefined {
  if (!isRecord(body) || !Array.isArray(body["rows"]) || typeof body["total"] !== "number") {
    return undefined;
  }
  const me = body["me"];
  if (!isMe(me) || !body["rows"].every(isRow)) {
    return undefined;
  }
  // An answer without the flag comes from an API that always sent scores; only an explicit false hides them.
  const scores = body["scores"] !== false;
  return {
    rows: body["rows"].map((row) => rowOf(row, scores)),
    me: me === null ? null : meOf(me as Record<string, unknown>, scores),
    total: body["total"],
    today: body["today"] === true,
    scores,
    names: namesOf(body["names"]),
  };
}

function rankingRefusal(code: string, status: number): RankingAnswer {
  // The same status means two things here: the ranking switched off, or not this player's event.
  if (code === "ranking_off") {
    return { kind: "off" };
  }
  if (code === "today_ranking_off") {
    return { kind: "today_off" };
  }
  return { kind: status === 403 || status === 404 ? "gone" : "network" };
}

export function rankingAnswer(answer: AuthedResult): RankingAnswer {
  if (answer.kind === "signed_out" || answer.kind === "network") {
    return { kind: answer.kind };
  }
  if (answer.kind === "error") {
    return rankingRefusal(answer.code, answer.status);
  }
  const ranking = readRanking(answer.body);
  return ranking === undefined ? { kind: "network" } : { kind: "ranking", ranking };
}

export async function fetchRanking(
  session: Pick<Session, "request">,
  eventId: string,
  scope: RankingScope = "event",
): Promise<RankingAnswer> {
  const query = scope === "today" ? "?scope=today" : "";
  const answer = rankingAnswer(
    await session.request({
      method: "GET",
      path: `/v1/events/${encodeURIComponent(eventId)}/ranking${query}`,
    }),
  );
  // A quest that pays answers with the place in the whole event: today's place is another number.
  if (answer.kind === "ranking" && scope === "event") {
    noteRank(eventId, answer.ranking.me?.rank ?? null);
  }
  return answer;
}
