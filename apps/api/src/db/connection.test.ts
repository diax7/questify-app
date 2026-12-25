import { EventEmitter } from "node:events";
import type { Pool, PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { guardPool, rollBack, withConnection } from "#src/db/connection";

const lostConnection = () => new Error("Connection terminated unexpectedly");

/** A pool of one connection with the transaction status `status` when it is given back; records what release got. */
function poolOfOne(status: string | null = "I") {
  const released: unknown[] = [];
  const client = {
    query: async () => ({ rows: [], rowCount: 0 }),
    getTransactionStatus: () => status,
    release: (error?: unknown) => {
      released.push(error);
    },
  };
  return { pool: { connect: async () => client } as unknown as Pool, released };
}

/** A connection that records what it is sent, and fails each statement when asked. */
const recording = (fail = false) => {
  const sent: string[] = [];
  const query = async (sql: string) => {
    sent.push(sql);
    if (fail) throw new Error("ROLLBACK failed");
    return { rows: [], rowCount: 0 };
  };
  return { client: { query } as unknown as PoolClient, sent };
};

describe("withConnection", () => {
  it("gives a healthy connection back, after work that succeeds and work that is refused", async () => {
    const { pool, released } = poolOfOne();
    await expect(withConnection(pool, async () => "done")).resolves.toBe("done");
    const refused = Object.assign(new Error("duplicate key"), { code: "23505" });
    await expect(withConnection(pool, () => Promise.reject(refused))).rejects.toBe(refused);
    expect(released).toEqual([undefined, undefined]);
  });

  it.each([
    ["the database ended it", Object.assign(new Error("terminating"), { code: "57P01" })],
    ["it was cut", Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" })],
    ["no answer came in time", new Error("Query read timeout")],
    ["it closed under a query", lostConnection()],
  ])("destroys the connection when %s, and rethrows why", async (_why, error) => {
    const { pool, released } = poolOfOne();
    await expect(withConnection(pool, () => Promise.reject(error))).rejects.toBe(error);
    expect(released).toEqual([error]);
  });

  it.each(["T", "E"])(
    "destroys a connection given back with a transaction still open (status %s)",
    async (status) => {
      const { pool, released } = poolOfOne(status);
      await withConnection(pool, async () => "done");
      expect(released).toHaveLength(1);
      expect(released[0]).toBeInstanceOf(Error);
    },
  );

  it("gives back a connection whose status is not known", async () => {
    const { pool, released } = poolOfOne(null);
    await withConnection(pool, async () => "done");
    expect(released).toEqual([undefined]);
  });
});

describe("rollBack", () => {
  it("rolls back after an ordinary failure", async () => {
    const { client, sent } = recording();
    await rollBack(client, new Error("refused"));
    expect(sent).toEqual(["ROLLBACK"]);
  });

  it("sends nothing on a connection in trouble", async () => {
    const { client, sent } = recording();
    await rollBack(client, new Error("Query read timeout"));
    expect(sent).toEqual([]);
  });

  it("never throws, so the caller keeps the reason the work failed", async () => {
    const { client, sent } = recording(true);
    await expect(rollBack(client, new Error("refused"))).resolves.toBeUndefined();
    expect(sent).toEqual(["ROLLBACK"]);
  });
});

describe("guardPool", () => {
  it("listens to the pool and to every connection it opens, and tells each lost one once", () => {
    const pool = new EventEmitter();
    const lost: string[] = [];
    guardPool(pool as unknown as Pool, (code) => lost.push(code));
    const [first, second] = [new EventEmitter(), new EventEmitter()];
    pool.emit("connect", first);
    pool.emit("connect", second);

    // An `error` event with no listener throws, which is what used to end the process.
    first.emit("error", Object.assign(new Error("terminating"), { code: "57P01" }));
    first.emit("error", lostConnection());
    pool.emit("error", lostConnection(), first);
    expect(lost).toEqual(["57P01"]);

    second.emit("error", lostConnection());
    expect(lost).toEqual(["57P01", "connection_lost"]);
  });

  it("names an error it does not know without repeating its text", () => {
    const pool = new EventEmitter();
    const lost: string[] = [];
    guardPool(pool as unknown as Pool, (code) => lost.push(code));
    const client = new EventEmitter();
    pool.emit("connect", client);
    client.emit("error", new Error('role "someone" is not permitted'));
    expect(lost).toEqual(["unknown"]);
  });
});
