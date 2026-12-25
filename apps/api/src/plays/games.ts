import type { Pool, PoolClient } from "pg";
import {
  ENGINE_VERSIONS,
  gameTarget,
  isGameName,
  judgeRound,
  lastInputMs,
  type GameImages,
  type GameName,
  type GameTarget,
  type Judgement,
  type StreakBonus,
} from "@questify/shared";
import type { AuthKeys } from "#src/auth/keys";
import type { Caller } from "#src/auth/sign-in";
import { BUCKETS } from "#src/auth/throttle";
import {
  boostApplied,
  bonusPaid,
  itemGiven,
  lastTryBonus,
  levelReached,
  type Boosted,
  type Bonus,
  type ItemGiven,
  type LevelUp,
} from "#src/completions/complete";
import { heldBack, type PlayerLimit } from "#src/plays/limits";
import { run, type Done, type PlayDeps } from "#src/plays/run";
import { sweep, type SweepRun } from "#src/db/sweep";
import { firstBonusPaid, type OwnFirstBonus } from "#src/quests/first-bonus";
import { streakBonusPaid } from "#src/streaks/streaks";

export type GameDeps = PlayDeps & Readonly<{ keys: Pick<AuthKeys, "playerKey"> }>;

/** Rounds issued and results sent per player (T-305): far above any honest play, well below a script's. */
export const GAME_LIMITS = {
  roundsPerPlayer: { max: 30, windowSeconds: 600 },
  resultsPerPlayer: { max: 20, windowSeconds: 600 },
} as const;

const ROUND_LIMIT: PlayerLimit = { bucket: BUCKETS.gameRound, ...GAME_LIMITS.roundsPerPlayer };
const RESULT_LIMIT: PlayerLimit = { bucket: BUCKETS.gameResult, ...GAME_LIMITS.resultsPerPlayer };

export type GameOutcome<T> =
  | Done<T>
  | Readonly<{ kind: "too_many_attempts"; retryAfterSeconds: number }>
  /** The app's engine for the game is older than the server's: nothing was issued (ADR-212). */
  | Readonly<{ kind: "update_required" }>
  /** The replay or the clock refused the round: it counted as played, and the reason stays with the organizer. */
  | Readonly<{ kind: "impossible"; attemptsLeft: number | null }>;

/** A round the app plays: everything the board is drawn from, frozen by the database. */
export type IssuedRound = Readonly<{
  roundId: string;
  game: GameName;
  level: string;
  seed: number;
  params: unknown;
  points: number;
  engineVersion: number;
  issuedAt: string;
  deadlineAt: string;
  serverNow: string;
  attemptsLeft: number | null;
  replayed: boolean;
}>;

/** The quest sheet's game state (member_game). */
export type GameView = Readonly<{
  game: GameName;
  level: string;
  params: unknown;
  target: GameTarget;
  /** The engine version a round issued now is played with: an app without it shows the update line (T-305c). */
  engineVersion: number;
  attempts: number | null;
  cooldownMinutes: number | null;
  used: number;
  attemptsLeft: number | null;
  passed: boolean;
  done: boolean;
  retryAt: string | null;
  open: Readonly<{ roundId: string; deadlineAt: string }> | null;
  last: Readonly<{ verdict: string; result: unknown }> | null;
  serverNow: string;
  /** The organizer's art (T-305b), read through the event's image door; absent for the default art. */
  images?: GameImages;
}>;

/** A counted result: passed (paid now), done (passed, the quest already completed) or short, with the target. */
export type GameResult = Readonly<{
  verdict: "passed" | "short" | "done";
  result: unknown;
  target: GameTarget;
  attemptsLeft: number | null;
  /** The quest is over for this player: it was passed, or this was the last try. */
  closed: boolean;
  completionId: string | null;
  points: number;
  score: number;
  balance: number;
  replayed: boolean;
  levelUp: LevelUp | null;
  /** What the quest's stage paid when this round finished it, also a last try that fell short. */
  bonus: Bonus | null;
  item: ItemGiven | null;
  /** The boost that doubled this round's pay (T-307), or null. */
  boost: Boosted | null;
  /** The first-N bonus this round's pay earned, or missed when `place` is null (T-313). */
  firstBonus: OwnFirstBonus | null;
  /** The event streak bonus this round's pay paid with its streak day (T-405), or null; the same on a replay. */
  streakBonus: StreakBonus | null;
}>;

