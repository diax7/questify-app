import { EMPTY_EQUIPMENT, isNameDisplay, type Equipment, type NameDisplay } from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { withConnection } from "#src/db/connection";
import { withRequestContext, type RequestContext } from "#src/db/context";
import type { Ranked, RankingStore, Read } from "#src/ranking/store";

export type RankingLog = (
  level: "info" | "warn" | "error",
  fields: Readonly<Record<string, string | number>>,
) => void;

export type RankingDeps = Readonly<{
  pool: Pool;
  /** The Redis copy; without one (development, tests without Redis) every read comes from PostgreSQL. */
  store: RankingStore | undefined;
  log: RankingLog;
}>;

/**
 * Only the username and avatar of another player are ever shown (FR-120), and the full name where the event shows it to
 * every player and the player was told so when they joined (FR-1842, ADR-400): `fullName` is null everywhere else.
 * A player the reader blocked keeps the place and score with `hidden` set and no username, avatar, equipment or full
 * name (FR-1415, T-705): the database masks them. `level` is the player's Questify level, derived from their XP, kept for
 * a hidden row like its place, and never an advantage inside the event (ADR-760, ADR-766).
 */
export type RankingRow = Readonly<{
  rank: number;
  username: string | null;
  fullName: string | null;
  avatar: string | null;
  equipment: Equipment | null;
  hidden: boolean;
  level: number;
  score: number;
  isMe: boolean;
}>;

/**
 * The top 10 and the reader's own place (ADR-052), as they were kept once the event's results are confirmed (FR-606); `me`
 * is null when the reader is not ranked, and its `nextScore` is the points of the player directly before, null for the
 * first. `today` says whether the event has a today's ranking now
 * (multi-day and live, T-216); the route also applies the owner's switch.
 */
export type RankingView = Readonly<{
  rows: readonly RankingRow[];
  me: Readonly<{
    rank: number;
    username: string;
    fullName: string | null;
    avatar: string;
    equipment: Equipment;
    level: number;
    score: number;
    nextScore: number | null;
  }> | null;
  total: number;
  today: boolean;
  /** How the event names players in this answer: `username` unless the event shows full names to every player. */
  names: NameDisplay;
}>;

/** The whole event's ranking, or today's: points earned since the event day started (FR-610, ADR-166). */
export type RankingScope = "event" | "today";

export type Ranking = Readonly<{
  /** Copies the player's place after their completion committed: the rank, or null (none, not shown, Redis failed). */
  afterCompletion: (playerId: string, completionId: string) => Promise<number | null>;
  /**
   * The same, from the entries the completion's own statement read (complete_quest_answer, ADR-671): no PostgreSQL
   * call unless the copy must be rebuilt or the event marked.
   */
  afterAnswer: (entries: CompletionEntries) => Promise<number | null>;
  /** The event's ranking (or today's) as the player sees it; `not_enrolled`; `today_off` when there is no today's. */
  read: (
    eventId: string,
    playerId: string,
    scope?: RankingScope,
  ) => Promise<RankingView | "not_enrolled" | "today_off">;
  /** Rebuilds the events marked for repair, and every live event whose copy is older than the backstop interval. */
  repairDue: () => Promise<void>;
}>;

const TOP = 10;
const CLAIM = 20;
/** How often the backstop rebuilds each live event's copy: a bound on any change whose repair signal was lost. */
const BACKSTOP_MS = 5 * 60 * 1000;

const reasonOf = (error: unknown): string => (error instanceof Error ? error.name : "unknown");

/** One board: the whole event's, or one event day's (`day` as YYYY-MM-DD in the event's calendar). */
type Board = Readonly<{ eventId: string; day: string | undefined }>;

/** Each event day's board is a copy of its own in the same store, so a new day starts from an empty board. */
const keyOf = (board: Board): string =>
  board.day === undefined ? board.eventId : `${board.eventId}/${board.day}`;

