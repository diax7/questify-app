import {
  POLL_CHOICES,
  POLL_RESULTS,
  TUNING,
  type ComposedConfig,
  type Language,
  type PollChoices,
  type PollResults,
} from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import { communityOf, type CommunityCard } from "#src/event/community.ts";
import { spanText } from "#src/event/countdown.ts";
import { clockOffset } from "#src/event/games.ts";
import {
  liveBoostsOf,
  liveFlashOf,
  type LiveBoost,
  type LiveFlash,
} from "#src/event/flash-boost.ts";
import {
  isChoices,
  isRecord,
  isStrings,
  isText,
  type PlayChoice,
  type PlayText,
} from "#src/event/plays.ts";
import { liveFirstBonusOf, type LiveFirstBonus } from "#src/event/first-bonus.ts";

// ================================================================ the poll (FR-239 to FR-242)

export type PollCounts = Readonly<{
  options: readonly Readonly<{ id: string; votes: number }>[];
  voters: number;
}>;

/** A live poll as `GET /v1/quests/{id}/poll` answers it. */
export type PollView = Readonly<{
  title: PlayText;
  points: number;
  options: readonly PlayChoice[];
  choices: PollChoices;
  results: PollResults;
  closesAt: string;
  closed: boolean;
  mine: readonly string[];
  /** Each option's votes once the poll's policy shows them, else null. */
  counts: PollCounts | null;
  serverNow: string;
}>;

const isCounts = (value: unknown): value is PollCounts =>
  isRecord(value) &&
  typeof value["voters"] === "number" &&
  Array.isArray(value["options"]) &&
  value["options"].every(
    (option) =>
      isRecord(option) && typeof option["id"] === "string" && typeof option["votes"] === "number",
  );

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

type PollHead = Pick<PollView, "title" | "points" | "options" | "choices" | "results">;
type PollState = Pick<PollView, "closesAt" | "closed" | "mine" | "counts" | "serverNow">;

/** What the poll is: its title, points, options and how it is voted and shown. */
const isPollHead = (body: Record<string, unknown>): body is Record<string, unknown> & PollHead =>
  isText(body["title"]) &&
  typeof body["points"] === "number" &&
  isChoices(body["options"]) &&
  oneOf(POLL_CHOICES, body["choices"]) &&
  oneOf(POLL_RESULTS, body["results"]);

/** Where the poll stands: its end, whether it is closed, the player's votes and the counts shown. */
const isPollState = (body: Record<string, unknown>): body is Record<string, unknown> & PollState =>
  typeof body["closesAt"] === "string" &&
  typeof body["closed"] === "boolean" &&
  isStrings(body["mine"]) &&
  (body["counts"] === null || isCounts(body["counts"])) &&
  typeof body["serverNow"] === "string";

export function pollViewOf(body: unknown): PollView | undefined {
  if (!isRecord(body) || !isPollHead(body) || !isPollState(body)) {
    return undefined;
  }
  return {
    title: body.title,
    points: body.points,
    options: body.options,
    choices: body.choices,
    results: body.results,
    closesAt: body.closesAt,
    closed: body.closed,
    mine: body.mine,
    counts: body.counts,
    serverNow: body.serverNow,
  };
}

/**
 * The poll, `not_live` when the quest is a plain vote (404), `off` while the organizer has live polls switched off
 * (403 `feature_off`, T-602c), or undefined when it could not be read.
 */