const iso = (value: Date | null): string | null => (value === null ? null : value.toISOString());

type ViewRow = Readonly<{
  game: string;
  level: string;
  params: unknown;
  attempts: number | null;
  cooldown_minutes: number | null;
  used: number;
  attempts_left: number | null;
  passed: boolean;
  done: boolean;
  retry_at: Date | null;
  open_round: string | null;
  open_deadline: Date | null;
  last_verdict: string | null;
  last_result: unknown;
  server_now: Date;
}>;

const gameOf = (value: string): GameName => {
  if (!isGameName(value)) {
    throw new Error(`The database named a game this build cannot play: ${value}`);
  }
  return value;
};

function viewOf(row: ViewRow): GameView {
  const game = gameOf(row.game);
  return {
    game,
    level: row.level,
    params: row.params,
    target: gameTarget(game, row.params),
    engineVersion: ENGINE_VERSIONS[game],
    attempts: row.attempts,
    cooldownMinutes: row.cooldown_minutes,
    used: row.used,
    attemptsLeft: row.attempts_left,
    passed: row.passed,
    done: row.done,
    retryAt: iso(row.retry_at),
    open:
      row.open_round === null || row.open_deadline === null
        ? null
        : { roundId: row.open_round, deadlineAt: row.open_deadline.toISOString() },
    last: row.last_verdict === null ? null : { verdict: row.last_verdict, result: row.last_result },
    serverNow: row.server_now.toISOString(),
  };
}

/** The player's game quest for its sheet; not found unless they are a member of its event. */
export function readGame(
  deps: PlayDeps,
  playerId: string,
  questId: string,
): Promise<Done<GameView>> {
  return run(deps, { playerId }, async (client) => {
    const { rows } = await client.query<ViewRow>("SELECT * FROM member_game($1)", [questId]);
    const view = viewOf(rows[0] as ViewRow);
    const art = await client.query<{ images: { images?: GameImages } | null }>(
      "SELECT member_quest_images($1) AS images",
      [questId],
    );
    const images = art.rows[0]?.images?.images;
    return images === undefined || Object.keys(images).length === 0 ? view : { ...view, images };
  });
}

type RoundRow = Readonly<{
  round_id: string;
  game: string;
  level: string;
  seed: number;
  params: unknown;
  points: number;
  engine_version: number;
  issued_at: Date;
  deadline_at: Date;
  server_now: Date;
  attempts_left: number | null;
  replayed: boolean;
}>;

const issuedOf = (row: RoundRow): IssuedRound => ({
  roundId: row.round_id,
  game: gameOf(row.game),
  level: row.level,
  seed: row.seed,
  params: row.params,
  points: row.points,
  engineVersion: row.engine_version,
  issuedAt: row.issued_at.toISOString(),
  deadlineAt: row.deadline_at.toISOString(),
  serverNow: row.server_now.toISOString(),
  attemptsLeft: row.attempts_left,
  replayed: row.replayed,
});

export type StartRequest = Readonly<{
  playerId: string;
  questId: string;
  idempotencyKey: string;
  deviceId: string | undefined;
  /** The engine version the app carries for each game; a game it does not name is version 0. */
  engineVersions: Readonly<Record<string, number>>;
}>;

/** The server's engine version for the quest's game, or that the app must update first (no attempt used). */
async function engineCheck(
  client: PoolClient,
  request: StartRequest,
): Promise<number | "update_required"> {
  const { rows } = await client.query<{ game: string }>("SELECT game FROM member_game($1)", [
    request.questId,
  ]);
  const game = gameOf(rows[0]?.game ?? "");
  const server = ENGINE_VERSIONS[game];
  return (request.engineVersions[game] ?? 0) < server ? "update_required" : server;
}