const inContext = <T>(
  deps: RankingDeps,
  context: RequestContext,
  work: (client: PoolClient) => Promise<T>,
) => withConnection(deps.pool, (client) => withRequestContext(client, context, () => work(client)));

/** Marks an event for repair, always as the system: the mark must not depend on who noticed the problem. */
async function mark(deps: RankingDeps, eventId: string): Promise<void> {
  try {
    await inContext(deps, {}, (client) =>
      client.query("SELECT mark_ranking_repair($1)", [eventId]),
    );
  } catch (error) {
    deps.log("error", { event: "ranking.mark_failed", reason: reasonOf(error) });
  }
}

function rebuild(deps: RankingDeps, store: RankingStore, board: Board) {
  return store.rebuild(keyOf(board), () =>
    inContext(deps, {}, async (client) => {
      const { rows } = await client.query<{
        enrollment_id: string;
        score: string;
        score_version: string;
        ranked: boolean;
      }>(
        board.day === undefined
          ? "SELECT * FROM ranking_entries($1)"
          : "SELECT * FROM ranking_day_entries($1, $2::date)",
        board.day === undefined ? [board.eventId] : [board.eventId, board.day],
      );
      return rows.map((row) => ({
        enrollmentId: row.enrollment_id,
        score: BigInt(row.score),
        version: BigInt(row.score_version),
        ranked: row.ranked,
      }));
    }),
  );
}

/** A row of a board as the database gives it; the username is null for a player the reader is not shown. */
type ShownRow = Readonly<{
  enrollment_id: string;
  username: string | null;
  avatar: string | null;
  equipment: Equipment | null;
  score: string;
  level: number;
}>;

const rowOf = (row: ShownRow, rank: number, me: Own): BoardView["rows"][number] => ({
  rank,
  enrollmentId: row.enrollment_id,
  username: row.username,
  fullName: null,
  avatar: row.avatar,
  equipment: row.equipment,
  hidden: row.username === null,
  level: row.level,
  score: Number(row.score),
  isMe: row.enrollment_id === me.enrollmentId,
});

/** A place kept with the event's results, with how many there are. */
type KeptRow = ShownRow & Readonly<{ place: number; total: number }>;

/** The places kept with the event's results: the top, the reader's own and the one directly before; none until then. */
async function keptIn(client: PoolClient, eventId: string): Promise<readonly KeptRow[]> {
  const { rows } = await client.query<KeptRow>(
    `SELECT place, enrollment_id, username, avatar, equipment, level, score, total FROM ranking_kept($1, $2)`,
    [eventId, TOP],
  );
  return rows;
}

/** The ranking after the results: the kept places and the points of that moment, whatever has moved since. */
function keptView(kept: readonly KeptRow[], me: Own): BoardView {
  const own = kept.find((row) => row.enrollment_id === me.enrollmentId);
  const ahead = own && kept.find((row) => row.place === own.place - 1);
  return {
    rows: kept.filter((row) => row.place <= TOP).map((row) => rowOf(row, row.place, me)),
    me:
      own === undefined
        ? null
        : meOf({ ...me, score: Number(own.score) }, own.place, ahead?.score ?? null),
    total: kept[0]?.total ?? 0,
  };
}

type Position = Readonly<{ place: number | null; total: number; nextScore: string | null }>;

/** The reader's own place on a board, how many are on it, and the points of the player directly before. */
async function positionIn(client: PoolClient, board: Board): Promise<Position> {
  const { rows } = await client.query<{
    place: string | null;
    total: string;
    next_score: string | null;
  }>(
    board.day === undefined
      ? "SELECT place, total, next_score FROM ranking_position($1)"
      : "SELECT place, total, next_score FROM ranking_day_position($1)",
    [board.eventId],
  );
  // Stryker disable next-line ObjectLiteral,StringLiteral: unreachable: the reader's own active enrollment was found first, so the position always answers one row
  const row = rows[0] ?? { place: null, total: "0", next_score: null };
  return {
    place: row.place === null ? null : Number(row.place),
    total: Number(row.total),
    nextScore: row.next_score,
  };
}

