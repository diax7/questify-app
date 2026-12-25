import {
  ENGINE_VERSIONS,
  gameTarget,
  isGameName,
  type GameImages,
  type GameName,
  type GameTarget,
} from "@questify/shared";
import type { AuthedResult, Session } from "#src/api/session.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import { failureOf } from "#src/event/plays.ts";
import {
  completionAnswer,
  paidExtrasOf,
  type CompletionAnswer,
  type PaidExtras,
} from "#src/event/quests-api.ts";
import { drawable, limitOf } from "#src/games/round.ts";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const numberOrNull = (value: unknown): number | null => (typeof value === "number" ? value : null);
const stringOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** The server's clock against the phone's: what to add to `Date.now()` to read the server's time (ADR-213). */
export const clockOffset = (serverNow: string, receivedAt: number): number =>
  Date.parse(serverNow) - receivedAt;

/** A game quest's state for its sheet (`GET /v1/quests/{id}/game`). */
export type GameSheet = Readonly<{
  game: GameName;
  level: string;
  target: GameTarget;
  attempts: number | null;
  used: number;
  attemptsLeft: number | null;
  passed: boolean;
  done: boolean;
  retryAt: string | null;
  /** The organizer's art (T-305b), read through the event's image door; absent for the default art. */
  images?: GameImages;
}>;

/**
 * The sheet, or "update" for a game this build cannot draw: one added after it, or at an engine version it lacks
 * (CTO 3). The sheet then shows the update line and no Play, never "failed", so every build meets later games well.
 */
export function gameSheetOf(body: unknown): GameSheet | "update" | undefined {
  if (!isRecord(body) || typeof body["game"] !== "string") return undefined;
  const game = body["game"];
  const engineVersion = typeof body["engineVersion"] === "number" ? body["engineVersion"] : 1;
  if (!isGameName(game) || !drawable(game, engineVersion)) {
    return "update";
  }
  return sheetFields(body, game);
}

const ids = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((id) => typeof id === "string") ? value : undefined;

/** The art a sheet carries, each field only when it is the right shape; an older API sends none. */
function imagesOf(value: unknown): { images?: GameImages } {
  if (!isRecord(value)) return {};
  const faces = ids(value["faces"]);
  const items = ids(value["items"]);
  const picture = typeof value["picture"] === "string" ? value["picture"] : undefined;
  const images: GameImages = {
    ...(faces === undefined ? {} : { faces }),
    ...(items === undefined ? {} : { items }),
    ...(picture === undefined ? {} : { picture }),
  };
  return Object.keys(images).length === 0 ? {} : { images };
}

function sheetFields(body: Record<string, unknown>, game: GameName): GameSheet {
  return {
    game,
    level: String(body["level"]),
    target: isRecord(body["target"])
      ? (body["target"] as GameTarget)
      : gameTarget(game, body["params"]),
    attempts: numberOrNull(body["attempts"]),
    used: typeof body["used"] === "number" ? body["used"] : 0,
    attemptsLeft: numberOrNull(body["attemptsLeft"]),
    passed: body["passed"] === true,
    done: body["done"] === true,
    retryAt: stringOrNull(body["retryAt"]),
    ...imagesOf(body["images"]),
  };
}

