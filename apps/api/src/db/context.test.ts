import type { Pool } from "pg";
import { describe, expect, it } from "vitest";
import { withConnection } from "#src/db/connection";
import { withRequestContext, withRolledBackContext } from "#src/db/context";
import { withPreIdentityContext } from "#src/db/pre-identity";

const PLAYER = "6f1c1e1a-6b0f-4c39-9d4e-0d5b8e1f2a3c";

/**
 * A pool of one connection that records every statement and how it was released. Like the driver, the connection keeps
 * the status the server last told it: `T` inside a transaction, `I` outside one.
 */
function recordingPool(fail: Readonly<{ on?: string; with?: Error }> = {}) {
  const sent: string[] = [];
  const released: unknown[] = [];
  let status = "I";
  const client = {
    query: async (sql: string) => {
      sent.push(sql.startsWith("SELECT set_config(") ? "SET" : sql);
      if (fail.on !== undefined && sql === fail.on) {
        throw fail.with ?? new Error(`${sql} failed`);
      }
      if (sql.startsWith("BEGIN")) status = "T";
      if (sql === "COMMIT" || sql === "ROLLBACK") status = "I";
      return { rows: [{ ok: 1 }], rowCount: 1 };
    },
    getTransactionStatus: () => status,
    release: (error?: unknown) => {
      released.push(error);
    },
  };
  return { pool: { connect: async () => client } as unknown as Pool, sent, released };
}

describe("withRolledBackContext (the practice scan's API wall, ADR-249)", () => {
  it("rolls back after work that succeeds, never commits, and gives the connection back", async () => {
    const { pool, sent, released } = recordingPool();
    const value = await withRolledBackContext(pool, { playerId: PLAYER }, async (client) => {
      await client.query("SELECT 1");
      return "seen";
    });
    expect(value).toBe("seen");
    expect(sent).toEqual(["BEGIN", "SET", "SELECT 1", "ROLLBACK"]);
    expect(released).toEqual([undefined]);
  });

  it("rolls back after work that throws, never commits, and rethrows", async () => {
    const { pool, sent, released } = recordingPool({ on: "SELECT boom" });
    await expect(
      withRolledBackContext(pool, { playerId: PLAYER }, async (client) => {
        await client.query("SELECT boom");
      }),
    ).rejects.toThrow("SELECT boom failed");
    expect(sent).toEqual(["BEGIN", "SET", "SELECT boom", "ROLLBACK"]);
    expect(sent).not.toContain("COMMIT");
    expect(released).toEqual([undefined]);
  });

  it("rolls back when BEGIN fails", async () => {
    const { pool, sent, released } = recordingPool({ on: "BEGIN" });
    await expect(withRolledBackContext(pool, {}, async () => "never")).rejects.toThrow(
      "BEGIN failed",
    );
    expect(sent).toEqual(["BEGIN", "ROLLBACK"]);
    expect(released).toEqual([undefined]);
  });

  it("destroys the connection when the rollback fails (CTO MINOR-8)", async () => {
    const { pool, released } = recordingPool({ on: "ROLLBACK" });
    await expect(withRolledBackContext(pool, {}, async () => "done")).rejects.toThrow(
      "ROLLBACK failed",
    );
    expect(released).toHaveLength(1);
    expect(released[0]).toBeInstanceOf(Error);
  });

  it("keeps why the work failed when the rollback fails too, and destroys the connection", async () => {
    const { pool, released } = recordingPool({ on: "ROLLBACK" });
    const refused = new Error("refused");
    await expect(withRolledBackContext(pool, {}, () => Promise.reject(refused))).rejects.toBe(
      refused,
    );
    expect(released).toHaveLength(1);
    expect(released[0]).toBeInstanceOf(Error);
  });

  it("refuses an id that is not a UUID before borrowing a connection", async () => {
    const { pool, sent, released } = recordingPool();
    await expect(
      withRolledBackContext(pool, { playerId: "not-a-uuid" }, async () => "never"),
    ).rejects.toThrow(RangeError);
    expect(sent).toEqual([]);
    expect(released).toEqual([]);
  });
});

describe("a connection in trouble (ADR-846)", () => {
  const lost = new Error("Query read timeout");

  it.each([
    [
      "withRequestContext",
      (pool: Pool) =>
        withConnection(pool, (client) =>
          withRequestContext(client, { playerId: PLAYER }, () => client.query("SELECT slow")),
        ),
    ],
    [
      "withPreIdentityContext",
      (pool: Pool) =>
        withConnection(pool, (client) =>
          withPreIdentityContext(client, { kind: "email", email: "someone@example.com" }, () =>
            client.query("SELECT slow"),
          ),
        ),
    ],
    [
      "withRolledBackContext",
      (pool: Pool) =>
        withRolledBackContext(pool, { playerId: PLAYER }, (client) => client.query("SELECT slow")),
    ],
  ])("%s sends it no ROLLBACK, keeps the error and has it destroyed", async (_name, run) => {
    const { pool, sent, released } = recordingPool({ on: "SELECT slow", with: lost });
    await expect(run(pool)).rejects.toBe(lost);
    expect(sent).toEqual(["BEGIN", "SET", "SELECT slow"]);
    expect(released).toEqual([lost]);
  });

  it("keeps why the work failed when the rollback fails, and has the connection destroyed", async () => {
    const { pool, released } = recordingPool({ on: "ROLLBACK" });
    const refused = new Error("refused");
    await expect(
      withConnection(pool, (client) =>
        withRequestContext(client, { playerId: PLAYER }, () => Promise.reject(refused)),
      ),
    ).rejects.toBe(refused);
    expect(released).toHaveLength(1);
    expect(released[0]).toBeInstanceOf(Error);
  });
});

describe("readOnly (a support admin's view, T-712, ADR-521)", () => {
  const STAFF = "7a2c3e4b-1d2e-4f5a-8b9c-0d1e2f3a4b5c";

  it("opens BEGIN READ ONLY only for a readOnly context", async () => {
    const { pool, sent } = recordingPool();
    await withRolledBackContext(pool, { staffUserId: STAFF, readOnly: true }, async () => "seen");
    await withRolledBackContext(pool, { staffUserId: STAFF }, async () => "seen");
    expect(sent.filter((sql) => sql.startsWith("BEGIN"))).toEqual(["BEGIN READ ONLY", "BEGIN"]);
  });

  it("opens one snapshot only for a repeatableRead context, read-only or not (ADR-739)", async () => {
    const { pool, sent } = recordingPool();
    await withRolledBackContext(pool, { staffUserId: STAFF, repeatableRead: true }, async () => "");
    await withRolledBackContext(
      pool,
      { staffUserId: STAFF, repeatableRead: true, readOnly: true },
      async () => "",
    );
    expect(sent.filter((sql) => sql.startsWith("BEGIN"))).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ",
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
    ]);
  });

  it("commits a read-only transaction like any other in withRequestContext", async () => {
    const { pool, sent } = recordingPool();
    const client = await pool.connect();
    const value = await withRequestContext(
      client,
      { staffUserId: STAFF, organizerId: PLAYER, readOnly: true },
      async () => "read",
    );
    await withRequestContext(client, { staffUserId: STAFF }, async () => "written");
    expect(value).toBe("read");
    expect(sent).toEqual(["BEGIN READ ONLY", "SET", "COMMIT", "BEGIN", "SET", "COMMIT"]);
  });
});