function fromPostgres(
  deps: RankingDeps,
  board: Board,
  playerId: string,
  me: Own,
): Promise<BoardView> {
  const daily = board.day !== undefined;
  return inContext(deps, { playerId }, async (client) => {
    const top = await client.query<ShownRow>(
      daily
        ? "SELECT enrollment_id, username, avatar, equipment, score, level FROM ranking_day_top($1, $2)"
        : "SELECT enrollment_id, username, avatar, equipment, score, level FROM ranking_top($1, $2)",
      [board.eventId, TOP],
    );
    const position = await positionIn(client, board);
    return {
      rows: top.rows.map((row, index) => rowOf(row, index + 1, me)),
      me: meOf(me, position.place, position.nextScore),
      total: position.total,
    };
  });
}

type Named = ReadonlyMap<
  string,
  Readonly<{
    username: string | null;
    avatar: string | null;
    equipment: Equipment | null;
    ranked: boolean;
    level: number;
  }>
>;

/** The rows of the top as the database sees them now, or `not_enrolled` when the reader may no longer look. */
async function rowsOf(
  deps: RankingDeps,
  eventId: string,
  playerId: string,
  top: readonly Ranked[],
): Promise<Named | "not_enrolled"> {
  try {
    return await inContext(deps, { playerId }, async (client) => {
      const { rows } = await client.query<{
        enrollment_id: string;
        username: string | null;
        avatar: string | null;
        equipment: Equipment | null;
        ranked: boolean;
        level: number;
      }>("SELECT * FROM ranking_rows($1, $2)", [eventId, top.map((row) => row.enrollmentId)]);
      return new Map(rows.map((row) => [row.enrollment_id, row]));
    });
  } catch (error) {
    if ((error as { code?: unknown }).code === "QR403") {
      return "not_enrolled";
    }
    throw error;
  }
}

async function fromRedis(
  deps: RankingDeps,
  store: RankingStore,
  asked: Readonly<{ board: Board; playerId: string; me: Own }>,
): Promise<BoardView | "not_enrolled" | undefined> {
  const { board, playerId, me } = asked;
  const { eventId } = board;
  const key = keyOf(board);
  let copy = await store.read(key, TOP, me.enrollmentId);
  if (copy === undefined) {
    await rebuild(deps, store, board);
    copy = await store.read(key, TOP, me.enrollmentId);
  }
  if (copy === undefined) {
    return undefined;
  }
  const named = await rowsOf(deps, eventId, playerId, copy.top);
  if (named === "not_enrolled") {
    // The reader lost their place in the event between two reads: their problem, never the board's.
    return named;
  }
  const stale = copy.top.filter((row) => named.get(row.enrollmentId)?.ranked !== true);
  if (stale.length > 0) {
    // Someone in the copy is no longer ranked: take them out now and answer this time from PostgreSQL.
    for (const row of stale) {
      await store.remove(key, row.enrollmentId, row.version);
    }
    await mark(deps, eventId);
    return undefined;
  }
  return viewOf(copy, named, me);
}

async function ownIn(
  client: PoolClient,
  eventId: string,
  playerId: string,
): Promise<Own | undefined> {
  const { rows } = await client.query<{
    id: string;
    score: string;
    username: string;
    avatar: string;
    equipment: Equipment;
    level: number;
  }>(
    `SELECT e.id, e.score, p.username, p.avatar, c.equipment, l.level FROM enrollment e JOIN player p ON p.id = e.player_id
     CROSS JOIN own_equipment() c CROSS JOIN own_level_only() l(level)
     WHERE e.event_id = $1 AND e.player_id = $2 AND e.status = 'active' AND l.level IS NOT NULL`,
    [eventId, playerId],
  );
  const row = rows[0];
  return row === undefined
    ? undefined
    : {
        enrollmentId: row.id,
        score: Number(row.score),
        username: row.username,
        avatar: row.avatar,
        equipment: row.equipment,
        level: row.level,
      };
}