export async function fetchGameSheet(
  session: Pick<Session, "request">,
  questId: string,
): Promise<GameSheet | "update" | undefined> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/quests/${encodeURIComponent(questId)}/game`,
  });
  return answer.kind === "ok" ? gameSheetOf(answer.body) : undefined;
}

/** A round the server issued (ADR-212): everything the board is drawn from, and the window for its result. */
export type IssuedRound = Readonly<{
  questId: string;
  roundId: string;
  game: GameName;
  level: string;
  seed: number;
  params: unknown;
  engineVersion: number;
  deadlineAt: string;
  offsetMs: number;
}>;

/** A round on its way to the board, with the sheet it was started from: the organizer's art, and the attempts in all. */
export type OpenRound = IssuedRound & Readonly<{ sheet: GameSheet }>;

/** Why a game cannot be played now, whether its sheet knows it or the server says so when a round is asked for. */
export type NotNow =
  | Readonly<{ kind: "passed" | "already_played" | "no_attempts" }>
  | Readonly<{ kind: "cooldown"; retryAt: string }>
  /** A game this build cannot draw. */
  | Readonly<{ kind: "update" }>;

/** A round, or why none was issued: the game's own reasons, or one any quest can have. */
export type RoundAnswer =
  | Readonly<{ kind: "round"; round: IssuedRound }>
  | NotNow
  | Exclude<CompletionAnswer, { kind: "completed" }>;

function issuedRoundAnswer(body: unknown, questId: string, receivedAt: number): RoundAnswer {
  const fields = isRecord(body) ? body : {};
  return isGameName(fields["game"]) &&
    typeof fields["roundId"] === "string" &&
    typeof fields["seed"] === "number" &&
    typeof fields["engineVersion"] === "number" &&
    typeof fields["deadlineAt"] === "string" &&
    typeof fields["serverNow"] === "string"
    ? {
        kind: "round",
        round: {
          questId,
          roundId: fields["roundId"],
          game: fields["game"],
          level: String(fields["level"]),
          seed: fields["seed"],
          params: fields["params"],
          engineVersion: fields["engineVersion"],
          deadlineAt: fields["deadlineAt"],
          offsetMs: clockOffset(fields["serverNow"], receivedAt),
        },
      }
    : { kind: "failed" };
}

function gameRefusalOf(answer: AuthedResult): RoundAnswer | undefined {
  if (answer.kind !== "error") return undefined;
  if (answer.code === "update_required") return { kind: "update" };
  if (answer.code !== "game_refused") return undefined;
  const retryAt = stringOrNull(answer.details["retryAt"]);
  switch (answer.details["reason"]) {
    case "attempts_used":
      return { kind: "no_attempts" };
    case "cooldown":
      return retryAt === null ? { kind: "failed" } : { kind: "cooldown", retryAt };
    default:
      return { kind: "failed" };
  }
}

export function roundAnswerOf(
  answer: AuthedResult,
  questId: string,
  receivedAt: number,
): RoundAnswer {
  if (answer.kind === "ok") {
    return issuedRoundAnswer(answer.body, questId, receivedAt);
  }
  const refusal = gameRefusalOf(answer);
  if (refusal !== undefined) {
    return refusal;
  }
  const parsed = completionAnswer(answer);
  return parsed.kind === "completed" ? { kind: "failed" } : parsed;
}

/** Asks for a round of a game quest (an attempt is used), naming the engine version this build draws each game with. */
export async function startGameRound(
  session: Pick<Session, "request">,
  questId: string,
  key: string,
  now: () => number = Date.now,
): Promise<RoundAnswer> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/quests/${encodeURIComponent(questId)}/game-rounds`,
    body: { engineVersions: ENGINE_VERSIONS },
    headers: { "idempotency-key": key },
  });
  return roundAnswerOf(answer, questId, now());
}

/** What a result's answer says (FR-217, FR-218, FR-1809). */
export type ResultAnswer =
  | (PaidExtras & Readonly<{ kind: "passed"; result: unknown; points: number }>)
  | Readonly<{ kind: "done" }>
  /** Played below the target. The last try can still have finished its stage, whose bonus comes with it. */
  | (PaidExtras &
      Readonly<{
        kind: "short";
        result: unknown;
        target: GameTarget;
        attemptsLeft: number | null;
        /** The quest is over for this player: no try is left, and no other round is still being played. */
        closed: boolean;
      }>)
  /** The replay refused the round; it counted as played. The reason is never sent. */
  | Readonly<{ kind: "refused" }>
  /** The round's window ended, or it was closed meanwhile: it counted as played. */
  | Readonly<{ kind: "expired" }>
  /**
   * Nobody has counted it. The server holds the round open until its window ends (ADR-849), whatever stood in the way: a
   * lost connection, a pause, a goal of the community, a membership that rests. So the same result goes out again (Q-180).
   */
  | Readonly<{ kind: "waits"; why: Refused }>;

/** An answer this app cannot read. */
const UNREAD: ResultAnswer = { kind: "waits", why: { kind: "failed" } };

function sentOf(body: Record<string, unknown>): ResultAnswer {
  switch (body["verdict"]) {
    case "passed":
      return {
        kind: "passed",
        result: body["result"],
        points: typeof body["points"] === "number" ? body["points"] : 0,
        ...paidExtrasOf(body),
      };
    case "done":
      return { kind: "done" };
    case "short":
      return isRecord(body["target"])
        ? {
            kind: "short",
            result: body["result"],
            target: body["target"] as GameTarget,
            attemptsLeft: numberOrNull(body["attemptsLeft"]),
            closed: body["closed"] === true,
            ...paidExtrasOf(body),
          }
        : UNREAD;
    default:
      return UNREAD;
  }
}

