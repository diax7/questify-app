import {
  OVERVIEW_ROWS,
  consoleOverviewSchema,
  dailyConsoleSchema,
  evaluateHealth,
  evaluateReadiness,
  eventDayOf,
  healthFactsSchema,
  readinessSoonRowsSchema,
  type ConsoleOverview,
  type ConsoleOverviewAnswer,
  type Transports,
} from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { lastAdminWork } from "#src/console/activity";
import { door, type Admin } from "#src/console/doors";
import { lastGood, type Good, type LastGood, type Patience } from "#src/console/last-good";
import { answerOf } from "#src/console/platform";

export type OverviewDeps = Readonly<{
  pool: Pool;
  /** What this server has set up (yes or no), for the health tiles. */
  transports: Transports;
}>;

/** The parts that cost seconds under load rather than milliseconds, by the names the answer's `parts` gives them. */
export type OverviewPart = keyof ConsoleOverviewAnswer["parts"];

export type OverviewReader = Readonly<{
  /**
   * The console's first page for one admin; 404 when the database does not know the caller as an active one. `unread`
   * hears of each part that could not be read; the answer then holds what that part said last.
   */
  read: (
    admin: Admin,
    unread: (part: OverviewPart, error: unknown) => void,
  ) => Promise<ConsoleOverviewAnswer>;
}>;

type Queues = ConsoleOverview["queues"];
type Live = Pick<ConsoleOverview, "live" | "liveTotal">;
type Soon = Pick<ConsoleOverview, "soon"> & Readonly<{ readiness: Queues["readiness"] }>;

/** How long a part is shared: every console page asks for the overview, because it feeds the menu. */
export const OVERVIEW_CACHE_MS = 30_000;
/** How long a page waits for a part that is read anew: with what it said last to fall back on, and with nothing yet. */
const OVERVIEW_PATIENCE: Patience = { waitMs: 1000, firstMs: 5000 };

/** What `console_queues()` answers: the queues that are counted in SQL. */
const queueRows = consoleOverviewSchema.shape.queues.omit({ readiness: true, content: true });
const liveRows = consoleOverviewSchema.pick({ live: true, liveTotal: true });
const dailyStatus = dailyConsoleSchema.pick({ status: true });

const iso = (value: string): string => new Date(value).toISOString();
const isoOrNull = (value: string | null): string | null => (value === null ? null : iso(value));
/** One queue as the database counted it, its time as every other time of the API. */
const queueOf = <Queue extends Readonly<{ oldestAt: string | null }>>(queue: Queue): Queue => ({
  ...queue,
  oldestAt: isoOrNull(queue.oldestAt),
});

/** The counts and times of six queues. Its door asks for the admin first, so this read is the gate of the overview. */
async function readQueues(client: PoolClient): Promise<Omit<Queues, "readiness" | "content">> {
  const rows = queueRows.parse(await answerOf(client, "SELECT console_queues() AS r"));
  return {
    activation: queueOf(rows.activation),
    features: queueOf(rows.features),
    invitations: queueOf(rows.invitations),
    reports: { ...queueOf(rows.reports), dueAt: isoOrNull(rows.reports.dueAt ?? null) },
    flags: queueOf(rows.flags),
    tickets: queueOf(rows.tickets),
  };
}

async function readLive(client: PoolClient): Promise<Live> {
  const { live, liveTotal } = liveRows.parse(await answerOf(client, "SELECT console_live() AS r"));
  return { live: live.map((event) => ({ ...event, endsAt: isoOrNull(event.endsAt) })), liveTotal };
}

/**
 * The events the console's Readiness page lists, counted: how many miss something players cannot do without, and the
 * next ones to start. That page also lists drafts whose start has passed; they count, but nothing "starts next" there.
 */
async function readSoon(client: PoolClient, at: Date): Promise<Soon> {
  const answer = await answerOf(client, "SELECT readiness_soon() AS r");
  const events = readinessSoonRowsSchema
    .parse(answer)
    .events.map(({ id, name, organizer, startsAt, facts }) => {
      const { blocking, warning } = evaluateReadiness(facts).counts;
      return { id, name, organizer, startsAt: iso(startsAt), blocking, open: blocking + warning };
    });
  const blocked = events.filter((event) => event.blocking > 0);
  const ahead = events.filter((event) => Date.parse(event.startsAt) >= at.getTime());
  return {
    soon: ahead
      .slice(0, OVERVIEW_ROWS.soon)
      .map(({ id, name, organizer, startsAt, open }) => ({ id, name, organizer, startsAt, open })),
    readiness: {
      count: blocked.length,
      oldestAt: null,
      nextAt: ahead.find((event) => event.blocking > 0)?.startsAt ?? null,
    },
  };
}

