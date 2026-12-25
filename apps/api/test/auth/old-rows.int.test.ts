import { randomUUID } from "node:crypto";
import { Pool, type Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { OLD_ATTEMPTS_PART } from "#src/auth/old-rows";
import { BUCKETS } from "#src/auth/throttle";
import { startLifecycleTick, type LifecycleTick } from "#src/events/tick";
import { addAttempts, countAttempts } from "#test/support/attempts";
import { createStaff, postPassword, startApp, type TestApp } from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  connectAsOwner,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Logged = Record<string, unknown> & { event?: unknown };

const window = (name: string) => ({
  bucket: BUCKETS.failEmail,
  key: Buffer.from(name.padEnd(32, ".")),
});
const HOUR = 3600;

const says = (logged: Logged[], event: string) =>
  expect.poll(() => logged.find((line) => line.event === event), { timeout: 20_000 });

/**
 * The clean-up of staff sign-in and of the counted attempts (ADR-850): the server does it by itself, a part at a time,
 * and nobody's sign-in does it, waits for it or fails with it.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("clearing old sign-in rows", () => {
  let db: TestDatabase;
  let pool: Pool;
  let test: TestApp;
  let other: Client;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let staff: string;
  let tick: LifecycleTick | undefined;

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    staff = await createStaff(db.owner, { email: "old-rows@questify.test" });
    // The API waits 2 s for a lock; a short wait here keeps the tests quick.
    pool = new Pool({ connectionString: db.appUrl, max: 2, options: "-c lock_timeout=250" });
    test = await startApp(db);
    other = await connectAsOwner(db);
  });
  afterEach(async () => {
    await tick?.stop();
    tick = undefined;
  });
  afterAll(async () => {
    await other.end();
    await test.close();
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  /** Starts the server's own tick and answers what it logs. */
  const running = () => {
    const logged: Logged[] = [];
    tick = startLifecycleTick({
      pool,
      intervalMs: 20,
      log: (_level, fields) => logged.push(fields),
    });
    return logged;
  };

  /** One row of each kind made `days` ago, named so the test can look for it. */
  const leave = async (name: string, days: number) => {
    await owner(
      `INSERT INTO staff_login_challenge (staff_user_id, token_hash, code_hash, expires_at, created_at)
       VALUES ($1, sha256($2), sha256('c'), now() - make_interval(days => $3) + interval '5 minutes',
               now() - make_interval(days => $3))`,
      [staff, Buffer.from(name), days],
    );
    await owner(
      `INSERT INTO staff_password_reset (staff_user_id, token_hash, expires_at, created_at)
       VALUES ($1, sha256($2), now() - make_interval(days => $3) + interval '30 minutes',
               now() - make_interval(days => $3))`,
      [staff, Buffer.from(name), days],
    );
    await owner(
      `INSERT INTO staff_signup (token_hash, code_hash, email, organizer_name, accepted_terms, accepted_dpa,
                                 accepted_content, expires_at, created_at)
       VALUES (sha256($1), sha256('c'), $2, 'Unfinished', '1', '1', '1',
               now() - make_interval(days => $3) + interval '10 minutes', now() - make_interval(days => $3))`,
      [Buffer.from(name), `${name}@questify.test`, days],
    );
    await owner(
      `INSERT INTO operator_invite (organizer_id, event_id, kind, label, abilities, created_by, email, expires_at)
       VALUES ($1, $2, 'email', $3, '{scan_quests}', $4, $5, now() + interval '1 day' - make_interval(days => $6))`,
      [ids.orgA, ids.eventA, name, staff, `${name}@questify.test`, days],
    );
  };
  /** A session of `staff`, last used and perhaps ended so many days ago. */
  const session = (name: string, seenDays: number, endedDays: number | null = null) =>
    owner(
      `INSERT INTO staff_session (staff_user_id, token_hash, created_at, last_seen_at, revoked_at)
       VALUES ($1, sha256($2), now() - interval '90 days', now() - make_interval(days => $3),
               now() - make_interval(days => $4))`,
      [staff, Buffer.from(name), seenDays, endedDays],
    );
  const left = async (table: string, name: string) =>
    (await owner(`SELECT 1 FROM ${table} WHERE token_hash = sha256($1)`, [Buffer.from(name)]))
      .length;
  const inviteEmail = async (name: string) =>
    (await owner("SELECT email FROM operator_invite WHERE label = $1", [name]))[0]?.["email"];
  const kinds = async (name: string) => ({
    code: await left("staff_login_challenge", name),
    link: await left("staff_password_reset", name),
    signUp: await left("staff_signup", name),
    inviteEmail: await inviteEmail(name),
  });

  it("removes what is past its time though nobody signs in, and keeps the rest", async () => {
    await leave("two-days", 2);
    await leave("today", 0);
    await session("ended-long-ago", 60, 60);
    await session("unused-for-40-days", 40);
    await session("ended-last-week", 7, 7);
    await session("in-use", 0);
    await addAttempts(db.owner, window("yesterday"), 3, 25 * HOUR);
    await addAttempts(db.owner, window("yesterday"), 2, 23 * HOUR);
    const logged = running();
    await says(logged, "staff.swept").toEqual({ event: "staff.swept", count: 6 });
    await says(logged, "limits.swept").toEqual({ event: "limits.swept", count: 3 });
    expect(await kinds("two-days")).toEqual({ code: 0, link: 0, signUp: 0, inviteEmail: null });
    expect(await kinds("today")).toEqual({
      code: 1,
      link: 1,
      signUp: 1,
      inviteEmail: "today@questify.test",
    });
    const sessions = await owner(
      `SELECT n.name FROM unnest($1::text[]) n(name) JOIN staff_session s ON s.token_hash = sha256(n.name::bytea)
       ORDER BY n.name`,
      [["ended-long-ago", "unused-for-40-days", "ended-last-week", "in-use"]],
    );
    expect(sessions).toEqual([{ name: "ended-last-week" }, { name: "in-use" }]);
    expect(await countAttempts(db.owner, window("yesterday"))).toBe(2);
  });

  it("clears more old attempts than one part holds in one run", async () => {
    const many = 2 * OLD_ATTEMPTS_PART + 5;
    await addAttempts(db.owner, window("a busy day"), many, 25 * HOUR);
    await says(running(), "limits.swept").toEqual({ event: "limits.swept", count: many });
    expect(await countAttempts(db.owner, window("a busy day"))).toBe(0);
  });

  it("leaves an organizer's sign-in alone: it neither clears nor waits for rows that can't go", async () => {
    const email = `held-${randomUUID()}@questify.test`;
    await createStaff(db.owner, { email });
    const held = window("held");
    await addAttempts(db.owner, held, 1, 25 * HOUR);
    await other.query("BEGIN");
    await other.query("SELECT 1 FROM auth_throttle WHERE key = $1 FOR UPDATE", [held.key]);
    try {
      expect((await postPassword(test, email)).statusCode).toBe(200);
      expect(await countAttempts(db.owner, held)).toBe(1);
      const logged = running();
      await says(logged, "limits.sweep_failed").toEqual({
        event: "limits.sweep_failed",
        reason: "error",
        code: "55P03",
      });
      await other.query("COMMIT");
      // Not in ten minutes: a clean-up that failed is tried again in the next run.
      await says(logged, "limits.swept").toEqual({ event: "limits.swept", count: 1 });
    } finally {
      await other.query("ROLLBACK");
    }
  });
});