export async function fetchPoll(
  session: Pick<Session, "request">,
  questId: string,
): Promise<PollView | "not_live" | "off" | undefined> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/quests/${encodeURIComponent(questId)}/poll`,
  });
  if (answer.kind === "error" && answer.status === 404) {
    return "not_live";
  }
  if (answer.kind === "error" && answer.code === "feature_off") {
    return "off";
  }
  return answer.kind === "ok" ? pollViewOf(answer.body) : undefined;
}

/**
 * A choice made on the sheet: one option replaces the last; several toggle. They stand in one order however they were
 * ticked, so the same choices are the same vote when it has to be sent again.
 */
export function toggleChoice(
  chosen: readonly string[],
  id: string,
  choices: PollChoices,
): readonly string[] {
  if (choices === "one") {
    return [id];
  }
  return chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id].sort();
}

/** Each option's share of the voters, as a whole percent: with several choices they can add up past 100 (CTO 8). */
export function sharesOf(counts: PollCounts): readonly Readonly<{ id: string; percent: number }>[] {
  return counts.options.map((option) => ({
    id: option.id,
    percent: counts.voters === 0 ? 0 : Math.round((option.votes * 100) / counts.voters),
  }));
}

/** A countdown as `m:ss`, or `h:mm:ss` from an hour; Western digits in both languages (ADR-018). */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** The last ten minutes of a poll are counted by the second: only then does a second matter to anybody. */
export const countsDown = (seconds: number): boolean => seconds < 600;

/** How long a poll is still open: "9:41" at the end, before that "21 hours", «ساعتين». */
export const pollSpan = (seconds: number, language: Language): string =>
  (countsDown(seconds) ? null : spanText(seconds * 1000, language)) ?? clockText(seconds);

// ================================================================ what is live (ADR-221)

export type LiveState = Readonly<{
  polls: readonly Readonly<{ questId: string; closesAt: string }>[];
  closed: readonly Readonly<{ questId: string }>[];
  /** The community goal to show (T-306b), or null. */
  community: CommunityCard | null;
  /** Flash quests just launched or started (T-307): one-time cards; none from an older API. */
  flash: readonly LiveFlash[];
  /** Boosts just started on categories the player sees (T-307): one-time cards; none from an older API. */
  boosts: readonly LiveBoost[];
  /** What is left of the first-N bonuses the player may still earn (T-313); none from an older API. */
  firstBonus: readonly LiveFirstBonus[];
  /** The cheers moment live now (T-509): the end, or null; none from an older API. */
  cheers: Readonly<{ endsAt: string }> | null;
  /** What to add to the phone's clock to read the server's (ADR-213), from the last read; 0 until one names the time. */
  clockOffsetMs: number;
}>;

export const NOTHING_LIVE: LiveState = {
  polls: [],
  closed: [],
  community: null,
  flash: [],
  boosts: [],
  firstBonus: [],
  cheers: null,
  clockOffsetMs: 0,
};

export function liveStateOf(body: unknown): LiveState | undefined {
  if (!isRecord(body) || !Array.isArray(body["polls"]) || !Array.isArray(body["closed"])) {
    return undefined;
  }
  const polls = body["polls"].filter(
    (poll): poll is { questId: string; closesAt: string } =>
      isRecord(poll) && typeof poll["questId"] === "string" && typeof poll["closesAt"] === "string",
  );
  const closed = body["closed"].filter(
    (poll): poll is { questId: string } => isRecord(poll) && typeof poll["questId"] === "string",
  );
  return {
    polls: polls.map((poll) => ({ questId: poll.questId, closesAt: poll.closesAt })),
    closed: closed.map((poll) => ({ questId: poll.questId })),
    community: communityOf(body["community"]),
    flash: liveFlashOf(body["flash"]),
    boosts: liveBoostsOf(body["boosts"]),
    firstBonus: liveFirstBonusOf(body["firstBonus"]),
    cheers: liveCheersOf(body["cheers"]),
    clockOffsetMs: 0,
  };
}

/**
 * A fresh read with the server's clock measured against the phone's at `receivedAt`. An answer that names no usable
 * time keeps the offset `known` from before, so a skewed phone clock is corrected from the first read that has one.
 */
export function stateWithClock(
  state: LiveState,
  serverNow: string | null,
  known: number,
  receivedAt: number,
): LiveState {
  const named = serverNow !== null && !Number.isNaN(Date.parse(serverNow));
  return { ...state, clockOffsetMs: named ? clockOffset(serverNow, receivedAt) : known };
}

/** The cheers moment in a live answer, or null when none is live or the answer is not one. */
function liveCheersOf(value: unknown): LiveState["cheers"] {
  return isRecord(value) &&
    typeof value["endsAt"] === "string" &&
    !Number.isNaN(Date.parse(value["endsAt"]))
    ? { endsAt: value["endsAt"] }
    : null;
}

/** One read of `GET /v1/events/{id}/live`: the state (or `unchanged` on a 304) with its ETag and the server's clock. */
export type LiveRead =
  | Readonly<{ kind: "state"; state: LiveState; etag: string | null; serverNow: string | null }>
  | Readonly<{ kind: "unchanged"; serverNow: string | null }>
  | Readonly<{ kind: "failed" }>;

export async function fetchLive(
  session: Pick<Session, "request">,
  eventId: string,
  etag: string | null,
): Promise<LiveRead> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/events/${encodeURIComponent(eventId)}/live`,
    ...(etag === null ? {} : { headers: { "if-none-match": etag } }),
  });
  if (answer.kind === "error" && answer.status === 304) {
    return { kind: "unchanged", serverNow: answer.headers.get("server-now") };
  }
  if (answer.kind !== "ok") {
    return { kind: "failed" };
  }
  const state = liveStateOf(answer.body);
  return state === undefined
    ? { kind: "failed" }
    : {
        kind: "state",
        state,
        etag: answer.headers.get("etag"),
        serverNow: answer.headers.get("server-now"),
      };
}

/**
 * Whether a card may come here by itself (ADR-877): on the event's tabs other than Scan. A game, the scanner and the
 * ranking are screens above the tabs, so their route leaves them.
 */
export const cardsMayCome = (segments: readonly string[]): boolean =>
  segments.includes("(tabs)") && segments.at(-1) !== "scan";

const LIVE_POLL = TUNING["livePollSeconds"];
const LIVE_POLL_DEFAULT = LIVE_POLL?.default ?? 10;
const LIVE_POLL_MIN = LIVE_POLL?.min ?? 5;
const LIVE_POLL_MAX = LIVE_POLL?.max ?? 60;

/** The configuration's live poll interval, kept inside its range; the default when it has none. */
export function livePollSecondsOf(config: ComposedConfig | undefined): number {
  const value = config?.tuning["livePollSeconds"];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return LIVE_POLL_DEFAULT;
  }
  return Math.min(LIVE_POLL_MAX, Math.max(LIVE_POLL_MIN, value));
}