/** How many of the daily challenge, the Arabic word and the English word run out soon (0 to 3). */
async function readContent(client: PoolClient, at: Date): Promise<Queues["content"]> {
  const today = eventDayOf(at, "Asia/Riyadh", 4);
  const { status } = dailyStatus.parse(
    await answerOf(client, "SELECT daily_console($1, $2) AS r", [today, today]),
  );
  const covers = [status.challenge, status.word.ar, status.word.en];
  return { count: covers.filter((cover) => cover.warn).length, oldestAt: null };
}

/** The six health tiles as the Health page works them out; only the health door is timed, as on that page. */
async function readTiles(
  client: PoolClient,
  transports: Transports,
  at: Date,
): Promise<ConsoleOverview["health"]> {
  const started = performance.now();
  const answer = await answerOf(client, "SELECT console_health() AS r");
  const databaseMs = Math.round(performance.now() - started);
  const { tiles } = evaluateHealth(healthFactsSchema.parse(answer), transports, databaseMs, at);
  return tiles.map(({ key, state }) => ({ key, state }));
}

const timeOf = (part: Good<unknown> | undefined): string | null =>
  part === undefined ? null : new Date(part.at).toISOString();

/**
 * The console's first page, "Today" (audit finding CP26). The counts and the last things done are read each time in the
 * admin's seat, so an admin who has just closed a report sees the number fall; their read is also the gate: nothing
 * else is answered to a caller whom `console_queues()` refused. The live events, the coming ones, the daily content and
 * the health tiles are four parts, each kept by itself for {@link OVERVIEW_CACHE_MS} and shared by all admins. A part
 * that fails, or is slow, takes nothing else with it: the page gets what it said last, with the time, or goes without it
 * while it has said nothing yet. The parts take turns, so the overview never holds more than one of the connections that
 * players need; the live events go last, because theirs is the read that grows with the evening and would hold up the
 * three quick ones. It names no admin and no player, so reading it writes no audit entry.
 */
export function createOverviewReader(
  deps: OverviewDeps,
  now: () => number = Date.now,
  patience: Patience = OVERVIEW_PATIENCE,
): OverviewReader {
  const times = { keepMs: OVERVIEW_CACHE_MS, now, ...patience };
  const kept = {
    live: lastGood<Live>(times),
    soon: lastGood<Soon>(times),
    content: lastGood<Queues["content"]>(times),
    health: lastGood<ConsoleOverview["health"]>(times),
  };
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = turn.then(work);
    turn = mine.catch(() => undefined);
    return mine;
  };

  return {
    read: async (admin, unread) => {
      const { queues, activity } = await door(deps.pool, admin, async (client) => ({
        queues: await readQueues(client),
        activity: await lastAdminWork(client, OVERVIEW_ROWS.activity),
      }));
      const partOf = <T>(
        name: OverviewPart,
        part: LastGood<T>,
        readPart: (client: PoolClient, at: Date) => Promise<T>,
      ): Promise<Good<T> | undefined> =>
        part(
          () => inTurn(() => door(deps.pool, admin, (client) => readPart(client, new Date(now())))),
          (error) => unread(name, error),
        );
      const [soon, content, health, live] = await Promise.all([
        partOf("soon", kept.soon, readSoon),
        partOf("content", kept.content, readContent),
        partOf("health", kept.health, (client, at) => readTiles(client, deps.transports, at)),
        partOf("live", kept.live, readLive),
      ]);
      return {
        at: new Date(now()).toISOString(),
        queues: {
          ...queues,
          ...(soon && { readiness: soon.value.readiness }),
          ...(content && { content: content.value }),
        },
        ...live?.value,
        ...(soon && { soon: soon.value.soon }),
        ...(health && { health: health.value }),
        activity,
        parts: {
          live: timeOf(live),
          soon: timeOf(soon),
          content: timeOf(content),
          health: timeOf(health),
        },
      };
    },
  };
}