/** A completion's overall entry, as `ranking_entry_of` answers it (bigints as text). */
export type EntryRow = Readonly<{
  event_id: string;
  enrollment_id: string;
  score: string;
  score_version: string | null;
  ranked: boolean;
  /** Whether the event shows its ranking: while it is off the copy is kept, and the player is not told the place. */
  shown: boolean;
}>;

/** A completion's event-day entry, as `ranking_day_entry_of` answers it, with the day as YYYY-MM-DD. */
export type DayEntryRow = Omit<EntryRow, "shown"> & Readonly<{ day: string }>;

/**
 * The two entries `complete_quest_answer` read for its completion (ADR-671). `failed` when the database could not read
 * them (the completion committed regardless), with the SQLSTATE of the error in `sqlstate`; `entry` and `day` are
 * undefined when there is none.
 */
export type CompletionEntries = Readonly<{
  eventId: string;
  entry: EntryRow | undefined;
  day: DayEntryRow | undefined;
  failed: boolean;
  sqlstate: string | undefined;
}>;

async function placeAfter(
  deps: RankingDeps,
  store: RankingStore,
  entry: EntryRow,
): Promise<number | null> {
  // Stryker disable next-line ConditionalExpression: equivalent: a null version means no points, never ranked
  if (entry.score_version === null) {
    return null;
  }
  const version = BigInt(entry.score_version);
  if (!entry.ranked) {
    await store.remove(entry.event_id, entry.enrollment_id, version);
    return null;
  }
  let copy = await store.upsertRead(entry.event_id, {
    enrollmentId: entry.enrollment_id,
    score: BigInt(entry.score),
    version,
  });
  if (!entry.shown) {
    return null;
  }
  if (copy === undefined) {
    // The event's first completion, or a lost copy: build it now so the answer carries the place.
    await rebuild(deps, store, { eventId: entry.event_id, day: undefined });
    copy = await store.read(entry.event_id, 0, entry.enrollment_id);
  }
  return copy?.place ?? null;
}

/** Never fails the completion it follows: any problem is logged, the event marked, and the place left null. */
async function afterCompletion(
  deps: RankingDeps,
  playerId: string,
  completionId: string,
): Promise<number | null> {
  const { store } = deps;
  if (store === undefined) {
    return null;
  }
  let entry: EntryRow | undefined;
  try {
    entry = await inContext(deps, { playerId }, async (client) => {
      const { rows } = await client.query<EntryRow>("SELECT * FROM ranking_entry_of($1)", [
        completionId,
      ]);
      return rows[0];
    });
    const place = entry === undefined ? null : await placeAfter(deps, store, entry);
    await dayAfter(deps, store, playerId, completionId);
    return place;
  } catch (error) {
    deps.log("warn", { event: "ranking.write_failed", reason: reasonOf(error) });
    if (entry !== undefined) {
      await mark(deps, entry.event_id);
    }
    return null;
  }
}

/**
 * `afterCompletion` from entries already read by the completion's statement. Never fails the completion: entries the
 * database could not read, or a Redis failure, are logged, the event marked, and the place left null.
 */
async function afterAnswer(deps: RankingDeps, entries: CompletionEntries): Promise<number | null> {
  const { store } = deps;
  if (store === undefined) {
    return null;
  }
  if (entries.failed) {
    deps.log("warn", {
      event: "ranking.write_failed",
      reason: "entries_unread",
      sqlstate: entries.sqlstate ?? "unknown",
    });
    await mark(deps, entries.eventId);
    return null;
  }
  let place: number | null;
  try {
    place = entries.entry === undefined ? null : await placeAfter(deps, store, entries.entry);
  } catch (error) {
    deps.log("warn", { event: "ranking.write_failed", reason: reasonOf(error) });
    await mark(deps, entries.eventId);
    return null;
  }
  await dayWrite(deps, store, entries.day);
  return place;
}

