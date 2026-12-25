import { randomUUID } from "node:crypto";
import { Pool, type Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { payDueEvents } from "#src/community/payer";
import { withConnection } from "#src/db/connection";
import { withRequestContext, type RequestContext } from "#src/db/context";
import type { SweepRun } from "#src/db/sweep";
import { newRehearsalCode } from "#src/rehearsal/rehearsal";
import { wipeDueRehearsals } from "#src/rehearsal/service";
import { expireReservations } from "#src/rewards/shop";
import {
  TEST_DATABASE_URL,
  addMember,
  connectAsOwner,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Tenant = Readonly<{ organizer: string; staff: string }>;
type Member = Readonly<{ player: string; enrollment: string }>;
/** One thing a job settles: its event, and the row that settling it has to lock first. */
type Item = Readonly<{ event: string; lock: string; id: string }>;
type Outcome = Readonly<{ settled: number; codes: unknown[] }>;
type Job = Readonly<{
  /** Makes one that is due, for an event of this organizer. */
  make: (tenant: Tenant, ago: string) => Promise<Item>;
  run: () => Promise<Outcome>;
  state: (item: Item) => Promise<Row | undefined>;
  waiting: Row;
  settled: Row;
  /** Which of two the job takes first, when it is not the one that waits longest. */
  byEventId?: true;
}>;

const codeOf = (error: unknown): unknown => (error as { code?: unknown }).code;

/**
 * The timed jobs that settle one thing after another (ADR-849, migration 0208): what cannot be settled for one organizer
 * holds up nobody else's, stays as it was, and is settled as soon as it can be. The sweeps of quizzes and rounds keep
 * the same rule (test/plays/sweeps.int).
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("timed jobs that settle one by one", () => {
  let db: TestDatabase;
  let pool: Pool;
  let other: Client;
  let one: Tenant;
  let two: Tenant;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    // The API waits 2 s for a lock; a short wait here keeps the tests quick.
    pool = new Pool({ connectionString: db.appUrl, max: 3, options: "-c lock_timeout=250" });
    const ids = await seedTwoTenants(db.owner);
    one = { organizer: ids.orgA, staff: await addMember(db.owner, ids.orgA) };
    two = { organizer: ids.orgB, staff: await addMember(db.owner, ids.orgB) };
    other = await connectAsOwner(db);
  });
  afterAll(async () => {
    await other.end();
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const idOf = async (sql: string, values: unknown[]) =>
    (await owner<{ id: string }>(sql, values))[0]?.id ?? "";
  const query = async <T extends Row>(context: RequestContext, sql: string, values: unknown[]) =>
    withConnection(pool, (client) =>
      withRequestContext(client, context, async () => (await client.query<T>(sql, values)).rows),
    );
  const ids = async (sql: string) =>
    (await query<{ id: string }>({}, sql, [])).map((row) => row.id);

  const newEvent = (tenant: Tenant, status = "live") => {
    counter += 1;
    return idOf(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Lantern Fest', $3, now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [tenant.organizer, `JOB${counter}`, status],
    );
  };
  type Suspendable = "event" | "organizer";
  const suspend = (what: Suspendable, id: string) =>
    owner(
      `UPDATE ${what} SET suspended_at = now(), suspension_reason = 'Reported fraud'
       ${what === "organizer" ? ", status = 'paused'" : ""} WHERE id = $1`,
      [id],
    );
  const lift = (what: Suspendable, id: string) =>
    owner(
      `UPDATE ${what} SET suspended_at = NULL, suspension_reason = NULL
       ${what === "organizer" ? ", status = 'active'" : ""} WHERE id = $1`,
      [id],
    );
  const newPlayer = () => {
    counter += 1;
    return idOf("INSERT INTO player (username) VALUES ($1) RETURNING id", [
      `job_player_${counter}`,
    ]);
  };
  const newMember = async (event: string): Promise<Member> => {
    const player = await newPlayer();
    const enrollment = await idOf(
      `INSERT INTO enrollment (organizer_id, event_id, player_id)
       SELECT organizer_id, id, $2 FROM event WHERE id = $1 RETURNING id`,
      [event, player],
    );
    return { player, enrollment };
  };

  /** A job's run from the front of its list, with the codes of what it could not settle. */
  const sweepWith = async (work: (pool: Pool, run: SweepRun) => Promise<number>) => {
    const codes: unknown[] = [];
    const settled = await work(pool, {
      failed: (error) => codes.push(codeOf(error)),
      stopping: () => false,
      random: () => 0,
    });
    return { settled, codes };
  };

  /** A player with 100 points holds one unit at 10 points, and its pickup time passed `ago`. */
  const reservation = async (tenant: Tenant, ago: string): Promise<Item> => {
    const event = await newEvent(tenant);
    const { player, enrollment } = await newMember(event);
    await owner(
      `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor)
       VALUES ($1, $2, $3, 'welcome', 100, 100, 'system')`,
      [tenant.organizer, event, enrollment],
    );
    const reward = await idOf(
      `INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Hoodie', 10, 5)
       RETURNING id`,
      [event],
    );
    const [held] = await query<{ redemption_id: string }>(
      { playerId: player },
      "SELECT * FROM reserve_reward($1, $2)",
      [reward, randomUUID()],
    );
    await owner("UPDATE redemption SET reserved_until = now() - $2::interval WHERE id = $1", [
      held?.redemption_id,
      ago,
    ]);
    return {
      event,
      id: held?.redemption_id ?? "",
      lock: `SELECT 1 FROM reward WHERE id = '${reward}' FOR UPDATE`,
    };
  };

  /** An event that went live with one rehearsal account still in it. */
  const rehearsal = async (tenant: Tenant): Promise<Item> => {
    const event = await newEvent(tenant, "draft");
    const code = newRehearsalCode();
    await query(
      { organizerId: tenant.organizer, staffUserId: tenant.staff },
      "SELECT open_rehearsal($1, $2)",
      [event, code],
    );
    await query({ playerId: await newPlayer() }, "SELECT * FROM join_rehearsal($1, '1')", [code]);
    await owner("UPDATE event SET status = 'live' WHERE id = $1", [event]);
    return {
      event,
      id: event,
      lock: `SELECT 1 FROM event_rehearsal WHERE event_id = '${event}' FOR UPDATE`,
    };
  };

  /** An event that owes 20 community points to `players` players, since `ago`. */
  const payout = async (tenant: Tenant, ago: string, players = 1): Promise<Item> => {
    const event = await newEvent(tenant);
    const goal = await idOf(
      `INSERT INTO community_goal (organizer_id, event_id, title_en, measure, target, starts_at, ends_at, status,
                                   final_at)
       VALUES ($1, $2, 'Tower', 'points', 100, now() - interval '3 hours', now() - interval '2 hours', 'reached',
               now())
       RETURNING id`,
      [tenant.organizer, event],
    );
    const step = await idOf(
      `INSERT INTO community_step (event_id, goal_id, threshold, is_goal, reward, points)
       VALUES ($1, $2, 100, true, 'points', 20) RETURNING id`,
      [event, goal],
    );
    let last = "";
    for (let made = 0; made < players; made += 1) {
      last = (await newMember(event)).enrollment;
      await owner(
        `INSERT INTO community_payout (step_id, enrollment_id, event_id, created_at)
         VALUES ($1, $2, $3, now() - $4::interval)`,
        [step, last, event, ago],
      );
    }
    return { event, id: event, lock: `SELECT 1 FROM enrollment WHERE id = '${last}' FOR UPDATE` };
  };
  const payAll = async (): Promise<Outcome> => {
    const codes: unknown[] = [];
    const { paid } = await payDueEvents(pool, {
      budgetMs: 60_000,
      now: Date.now,
      random: () => 0,
      failed: (_event, error) => codes.push(codeOf(error)),
      stopping: () => false,
    });
    return { settled: paid, codes };
  };

  const jobs: Readonly<Record<string, Job>> = {
    "a reservation": {
      make: reservation,
      run: () => sweepWith(expireReservations),
      state: async ({ id }) =>
        (
          await owner(
            `SELECT d.status, n.balance::int, r.units_out FROM redemption d
             JOIN enrollment n ON n.id = d.enrollment_id JOIN reward r ON r.id = d.reward_id WHERE d.id = $1`,
            [id],
          )
        )[0],
      waiting: { status: "reserved", balance: 90, units_out: 1 },
      settled: { status: "expired", balance: 100, units_out: 0 },
    },
    "a rehearsal": {
      make: rehearsal,
      run: () => sweepWith(wipeDueRehearsals),
      state: async ({ event }) =>
        (
          await owner(
            `SELECT h.live_wiped_at IS NOT NULL AS wiped,
                    (SELECT count(*)::int FROM enrollment n WHERE n.event_id = h.event_id) AS accounts
             FROM event_rehearsal h WHERE h.event_id = $1`,
            [event],
          )
        )[0],
      waiting: { wiped: false, accounts: 1 },
      settled: { wiped: true, accounts: 0 },
      byEventId: true,
    },
    "an event's community reward": {
      make: payout,
      run: payAll,
      state: async ({ event }) =>
        (
          await owner(
            `SELECT p.status, n.score::int FROM community_payout p JOIN enrollment n ON n.id = p.enrollment_id
             WHERE p.event_id = $1`,
            [event],
          )
        )[0],
      waiting: { status: "due", score: 0 },
      settled: { status: "paid", score: 20 },
    },
  };

  it.each(Object.keys(jobs))(
    "%s that cannot be settled holds up no other organizer's, and is settled once it can be",
    async (name) => {
      const job = jobs[name] as Job;
      const made = [await job.make(one, "2 hours"), await job.make(two, "1 hour")];
      const inOrder =
        job.byEventId === true ? made.toSorted((a, b) => (a.event < b.event ? -1 : 1)) : made;
      const [stuck, free] = inOrder as [Item, Item];
      await other.query("BEGIN");
      try {
        await other.query(stuck.lock);
        expect(await job.run()).toEqual({ settled: 1, codes: ["55P03"] });
        expect(await job.state(free)).toEqual(job.settled);
        expect(await job.state(stuck)).toEqual(job.waiting);
      } finally {
        await other.query("ROLLBACK");
      }
      expect(await job.run()).toEqual({ settled: 1, codes: [] });
      expect(await job.state(stuck)).toEqual(job.settled);
      expect(await job.run()).toEqual({ settled: 0, codes: [] });
    },
  );

  it("goes on past a reservation the database refuses to return, run after run, until it is repaired", async () => {
    const broken = await reservation(one, "2 hours");
    // Its reward says that nothing is held, so giving the unit back breaks the stock's own rule.
    const units = (out: number) =>
      owner("UPDATE reward SET units_out = $2 WHERE event_id = $1", [broken.event, out]);
    await units(0);
    for (const turn of [1, 2]) {
      const next = await reservation(two, "1 hour");
      expect(await sweepWith(expireReservations), `run ${turn}`).toEqual({
        settled: 1,
        codes: ["23514"],
      });
      expect(await jobs["a reservation"]?.state(next)).toMatchObject({ status: "expired" });
    }
    await units(1);
    expect(await sweepWith(expireReservations)).toEqual({ settled: 1, codes: [] });
    expect(await jobs["a reservation"]?.state(broken)).toMatchObject({ status: "expired" });
  });

  describe("what is due", () => {
    it("lists the reservations past their pickup time, longest waiting first, but none being handed over", async () => {
      const [recent, old, collecting, offered] = [
        await reservation(one, "1 minute"),
        await reservation(two, "1 day"),
        await reservation(one, "2 days"),
        await reservation(one, "2 days"),
      ];
      await reservation(two, "-1 minute");
      const soon = "now() + interval '1 minute'";
      await owner(`UPDATE redemption SET collect_until = ${soon} WHERE id = $1`, [collecting.id]);
      await owner(
        `UPDATE redemption d SET offer_until = ${soon}, offer_by = n.player_id
         FROM enrollment n WHERE n.id = d.enrollment_id AND d.id = $1`,
        [offered.id],
      );
      expect(await ids("SELECT due_reservations(10) AS id")).toEqual([old.id, recent.id]);
      expect(await ids("SELECT due_reservations(1) AS id")).toEqual([old.id]);
      // One picked from a list a moment old is looked at again: still being handed over, so it stays.
      expect(await query({}, "SELECT expire_reservation($1) AS outcome", [collecting.id])).toEqual([
        { outcome: null },
      ]);
      expect(await sweepWith(expireReservations)).toEqual({ settled: 2, codes: [] });
    });

    it("lists the events that owe community rewards, longest waiting first, but no suspended one", async () => {
      const [recent, old, held, paused] = [
        await payout(one, "1 minute"),
        await payout(two, "1 day"),
        await payout(one, "2 days"),
        await payout(two, "3 days"),
      ];
      await suspend("event", held.event);
      expect(await ids("SELECT community_due_events(10) AS id")).toEqual([
        paused.event,
        old.event,
        recent.event,
      ]);
      await suspend("organizer", two.organizer);
      expect(await ids("SELECT community_due_events(10) AS id")).toEqual([recent.event]);
      await lift("organizer", two.organizer);
      await lift("event", held.event);
      expect(await payAll()).toEqual({ settled: 4, codes: [] });
    });

    it("lists the goal whose count waited longest first, so each has its turn, but no suspended event's", async () => {
      const running = async (tenant: Tenant, many: number, started: string, counted: string) => {
        const event = await newEvent(tenant);
        const goals = await owner<{ id: string }>(
          `INSERT INTO community_goal (organizer_id, event_id, title_en, measure, target, starts_at, ends_at, status,
                                       settled_until)
           SELECT $1, $2, 'Tower', 'points', 100, now() - $4::interval, now() + interval '1 hour', 'running',
                  now() - $5::interval
           FROM generate_series(1, $3::int) RETURNING id`,
          [tenant.organizer, event, many, started, counted],
        );
        return { event, first: goals[0]?.id };
      };
      // One run counts 200 goals. These all started before the last one, and were counted a moment ago.
      await running(one, 200, "2 hours", "5 seconds");
      const last = await running(two, 1, "1 hour", "1 minute");
      const listed = await ids("SELECT community_tick_goals() AS id");
      expect(listed).toHaveLength(200);
      expect(listed[0]).toBe(last.first);
      await suspend("event", last.event);
      expect(await ids("SELECT community_tick_goals() AS id")).not.toContain(last.first);
      await suspend("organizer", one.organizer);
      expect(await ids("SELECT community_tick_goals() AS id")).toEqual([]);
      await lift("organizer", one.organizer);
      await owner("DELETE FROM community_goal WHERE final_at IS NULL");
    });

    it("tells nobody but the system, and settles nothing for anybody else", async () => {
      const { id, event } = await reservation(one, "1 hour");
      const { player } = await newMember(event);
      const seats: RequestContext[] = [
        { playerId: player },
        { organizerId: one.organizer, staffUserId: one.staff },
      ];
      for (const seat of seats) {
        expect(await query(seat, "SELECT due_reservations(10) AS id", [])).toEqual([]);
        expect(await query(seat, "SELECT expire_reservation($1) AS outcome", [id])).toEqual([
          { outcome: null },
        ]);
        await expect(
          query(seat, "SELECT community_due_events(10) AS id", []),
        ).rejects.toMatchObject({ code: "CS403" });
      }
      expect(await sweepWith(expireReservations)).toEqual({ settled: 1, codes: [] });
    });
  });

  it("pays a batch without asking for every waiting player whether the event is suspended", async () => {
    const { event } = await payout(one, "1 hour", 30);
    await db.owner.query("BEGIN");
    try {
      await db.owner.query("SET LOCAL track_functions = 'all'");
      await db.owner.query("SELECT * FROM pay_community_batch(1, $1)", [event]);
      const [asked] = await owner<{ calls: number }>(
        "SELECT calls::int FROM pg_stat_xact_user_functions WHERE funcname = 'event_suspended'",
      );
      // Once, by the ledger, for the one entry it writes.
      expect(asked).toEqual({ calls: 1 });
    } finally {
      await db.owner.query("ROLLBACK");
    }
  });
});
