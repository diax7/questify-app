import { Pool, type PoolClient } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { guardPool, withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { poolOptions } from "#src/db/pool-options";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

const PLAYER = "6f1c1e1a-6b0f-4c39-9d4e-0d5b8e1f2a3c";
/** An advisory lock: shut while the test holds it. */
const GATE = 7_361_904;

const pidOf = async (client: PoolClient): Promise<number> => {
  const { rows } = await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
  return rows[0]?.pid ?? 0;
};

/** Over once this process has seen the connection close; by then the pool has told what it had to tell of it. */
const closing = (client: PoolClient): Promise<void> =>
  new Promise((resolve) => {
    client.once("end", resolve);
  });

/**
 * What a restart, a failover or an ended session does to the API's pool (ADR-846, BE-2 and BE-7): the process stays
 * up, the broken connection is never lent out again, and the next request works. Vitest fails a file with an unhandled
 * error, so a connection nobody listens to fails here as it would end the API.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("a pool that loses its connections", () => {
  let db: TestDatabase;
  let pool: Pool;
  let lost: string[];

  beforeAll(async () => {
    db = await createTestDatabase();
    await db.owner.query("CREATE TABLE lost_probe (who text NOT NULL)");
    await db.owner.query("GRANT SELECT, INSERT ON lost_probe TO questify_app");
  });

  afterAll(async () => {
    await db.close();
  });

  /** The API's pool with one connection, and more patience than the API's own: a test machine may be busy. */
  const open = (): Pool =>
    guardPool(
      new Pool({
        ...poolOptions({ databaseUrl: db.appUrl, databasePoolSize: 1 }),
        query_timeout: 20_000,
        connectionTimeoutMillis: 20_000,
      }),
      (code) => lost.push(code),
    );

  beforeEach(() => {
    lost = [];
    pool = open();
  });

  afterEach(async () => {
    await pool.end();
    await db.owner.query("TRUNCATE lost_probe");
  });

  const sessions = async (pid: number, state = "true") =>
    (await db.owner.query(`SELECT 1 FROM pg_stat_activity WHERE pid = $1 AND ${state}`, [pid]))
      .rowCount;
  const end = (pid: number) => db.owner.query("SELECT pg_terminate_backend($1, 5000)", [pid]);

  it("survives a session ended while a request holds it between two statements", async () => {
    let first = 0;
    const cut = withConnection(pool, (client) =>
      withRequestContext(client, { playerId: PLAYER }, async () => {
        first = await pidOf(client);
        await client.query("INSERT INTO lost_probe VALUES ('unfinished')");
        const closed = closing(client);
        await end(first);
        await closed;
        await client.query("SELECT 1");
      }),
    );
    await expect(cut).rejects.toThrow("not queryable");
    expect(lost).toEqual(["57P01"]);

    const next = await withConnection(pool, pidOf);
    expect(next).not.toBe(first);
    expect((await db.owner.query("SELECT 1 FROM lost_probe")).rowCount).toBe(0);
  });

  it("survives a session ended in the middle of a statement", async () => {
    let first = 0;
    let closed: Promise<void> | undefined;
    const endAsleep = async () => {
      await expect.poll(() => sessions(first, "wait_event = 'PgSleep'"), { timeout: 4000 }).toBe(1);
      await end(first);
    };
    const cut = withConnection(pool, (client) =>
      withRequestContext(client, { playerId: PLAYER }, async () => {
        first = await pidOf(client);
        closed = closing(client);
        await Promise.all([client.query("SELECT pg_sleep(4)"), endAsleep()]);
      }),
    );
    // The statement itself carries the news, so the pool has nothing left to tell.
    await expect(cut).rejects.toMatchObject({ code: "57P01" });
    await closed;
    expect(lost).toEqual([]);
    expect(await withConnection(pool, pidOf)).not.toBe(first);
  });

  it("survives a session ended while it waits in the pool", async () => {
    let closed: Promise<void> | undefined;
    const first = await withConnection(pool, (client) => {
      closed = closing(client);
      return pidOf(client);
    });
    await end(first);
    await closed;
    expect(lost).toEqual(["57P01"]);
    expect(await withConnection(pool, pidOf)).not.toBe(first);
  });

  it("never lends out a connection whose answer did not come, nor its open transaction", async () => {
    await db.owner.query("SELECT pg_advisory_lock($1)", [GATE]);
    let first = 0;
    const silent = withConnection(pool, (client) =>
      withRequestContext(client, { playerId: PLAYER }, async () => {
        first = await pidOf(client);
        await client.query("INSERT INTO lost_probe VALUES ('timed out')");
        // It stands at the gate as long as the gate is shut; only for this answer the request waits no more than a second.
        await client.query("SET LOCAL lock_timeout = 0");
        await client.query("SET LOCAL statement_timeout = 0");
        const unanswered = { text: `SELECT pg_advisory_xact_lock(${GATE})`, query_timeout: 1000 };
        await client.query(unanswered);
      }),
    );
    await expect(silent).rejects.toThrow("Query read timeout");

    // The next request writes and commits its own row on a new connection, without the first one's row.
    const next = await withConnection(pool, (client) =>
      withRequestContext(client, { playerId: PLAYER }, async () => {
        await client.query("INSERT INTO lost_probe VALUES ('next')");
        return pidOf(client);
      }),
    );
    expect(next).not.toBe(first);
    // It did not wait: the lost statement is still running. Nothing of it is kept once it ends.
    expect(await sessions(first)).toBe(1);
    await db.owner.query("SELECT pg_advisory_unlock($1)", [GATE]);
    await expect.poll(() => sessions(first), { timeout: 20_000 }).toBe(0);
    const { rows } = await db.owner.query<{ who: string }>("SELECT who FROM lost_probe");
    expect(rows).toEqual([{ who: "next" }]);
  });
});