/**
 * Copies the completion into its event day's board, for a multi-day event (nothing otherwise). A failure here is
 * logged and the event marked; it never takes the overall place from the answer.
 */
async function dayAfter(
  deps: RankingDeps,
  store: RankingStore,
  playerId: string,
  completionId: string,
): Promise<void> {
  let entry: DayEntryRow | undefined;
  try {
    entry = await inContext(deps, { playerId }, async (client) => {
      const { rows } = await client.query<DayEntryRow>(
        `SELECT event_id, day::text AS day, enrollment_id, score, score_version, ranked
         FROM ranking_day_entry_of($1)`,
        [completionId],
      );
      return rows[0];
    });
  } catch (error) {
    deps.log("warn", { event: "ranking.day_write_failed", reason: reasonOf(error) });
    return;
  }
  await dayWrite(deps, store, entry);
}

/** Writes an event-day entry to its day's board; a failure is logged and the event marked. */
async function dayWrite(
  deps: RankingDeps,
  store: RankingStore,
  entry: DayEntryRow | undefined,
): Promise<void> {
  // Stryker disable next-line ConditionalExpression: equivalent: the function gives a row only with a version
  if (entry === undefined || entry.score_version === null) {
    return;
  }
  try {
    const key = keyOf({ eventId: entry.event_id, day: entry.day });
    const version = BigInt(entry.score_version);
    await (entry.ranked
      ? store.upsert(key, {
          enrollmentId: entry.enrollment_id,
          score: BigInt(entry.score),
          version,
        })
      : store.remove(key, entry.enrollment_id, version));
  } catch (error) {
    deps.log("warn", { event: "ranking.day_write_failed", reason: reasonOf(error) });
    await mark(deps, entry.event_id);
  }
}

type Today = Readonly<{ day: string; live: boolean; available: boolean; myScore: number }>;

/** The event's day now and whether it has a today's ranking (multi-day and live); undefined for a stranger. */
async function todayIn(client: PoolClient, eventId: string): Promise<Today | undefined> {
  const { rows } = await client.query<{
    day: string;
    multi_day: boolean;
    live: boolean;
    my_score: string | null;
  }>("SELECT day::text AS day, multi_day, live, my_score FROM ranking_today($1)", [eventId]);
  const row = rows[0];
  if (row === undefined) {
    return undefined;
  }
  const today: Today = {
    day: row.day,
    live: row.live,
    available: row.multi_day && row.live,
    myScore: Number(row.my_score ?? 0),
  };
  return today;
}

async function boardView(
  deps: RankingDeps,
  asked: Readonly<{ board: Board; playerId: string; me: Own }>,
): Promise<BoardView | "not_enrolled"> {
  const { store } = deps;
  if (store !== undefined) {
    try {
      const view = await fromRedis(deps, store, asked);
      if (view !== undefined) {
        return view;
      }
    } catch (error) {
      deps.log("warn", { event: "ranking.read_failed", reason: reasonOf(error) });
      await mark(deps, asked.board.eventId);
    }
  }
  return fromPostgres(deps, asked.board, asked.playerId, asked.me);
}

/** How the event names players for this reader (migration 0109); `username` for anyone who is not a reader. */
async function nameDisplayIn(client: PoolClient, eventId: string): Promise<NameDisplay> {
  const { rows } = await client.query<{ display: string | null }>(
    "SELECT player_name_display($1) AS display",
    [eventId],
  );
  const display = rows[0]?.display;
  return isNameDisplay(display) ? display : "username";
}

/**
 * Lays the full names the reader may see over a board, then drops the enrollment ids. The names come from
 * `ranking_names`, which answers a row only where the event shows full names to every player and that player was told so
 * when they joined; with the event on usernames only nothing is asked.
 */