/** Issues the round with the server's engine version for its game. */
async function issue(
  client: PoolClient,
  request: StartRequest,
  server: number,
): Promise<IssuedRound> {
  const { rows } = await client.query<RoundRow>("SELECT * FROM start_game_round($1, $2, $3, $4)", [
    request.questId,
    request.idempotencyKey,
    request.deviceId ?? null,
    server,
  ]);
  return issuedOf(rows[0] as RoundRow);
}

/**
 * Starts a round of a game quest (ADR-212, ADR-213): refused past the per-player limit, for an app whose engine is too old
 * (426, no attempt used), or as `start_game_round` refuses: QF403 `feature_off` while the event's switch or the platform,
 * as the event's organizer sees it, is off (`games_on`, ADR-541).
 */
export async function startRound(
  deps: GameDeps,
  request: StartRequest,
): Promise<GameOutcome<IssuedRound>> {
  const engine = await run(deps, { playerId: request.playerId }, (client) =>
    engineCheck(client, request),
  );
  if (engine.kind !== "done") {
    return engine;
  }
  const server = engine.value;
  if (server === "update_required") {
    return { kind: "update_required" };
  }
  const wait = await heldBack(deps, request.playerId, ROUND_LIMIT, true);
  if (wait !== undefined) {
    return { kind: "too_many_attempts", retryAfterSeconds: wait };
  }
  return run(deps, { playerId: request.playerId }, (client) => issue(client, request, server));
}

type ReplayRow = Readonly<{ game: string; seed: number; params: unknown; engine_version: number }>;

type FinishRow = Readonly<{
  verdict: "passed" | "short" | "refused" | "done";
  completion_id: string | null;
  points: string | null;
  score: string;
  balance: string;
  attempts_left: number | null;
  replayed: boolean;
  result: unknown;
  reason: string | null;
  /** The quest is over for the player: passed, or no try left and no round open (migration 0257). */
  closed: boolean;
}>;

export type ResultRequest = Readonly<{
  playerId: string;
  roundId: string;
  idempotencyKey: string;
  inputs: unknown;
  claimed: unknown;
}>;

/** The verdict as finish_game_round takes it: a refusal carries its reason and no result. */
function verdictArgs(judgement: Judgement): [string, string | null, string | null, boolean] {
  return judgement.verdict === "refused"
    ? ["refused", null, judgement.reason, false]
    : [judgement.verdict, JSON.stringify(judgement.result), null, judgement.unlikely];
}

/** The longest last-input time the database's integer takes; anything longer fails the clock check anyway. */
const MAX_INPUT_MS = 2_147_483_647;

/** What a first pass's payment brought besides points; all null when the round paid nothing. */
type PaidExtras = Pick<
  GameResult,
  "levelUp" | "bonus" | "item" | "boost" | "firstBonus" | "streakBonus"
>;

const NO_EXTRAS: PaidExtras = {
  levelUp: null,
  bonus: null,
  item: null,
  boost: null,
  firstBonus: null,
  streakBonus: null,
};

async function extrasOf(client: PoolClient, paid: string | null): Promise<PaidExtras> {
  if (paid === null) {
    return NO_EXTRAS;
  }
  return {
    levelUp: await levelReached(client, paid),
    bonus: await bonusPaid(client, paid),
    item: await itemGiven(client, paid),
    boost: await boostApplied(client, paid),
    firstBonus: await firstBonusPaid(client, paid),
    streakBonus: await streakBonusPaid(client, paid),
  };
}

/** The round as the database closed it: its verdict and reason (for the log) and the answer (or the refusal). */
type Finished = Readonly<{ verdict: string; reason: string | null; answer: GameResult | Refused }>;

