import { connect, type Socket } from "node:net";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  START_TIMEOUT_MS,
  bundleServer,
  startServerProcess,
  type ServerBundle,
  type ServerProcess,
} from "#test/support/server-process";
import {
  TEST_DATABASE_URL,
  connectAsOwner,
  createTestDatabase,
  type TestDatabase,
} from "#test/support/test-db";

/** Two servers, one after the other, and the database. */
const SETUP_TIMEOUT_MS = 2 * START_TIMEOUT_MS + 60_000;

/** A connection whose request never finishes arriving. */
async function openHalfRequest(target: ServerProcess): Promise<Socket> {
  const socket = connect(target.port, "127.0.0.1");
  socket.on("error", () => undefined);
  await new Promise<void>((resolve) => {
    socket.once("connect", () => resolve());
  });
  socket.write(
    "POST /v1/devices/codes HTTP/1.1\r\nhost: x\r\ncontent-type: application/json\r\ncontent-length: 100\r\n\r\n{",
  );
  // The server has read the headers once a second connection, opened later, has been answered.
  await fetch(`${target.origin}/healthz`);
  return socket;
}

/**
 * The real server, bundled and started as production starts it, while its database connections are cut and while it is
 * told to stop (ADR-846). A unit test cannot show that the process stays alive: this one asks the process.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the server process", () => {
  let db: TestDatabase;
  let blocker: Client;
  let bundle: ServerBundle;
  let server: ServerProcess;
  let stuck: ServerProcess;
  let slowUpload: Socket;

  beforeAll(async () => {
    // One after the other, so that whatever has started is known to afterAll even when the next step fails.
    db = await createTestDatabase();
    bundle = await bundleServer();
    blocker = await connectAsOwner(db);
    const settings = { DATABASE_URL: db.appUrl, DATABASE_POOL_SIZE: "4" };
    server = await startServerProcess(bundle, settings);
    stuck = await startServerProcess(bundle, settings);
    // Told to stop now, while a caller has sent only part of its request; the last test reads how it ended.
    slowUpload = await openHalfRequest(stuck);
    stuck.stop("SIGTERM");
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    // Whatever is missing here did not start, and the error that says so must stay the one that is read.
    slowUpload?.destroy();
    server?.stop("SIGKILL");
    stuck?.stop("SIGKILL");
    await Promise.all([server?.exited, stuck?.exited]);
    await blocker?.end();
    await Promise.all([db?.close(), bundle?.remove()]);
  });

  /** The API sessions waiting for a lock, without this file's own connection as the API's role. */
  async function waitingSessions(): Promise<number[]> {
    const { rows } = await db.owner.query<{ pid: number }>(
      `SELECT pid FROM pg_stat_activity
       WHERE datname = current_database() AND usename = 'questify_app' AND wait_event_type = 'Lock'`,
    );
    return rows.map((row) => row.pid);
  }

  const readEvents = () => fetch(`${server.origin}/v1/public/events`);

  /** Runs `work` while `count` reads of the public list wait for a lock this file holds. */
  async function whileBlocked<T>(count: number, work: (reads: Promise<Response>[]) => Promise<T>) {
    await blocker.query("BEGIN");
    try {
      await blocker.query("LOCK TABLE event IN ACCESS EXCLUSIVE MODE");
      const reads = Array.from({ length: count }, readEvents);
      await expect.poll(async () => (await waitingSessions()).length).toBeGreaterThanOrEqual(count);
      return await work(reads);
    } finally {
      await blocker.query("ROLLBACK");
    }
  }

  it("answers busy, stays up and serves the next request when the database ends its sessions", async () => {
    const answers = await whileBlocked(2, async (reads) => {
      const own = await db.app.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      await db.owner.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
         WHERE datname = current_database() AND usename = 'questify_app' AND pid <> $1`,
        [own.rows[0]?.pid],
      );
      return Promise.all(reads);
    });
    for (const answer of answers) {
      expect(answer.status).toBe(503);
      expect(answer.headers.get("retry-after")).toBe("2");
      expect(await answer.json()).toMatchObject({ code: "busy" });
    }
    expect((await readEvents()).status).toBe(200);
    expect(server.exitCode()).toBeUndefined();
    expect(server.output()).toContain('"event":"database.busy","code":"57P01"');
    expect(server.output()).not.toContain("Unhandled");
  });

  it("finishes the request in hand before it stops, and ends with 0", async () => {
    // Wrapped, or returning it would wait for the answer while the lock is still held.
    const held = await whileBlocked(1, async ([read]) => {
      server.stop("SIGTERM");
      await expect.poll(() => server.output()).toContain('"event":"server.stopping"');
      return { read };
    });
    expect((await held.read)?.status).toBe(200);
    expect(await server.exited).toBe(0);
  });

  it("cuts off a caller that never finishes, and still ends in order before its deadline", async () => {
    // At the deadline, 9 seconds after the signal, it would end with 1.
    expect(await stuck.exited).toBe(0);
    expect(stuck.output()).toContain('"event":"server.requests_cut"');
  });
});