async function withNames(
  deps: RankingDeps,
  asked: Readonly<{ eventId: string; playerId: string; me: Own; names: NameDisplay }>,
  view: BoardView,
): Promise<Omit<RankingView, "today">> {
  const { eventId, playerId, me, names } = asked;
  const found = new Map<string, string>();
  if (names !== "username") {
    const ids = [...view.rows.map((row) => row.enrollmentId), me.enrollmentId];
    await inContext(deps, { playerId }, async (client) => {
      const { rows } = await client.query<{ enrollment_id: string; full_name: string }>(
        "SELECT enrollment_id, full_name FROM ranking_names($1, $2::uuid[])",
        [eventId, ids],
      );
      for (const row of rows) {
        found.set(row.enrollment_id, row.full_name);
      }
    });
  }
  return {
    rows: view.rows.map(({ enrollmentId, ...row }) => ({
      ...row,
      fullName: found.get(enrollmentId) ?? null,
    })),
    me: view.me === null ? null : { ...view.me, fullName: found.get(me.enrollmentId) ?? null },
    total: view.total,
    names,
  };
}

type Reader = Readonly<{ own: Own; today: Today; names: NameDisplay; kept: readonly KeptRow[] }>;

/** What a read needs of its reader and the event; undefined for somebody who does not play it. */
async function readerIn(
  client: PoolClient,
  eventId: string,
  playerId: string,
): Promise<Reader | undefined> {
  const own = await ownIn(client, eventId, playerId);
  const today = own === undefined ? undefined : await todayIn(client, eventId);
  if (own === undefined || today === undefined) {
    return undefined;
  }
  return {
    own,
    today,
    names: await nameDisplayIn(client, eventId),
    kept: today.live ? [] : await keptIn(client, eventId),
  };
}

async function read(
  deps: RankingDeps,
  eventId: string,
  playerId: string,
  scope: RankingScope,
): Promise<RankingView | "not_enrolled" | "today_off"> {
  const reader = await inContext(deps, { playerId }, (client) =>
    readerIn(client, eventId, playerId),
  );
  if (reader === undefined) {
    return "not_enrolled";
  }
  const { own, today, names, kept } = reader;
  const daily = scope === "today";
  if (daily && !today.available) {
    return "today_off";
  }
  const me = daily ? { ...own, score: today.myScore } : own;
  const board = { eventId, day: daily ? today.day : undefined };
  const view =
    kept.length > 0 ? keptView(kept, me) : await boardView(deps, { board, playerId, me });
  if (view === "not_enrolled") {
    return view;
  }
  return {
    ...(await withNames(deps, { eventId, playerId, me, names }, view)),
    today: today.available,
  };
}

async function repairDue(deps: RankingDeps, clock: { lastBackstop: number }): Promise<void> {
  const { store } = deps;
  if (store === undefined) {
    return;
  }
  const due = await inContext(deps, {}, async (client) => {
    const { rows } = await client.query<{ claim_ranking_repairs: string }>(
      "SELECT * FROM claim_ranking_repairs($1)",
      [CLAIM],
    );
    return rows.map((row) => row.claim_ranking_repairs);
  });
  if (Date.now() - clock.lastBackstop >= BACKSTOP_MS) {
    clock.lastBackstop = Date.now();
    due.push(...(await staleLiveEvents(deps, store)));
  }
  for (const eventId of new Set(due)) {
    try {
      if ((await rebuildEvent(deps, store, eventId)) === "busy") {
        // Another rebuild holds the lock and may have read PostgreSQL before this event's change: try again next tick.
        await mark(deps, eventId);
      }
    } catch (error) {
      deps.log("warn", { event: "ranking.rebuild_failed", reason: reasonOf(error) });
      await mark(deps, eventId);
    }
  }
}