async function finishOf(
  client: PoolClient,
  request: ResultRequest,
  judgement: Judgement,
  target: GameTarget,
): Promise<Finished> {
  const [verdict, result, reason, unlikely] = verdictArgs(judgement);
  const { rows } = await client.query<FinishRow>(
    "SELECT * FROM finish_game_round($1, $2, $3, $4, $5, $6, $7)",
    [
      request.roundId,
      request.idempotencyKey,
      verdict,
      result,
      reason,
      unlikely,
      Math.min(lastInputMs(request.inputs), MAX_INPUT_MS),
    ],
  );
  const row = rows[0] as FinishRow;
  if (row.verdict === "refused") {
    return { verdict: row.verdict, reason: row.reason, answer: { impossible: row.attempts_left } };
  }
  const lastTry = row.verdict === "short" && row.closed;
  const answer: GameResult = {
    verdict: row.verdict,
    result: row.result,
    target,
    attemptsLeft: row.attempts_left,
    closed: row.closed,
    completionId: row.completion_id,
    points: Number(row.points ?? 0),
    score: Number(row.score),
    balance: Number(row.balance),
    replayed: row.replayed,
    ...(await extrasOf(client, row.completion_id)),
    ...(lastTry ? { bonus: await lastTryBonus(client, request.roundId) } : {}),
  };
  return { verdict: row.verdict, reason: row.reason, answer };
}

/** A refused round: it counted as played; the attempts left are the only thing the player is told. */
export type Refused = Readonly<{ impossible: number | null }>;

/** What the log records of a round: the database's own verdict and reason, or the refusal's kind and no reason. */
export function resultLogOf(
  finished: Done<Pick<Finished, "verdict" | "reason">>,
): Readonly<{ verdict: string; reason: string }> {
  return finished.kind === "done"
    ? { verdict: finished.value.verdict, reason: finished.value.reason ?? "" }
    : { verdict: finished.kind, reason: "" };
}

/** The round's outcome: a refused round counted as played (impossible), or the counted result. */
export function resultOutcomeOf(answer: GameResult | Refused): GameOutcome<GameResult> {
  return "impossible" in answer
    ? { kind: "impossible", attemptsLeft: answer.impossible }
    : { kind: "done", value: answer };
}

/**
 * Takes a round's result (ADR-212): reads the frozen round (the caller's own, else not found), replays the phone's
 * inputs on the server with the round's engine version outside any transaction, then hands the verdict to
 * `finish_game_round`, which checks the clock and the window and pays a first pass. A phone's claimed result alone
 * never pays: it only has to match the replay. The refusal's reason is logged for the organizer's trail, never answered.
 */
export async function sendResult(
  deps: GameDeps,
  request: ResultRequest,
  caller: Caller,
): Promise<GameOutcome<GameResult>> {
  const wait = await heldBack(deps, request.playerId, RESULT_LIMIT, true);
  if (wait !== undefined) {
    return { kind: "too_many_attempts", retryAfterSeconds: wait };
  }
  const read = await run(deps, { playerId: request.playerId }, async (client) => {
    const { rows } = await client.query<ReplayRow>("SELECT * FROM game_round_for_replay($1)", [
      request.roundId,
    ]);
    return rows[0];
  });
  if (read.kind !== "done") {
    return read;
  }
  if (read.value === undefined) {
    return { kind: "not_found" };
  }
  const round = read.value;
  const game = gameOf(round.game);
  const judgement = judgeRound(game, round.engine_version, round, request);
  const target = gameTarget(game, round.params);
  const finished = await run(deps, { playerId: request.playerId }, (client) =>
    finishOf(client, request, judgement, target),
  );
  // The database's own verdict and reason: it may turn a pass into `clock`, or answer a replayed key's first result.
  caller.log("game.result", { game, ...resultLogOf(finished) });
  if (finished.kind !== "done") {
    return finished;
  }
  return resultOutcomeOf(finished.value.answer);
}

/**
 * Closes the rounds left open past their window (ADR-213), as the system; a closed last attempt may pay its category
 * bonus. Answers how many it closed.
 */
export const closeDueRounds = (pool: Pool, thisRun: SweepRun): Promise<number> =>
  sweep(
    pool,
    { due: "SELECT due_rounds($1) AS id", settle: "SELECT close_due_round($1) AS outcome" },
    thisRun,
  );