/** Why a result has not been counted. A membership that rests has no words of the app's, so the server's own say it. */
function whyItWaits(answer: AuthedResult): Refused {
  if (answer.kind === "error" && answer.code === "enrollment_inactive") return failureOf(answer);
  const read = completionAnswer(answer);
  return read.kind === "completed" ? { kind: "failed" } : read;
}

export function resultAnswerOf(answer: AuthedResult): ResultAnswer {
  if (answer.kind === "ok") return isRecord(answer.body) ? sentOf(answer.body) : UNREAD;
  if (answer.kind === "error") {
    if (answer.code === "game_refused")
      return { kind: answer.status === 422 ? "refused" : "expired" };
    // The server does not know this round any more.
    if (answer.status === 404) return { kind: "expired" };
  }
  return { kind: "waits", why: whyItWaits(answer) };
}

/**
 * Whether a round that nobody won has ended the quest. A short one says so; after any other only the server knows how
 * many tries are left. A round the phone gave up can stand there as open for a while, but nobody plays it any more.
 */
export async function wasLast(
  session: Pick<Session, "request">,
  questId: string,
  end: ResultAnswer,
): Promise<boolean> {
  if (end.kind === "short") return end.closed;
  if (end.kind !== "refused" && end.kind !== "expired") return false;
  const sheet = await fetchGameSheet(session, questId);
  return sheet !== undefined && sheet !== "update" && !sheet.passed && sheet.attemptsLeft === 0;
}

/** A finished round's result as the app keeps it until it is counted, on the phone too (ADR-881). */
export type PendingResult = Readonly<{
  eventId: string;
  questId: string;
  roundId: string;
  key: string;
  inputs: readonly unknown[];
  claimed: unknown;
  deadlineAt: string;
  offsetMs: number;
}>;

/** The result of a finished round under its own idempotency key, which it keeps however often it is sent. */
export function pendingResultOf(
  round: IssuedRound,
  done: Readonly<{ inputs: readonly unknown[]; claimed: unknown }>,
  eventId: string,
  key: string,
): PendingResult {
  return {
    eventId,
    questId: round.questId,
    roundId: round.roundId,
    key,
    inputs: done.inputs,
    claimed: done.claimed,
    deadlineAt: round.deadlineAt,
    offsetMs: round.offsetMs,
  };
}

export async function sendGameResult(
  session: Pick<Session, "request">,
  pending: PendingResult,
): Promise<ResultAnswer> {
  return resultAnswerOf(
    await session.request({
      method: "POST",
      path: `/v1/game-rounds/${encodeURIComponent(pending.roundId)}/result`,
      body: { inputs: pending.inputs, claimed: pending.claimed },
      headers: { "idempotency-key": pending.key },
    }),
  );
}

/** Whether a round's result window is still open, read on the server's clock (FR-1809). */
export const windowOpen = (
  round: Pick<PendingResult, "deadlineAt" | "offsetMs">,
  now: number,
): boolean => now + round.offsetMs < Date.parse(round.deadlineAt);

/** The rounds issued and not begun yet, in memory only: a closed app loses them, and they count as played (Q-177). */
export const issuedRounds = new Map<string, OpenRound>();

/**
 * The round of a quest that was issued and never begun, because somebody went back before the start. Its attempt is used
 * already, so Play opens this one, for as long as all of its time still fits in its window.
 */
export const unplayedRound = (questId: string, now: number): OpenRound | undefined =>
  [...issuedRounds.values()].find(
    (round) => round.questId === questId && windowOpen(round, now + limitOf(round) * 1000),
  );

/** What the quest's page offers (FR-1807): Play, or why not. `now` is the server's time. */
export function sheetAction(sheet: GameSheet, now: number): Readonly<{ kind: "play" }> | NotNow {
  if (sheet.passed) return { kind: "passed" };
  if (sheet.attemptsLeft === 0)
    return { kind: sheet.attempts === 1 ? "already_played" : "no_attempts" };
  return sheet.retryAt !== null && Date.parse(sheet.retryAt) > now
    ? { kind: "cooldown", retryAt: sheet.retryAt }
    : { kind: "play" };
}