/** Rebuilds the event's copy and, while the event is multi-day and live, today's copy with it. */
async function rebuildEvent(
  deps: RankingDeps,
  store: RankingStore,
  eventId: string,
): Promise<"rebuilt" | "busy"> {
  const whole = await rebuild(deps, store, { eventId, day: undefined });
  const today = await inContext(deps, {}, (client) => todayIn(client, eventId));
  if (today === undefined || !today.available) {
    return whole;
  }
  const daily = await rebuild(deps, store, { eventId, day: today.day });
  return whole === "busy" || daily === "busy" ? "busy" : "rebuilt";
}

/** The ranking of one event, read from Redis when it can and from PostgreSQL (the same order) when it cannot. */
export function createRanking(deps: RankingDeps): Ranking {
  // Stryker disable next-line ObjectLiteral: equivalent: an undefined start makes the first comparison NaN, which also means 'run the backstop now'
  const clock = { lastBackstop: 0 };
  return {
    afterCompletion: (playerId, completionId) => afterCompletion(deps, playerId, completionId),
    afterAnswer: (entries) => afterAnswer(deps, entries),
    read: (eventId, playerId, scope = "event") => read(deps, eventId, playerId, scope),
    repairDue: () => repairDue(deps, clock),
  };
}

type Own = Readonly<{
  enrollmentId: string;
  score: number;
  username: string;
  avatar: string;
  equipment: Equipment;
  level: number;
}>;

/** A board as the builders make it: each row still names its enrollment, which the answer never carries. */
type BoardView = Omit<RankingView, "today" | "names" | "rows"> &
  Readonly<{ rows: readonly (RankingRow & Readonly<{ enrollmentId: string }>)[] }>;

const meOf = (
  me: Own,
  place: number | null,
  nextScore: bigint | string | null,
): RankingView["me"] =>
  place === null
    ? null
    : {
        rank: place,
        username: me.username,
        fullName: null,
        avatar: me.avatar,
        equipment: me.equipment,
        level: me.level,
        score: me.score,
        nextScore: nextScore === null ? null : Number(nextScore),
      };

/**
 * The public details of a ranked row. Every row here is ranked (the stale ones went first), so a missing username is
 * the blocker's mask (FR-1415): nothing of the player is shown.
 */
function shownOf(
  named: Named,
  enrollmentId: string,
): Pick<RankingRow, "username" | "avatar" | "equipment" | "hidden" | "level"> {
  const shown = named.get(enrollmentId);
  const level = shown?.level ?? 1;
  if (shown?.username === null || shown?.username === undefined) {
    return { username: null, avatar: null, equipment: null, hidden: true, level };
  }
  return {
    username: shown.username,
    avatar: shown.avatar,
    equipment: shown.equipment ?? EMPTY_EQUIPMENT,
    hidden: false,
    level,
  };
}

function viewOf(copy: Read, named: Named, me: Own): BoardView {
  return {
    rows: copy.top.map((row, index) => ({
      rank: index + 1,
      enrollmentId: row.enrollmentId,
      ...shownOf(named, row.enrollmentId),
      fullName: null,
      score: Number(row.score),
      isMe: row.enrollmentId === me.enrollmentId,
    })),
    me: meOf(me, copy.place, copy.nextScore),
    total: copy.total,
  };
}

/** Live events whose copy is missing or older than the backstop interval (another copy of the API may have just rebuilt). */
async function staleLiveEvents(deps: RankingDeps, store: RankingStore): Promise<string[]> {
  const live = await inContext(deps, {}, async (client) => {
    const { rows } = await client.query<{ live_ranking_events: string }>(
      "SELECT * FROM live_ranking_events()",
    );
    return rows.map((row) => row.live_ranking_events);
  });
  const stale: string[] = [];
  for (const eventId of live) {
    const builtAt = await store.builtAt(eventId);
    if (builtAt === undefined || Date.now() - builtAt >= BACKSTOP_MS) {
      stale.push(eventId);
    }
  }
  return stale;
}
