import { Client, type Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthKeys, generateToken, hashToken } from "#src/auth/keys";
import { loggerOptions } from "#src/app";
import { addressBucket } from "#src/auth/normalize";
import { createSessions } from "#src/auth/session";
import { touchSession } from "#src/auth/staff-store";
import { withPreIdentityContext } from "#src/db/pre-identity";
import { BUCKETS } from "#src/auth/throttle";
import {
  DASHBOARD_ORIGIN,
  PASSWORD,
  browserHeaders,
  createStaff,
  freshIp,
  postCode,
  postPassword,
  startApp,
  testConfig,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

const COOKIE_NAME = "__Host-qs_session";
const tokenOf = (cookie: string): string => cookie.split("=")[1] ?? "";

/** A promise and the function that settles it, for ordering two transactions in a test. */
function latch(): { promise: Promise<void>; resolve: () => void } {
  const settlers: Array<() => void> = [];
  const promise = new Promise<void>((settle) => {
    settlers.push(settle);
  });
  return { promise, resolve: () => settlers.forEach((settle) => settle()) };
}

describe.skipIf(TEST_DATABASE_URL === undefined)("staff sessions", () => {
  let db: TestDatabase;
  let test: TestApp;
  let counter = 0;
  const newEmail = (): string => {
    counter += 1;
    return `member${counter}@najd.sa`;
  };

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const owner = <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    db.owner.query<T>(sql, values).then((result) => result.rows);

  /** How many attempts a failure bucket holds for a key. */
  const failures = async (bucket: string, key: Buffer): Promise<number> =>
    (
      await owner<{ n: number }>(
        "SELECT count(*)::int AS n FROM auth_throttle WHERE bucket = $1 AND key = $2",
        [bucket, key],
      )
    )[0]?.n ?? -1;

  /** Creates a session with a token we know and the given age, bypassing the sign-in steps. */
  const seedSession = async (
    staffUserId: string,
    ago: { idleMinutes?: number; ageMinutes?: number; revoked?: boolean } = {},
  ): Promise<{ cookie: string; id: string }> => {
    const { token, hash } = generateToken();
    const rows = await owner<{ id: string }>(
      `INSERT INTO staff_session (staff_user_id, token_hash, created_at, last_seen_at, revoked_at)
       VALUES ($1, decode($2, 'hex'),
               now() - make_interval(secs => $3), now() - make_interval(secs => $4),
               CASE WHEN $5 THEN now() ELSE NULL END)
       RETURNING id`,
      [
        staffUserId,
        hash,
        (ago.ageMinutes ?? ago.idleMinutes ?? 0) * 60,
        (ago.idleMinutes ?? 0) * 60,
        ago.revoked === true,
      ],
    );
    return { cookie: `${COOKIE_NAME}=${token}`, id: rows[0]?.id ?? "" };
  };

  const me = (cookie: string, extra: Record<string, string> = {}) =>
    test.app.inject({ method: "GET", url: "/v1/staff/me", headers: withSession(cookie, extra) });

  const stateOf = async (id: string) =>
    (
      await owner<{ revoked_at: Date | null; last_seen_at: Date }>(
        "SELECT revoked_at, last_seen_at FROM staff_session WHERE id = $1",
        [id],
      )
    )[0];

  describe("expiry", () => {
    it("accepts a session just under the idle limit and ends one just over it", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const fresh = await seedSession(user, { idleMinutes: 29 });
      expect((await me(fresh.cookie)).statusCode).toBe(200);

      const stale = await seedSession(user, { idleMinutes: 31 });
      const response = await me(stale.cookie);
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ code: "session_expired" });
      expect((await stateOf(stale.id))?.revoked_at).not.toBeNull();
      expect((await me(stale.cookie)).statusCode).toBe(401);
    });

    it("clears the cookie with the same attributes it was set with when the session has ended", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const stale = await seedSession(user, { idleMinutes: 45 });
      const header = String((await me(stale.cookie)).headers["set-cookie"]);
      expect(header).toMatch(/^__Host-qs_session=;/);
      for (const attribute of ["Path=/", "HttpOnly", "Secure", "SameSite=Strict", "Max-Age=0"]) {
        expect(header).toContain(attribute);
      }
    });

    it("ends a session after its maximum age even if it was used a moment ago", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const old = await seedSession(user, { idleMinutes: 1, ageMinutes: 13 * 60 });
      expect((await me(old.cookie)).statusCode).toBe(401);
      const young = await seedSession(user, { idleMinutes: 1, ageMinutes: 11 * 60 });
      expect((await me(young.cookie)).statusCode).toBe(200);
    });

    it("gives platform admins shorter limits", async () => {
      const admin = await createStaff(db.owner, { email: newEmail(), admin: true });
      const regular = await createStaff(db.owner, { email: newEmail() });
      expect((await me((await seedSession(admin, { idleMinutes: 14 })).cookie)).statusCode).toBe(
        200,
      );
      expect((await me((await seedSession(admin, { idleMinutes: 16 })).cookie)).statusCode).toBe(
        401,
      );
      expect((await me((await seedSession(regular, { idleMinutes: 16 })).cookie)).statusCode).toBe(
        200,
      );
      expect(
        (await me((await seedSession(admin, { idleMinutes: 1, ageMinutes: 9 * 60 })).cookie))
          .statusCode,
      ).toBe(401);
    });

    it("applies the shorter admin limits the moment a user becomes an admin", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user, { idleMinutes: 20 });
      await owner("UPDATE staff_user SET platform_role = 'admin' WHERE id = $1", [user]);
      expect((await me(session.cookie)).statusCode).toBe(401);
    });

    it("ends the session of an account that was disabled", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user);
      expect((await me(session.cookie)).statusCode).toBe(200);
      await owner("UPDATE staff_user SET status = 'disabled' WHERE id = $1", [user]);
      expect((await me(session.cookie)).statusCode).toBe(401);
      expect((await stateOf(session.id))?.revoked_at).not.toBeNull();
    });

    it("refuses a revoked session", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user, { revoked: true });
      expect((await me(session.cookie)).statusCode).toBe(401);
    });

    it("writes last-seen at most once a minute", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const recent = await seedSession(user, { idleMinutes: 0.5 });
      const before = (await stateOf(recent.id))?.last_seen_at.getTime() ?? 0;
      await me(recent.cookie);
      expect((await stateOf(recent.id))?.last_seen_at.getTime()).toBe(before);

      const quiet = await seedSession(user, { idleMinutes: 5 });
      const quietBefore = (await stateOf(quiet.id))?.last_seen_at.getTime() ?? 0;
      await me(quiet.cookie);
      expect((await stateOf(quiet.id))?.last_seen_at.getTime()).toBeGreaterThan(quietBefore);
    });

    it("answers a request a page's timer made without counting it as activity (CP12)", async () => {
      const admin = await createStaff(db.owner, { email: newEmail(), admin: true });
      const session = await seedSession(admin, { idleMinutes: 14 });
      const before = (await stateOf(session.id))?.last_seen_at.getTime() ?? 0;
      const console = (value: string) =>
        test.app.inject({
          method: "GET",
          url: "/v1/admin/health",
          headers: withSession(session.cookie, { "x-questify-background": value }),
        });
      expect((await console("1")).statusCode).toBe(200);
      expect((await me(session.cookie, { "x-questify-background": "1" })).statusCode).toBe(200);
      expect((await stateOf(session.id))?.last_seen_at.getTime()).toBe(before);

      // Any other value is an ordinary request: it renews the session.
      expect((await console("0")).statusCode).toBe(200);
      expect((await stateOf(session.id))?.last_seen_at.getTime()).toBeGreaterThan(before);
    });

    it("ends an idle session for a timer's request like for any other", async () => {
      const admin = await createStaff(db.owner, { email: newEmail(), admin: true });
      const idle = await seedSession(admin, { idleMinutes: 16 });
      const response = await me(idle.cookie, { "x-questify-background": "1" });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ code: "session_expired" });
      expect((await stateOf(idle.id))?.revoked_at).not.toBeNull();
    });

    // T-599c: the dashboard's server reads one session in parallel (the event frame, the page, prefetches). A request
    // whose transaction began first touched after a later one had committed, so its `now()` was older than the row's
    // last-seen and the guard trigger refused it (check_violation, a 500 on any staff route).
    // Before the fix about half of these answered 500 (126 of 240 in a probe of 40 rounds).
    it("answers parallel reads of one session that is due a touch, all of them", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      for (let round = 0; round < 10; round += 1) {
        const due = await seedSession(user, { idleMinutes: 2, ageMinutes: 5 });
        const answers = await Promise.all(Array.from({ length: 6 }, () => me(due.cookie)));
        expect(answers.map((answer) => answer.statusCode)).toEqual(Array(6).fill(200));
      }
    });

    it("lets an older request's touch lose to a newer one that already committed, without an error", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const quiet = await seedSession(user, { idleMinutes: 5 });
      const lookup = { kind: "session", tokenHash: hashToken(tokenOf(quiet.cookie)) } as const;
      const first = new Client({ connectionString: db.appUrl });
      const second = new Client({ connectionString: db.appUrl });
      await Promise.all([first.connect(), second.connect()]);
      try {
        const firstBegan = latch();
        const secondCommitted = latch();
        const older = withPreIdentityContext(first, lookup, async () => {
          firstBegan.resolve();
          await secondCommitted.promise;
          await touchSession(first, quiet.id);
        });
        await firstBegan.promise;
        // A later transaction start, so the second request's now() is the newer one.
        await new Promise((resolve) => setTimeout(resolve, 20));
        await withPreIdentityContext(second, lookup, () => touchSession(second, quiet.id));
        const newest = (await stateOf(quiet.id))?.last_seen_at.getTime() ?? 0;
        secondCommitted.resolve();
        await expect(older).resolves.toBeUndefined();
        expect((await stateOf(quiet.id))?.last_seen_at.getTime()).toBe(newest);
      } finally {
        await Promise.all([first.end(), second.end()]);
      }
    });

    it("lets an older request's touch wait for a newer one still open, then re-check and lose, without an error", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const quiet = await seedSession(user, { idleMinutes: 5 });
      const lookup = { kind: "session", tokenHash: hashToken(tokenOf(quiet.cookie)) } as const;
      const first = new Client({ connectionString: db.appUrl });
      const second = new Client({ connectionString: db.appUrl });
      await Promise.all([first.connect(), second.connect()]);
      try {
        const pid = (await first.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0]
          ?.pid;
        const firstBegan = latch();
        const secondTouched = latch();
        const secondMayCommit = latch();
        const older = withPreIdentityContext(first, lookup, async () => {
          firstBegan.resolve();
          await secondTouched.promise;
          await touchSession(first, quiet.id);
        });
        await firstBegan.promise;
        // A later transaction start, so the second request's now() is the newer one.
        await new Promise((resolve) => setTimeout(resolve, 20));
        let newerNow = 0;
        const newer = withPreIdentityContext(second, lookup, async () => {
          await touchSession(second, quiet.id);
          const { rows } = await second.query<{ at: Date }>("SELECT now() AS at");
          newerNow = rows[0]?.at.getTime() ?? -1;
          secondTouched.resolve();
          await secondMayCommit.promise;
        });
        await secondTouched.promise;
        // The older touch is queued behind the newer one's row lock before that one commits.
        let waiting = false;
        for (let tries = 0; tries < 500 && !waiting; tries += 1) {
          const { rows } = await db.owner.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM pg_locks WHERE pid = $1 AND NOT granted",
            [pid],
          );
          waiting = (rows[0]?.n ?? 0) > 0;
          if (!waiting) await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(waiting).toBe(true);
        secondMayCommit.resolve();
        await newer;
        await expect(older).resolves.toBeUndefined();
        expect((await stateOf(quiet.id))?.last_seen_at.getTime()).toBe(newerNow);
      } finally {
        await Promise.all([first.end(), second.end()]);
      }
    });

    it("answers 401 for a cookie that is not a token at all", async () => {
      for (const value of ["", "x", "a".repeat(44), `${"a".repeat(42)}!`]) {
        expect((await me(`${COOKIE_NAME}=${value}`)).statusCode).toBe(401);
      }
    });
  });

  describe("what the session check answers", () => {
    it("says 'none' for a token that is not even shaped like one, without touching the database", async () => {
      const untouched = {
        connect: () => {
          throw new Error("the database must not be used");
        },
      } as unknown as Pool;
      for (const token of ["", "short", "a".repeat(44), `${"a".repeat(42)}!`]) {
        expect(await createSessions(untouched).authenticate(token)).toEqual({ kind: "none" });
      }
    });

    it("says 'none' for a well-formed token nobody holds", async () => {
      expect(await createSessions(test.pool).authenticate("A".repeat(43))).toEqual({
        kind: "none",
      });
    });

    it("says 'valid' with the account, and 'expired' for a revoked or stale session", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const live = await seedSession(user);
      const revoked = await seedSession(user, { revoked: true });
      const stale = await seedSession(user, { idleMinutes: 45 });
      const service = createSessions(test.pool);
      expect(await service.authenticate(tokenOf(live.cookie))).toMatchObject({
        kind: "valid",
        sessionId: live.id,
        account: { id: user, platformRole: "none", status: "active" },
      });
      expect(await service.authenticate(tokenOf(revoked.cookie))).toEqual({ kind: "expired" });
      expect(await service.authenticate(tokenOf(stale.cookie))).toEqual({ kind: "expired" });
    });

    it("answers a cookie that is not a session differently from a session that has ended", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const garbage = await me(`${COOKIE_NAME}=garbage`);
      expect(garbage.json()).toMatchObject({ code: "unauthenticated" });
      const unknown = await me(`${COOKIE_NAME}=${"A".repeat(43)}`);
      expect(unknown.json()).toMatchObject({ code: "unauthenticated" });
      const revoked = await me((await seedSession(user, { revoked: true })).cookie);
      expect(revoked.json()).toMatchObject({ code: "session_expired" });
      const nothing = await test.app.inject({
        method: "GET",
        url: "/v1/staff/me",
        headers: browserHeaders(),
      });
      expect(nothing.json()).toMatchObject({ code: "unauthenticated" });
    });
  });

  describe("signing out and the session list", () => {
    it("signs out: the session ends, the cookie is cleared, and the cookie no longer works", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user);
      const response = await test.app.inject({
        method: "POST",
        url: "/v1/staff/auth/sign-out",
        headers: withSession(session.cookie),
      });
      expect(response.statusCode).toBe(204);
      expect(String(response.headers["set-cookie"])).toContain("Max-Age=0");
      expect((await stateOf(session.id))?.revoked_at).not.toBeNull();
      expect((await me(session.cookie)).statusCode).toBe(401);
    });

    it("lists live sessions with the current one marked, and leaves out ended ones", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const current = await seedSession(user);
      const other = await seedSession(user, { idleMinutes: 3 });
      await seedSession(user, { revoked: true });
      await seedSession(user, { idleMinutes: 100 });
      const response = await test.app.inject({
        method: "GET",
        url: "/v1/staff/sessions",
        headers: withSession(current.cookie),
      });
      const { sessions } = response.json<{ sessions: Array<{ id: string; current: boolean }> }>();
      expect(sessions.map((session) => session.id).toSorted()).toEqual(
        [current.id, other.id].toSorted(),
      );
      expect(sessions.filter((session) => session.current).map((session) => session.id)).toEqual([
        current.id,
      ]);
    });

    it("ends another of the user's own sessions", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const current = await seedSession(user);
      const other = await seedSession(user);
      const response = await test.app.inject({
        method: "DELETE",
        url: `/v1/staff/sessions/${other.id}`,
        headers: withSession(current.cookie),
      });
      expect(response.statusCode).toBe(204);
      expect(response.headers["set-cookie"]).toBeUndefined();
      expect((await me(other.cookie)).statusCode).toBe(401);
      expect((await me(current.cookie)).statusCode).toBe(200);
    });

    it("clears the cookie when the user ends their current session", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const current = await seedSession(user);
      const response = await test.app.inject({
        method: "DELETE",
        url: `/v1/staff/sessions/${current.id}`,
        headers: withSession(current.cookie),
      });
      expect(response.statusCode).toBe(204);
      expect(String(response.headers["set-cookie"])).toContain("Max-Age=0");
    });

    it("answers 404 for a session that is someone else's, unknown, or already ended", async () => {
      const mine = await createStaff(db.owner, { email: newEmail() });
      const theirs = await createStaff(db.owner, { email: newEmail() });
      const current = await seedSession(mine);
      const foreign = await seedSession(theirs);
      const ended = await seedSession(mine, { revoked: true });
      for (const id of [foreign.id, "00000000-0000-4000-8000-000000000000", ended.id]) {
        const response = await test.app.inject({
          method: "DELETE",
          url: `/v1/staff/sessions/${id}`,
          headers: withSession(current.cookie),
        });
        expect(response.statusCode).toBe(404);
      }
      expect((await me(foreign.cookie)).statusCode).toBe(200);
    });

    it("rejects a session id that is not a UUID", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const current = await seedSession(user);
      const response = await test.app.inject({
        method: "DELETE",
        url: "/v1/staff/sessions/not-a-uuid",
        headers: withSession(current.cookie),
      });
      expect(response.statusCode).toBe(400);
    });

    it("keeps at most ten live sessions, ending the oldest when an eleventh opens", async () => {
      const email = newEmail();
      const user = await createStaff(db.owner, { email });
      const seeded = [];
      for (let index = 0; index < 10; index += 1) {
        seeded.push(await seedSession(user, { idleMinutes: 10 - index, ageMinutes: 100 - index }));
      }
      const first = await postPassword(test, email);
      const done = await postCode(
        test,
        first.json<{ challengeToken: string }>().challengeToken,
        test.mail.lastCode(email),
      );
      expect(done.statusCode).toBe(200);
      const live = await owner(
        "SELECT id FROM staff_session WHERE staff_user_id = $1 AND revoked_at IS NULL",
        [user],
      );
      expect(live).toHaveLength(10);
      expect((await stateOf(seeded[0]?.id ?? ""))?.revoked_at).not.toBeNull();
      expect((await stateOf(seeded[9]?.id ?? ""))?.revoked_at).toBeNull();
    });

    it("shows only the caller's own memberships", async () => {
      const first = await createStaff(db.owner, { email: newEmail() });
      const second = await createStaff(db.owner, { email: newEmail() });
      const org = await owner<{ id: string }>(
        "INSERT INTO organizer (name, slug) VALUES ('Org One', 'org-one') RETURNING id",
      );
      const other = await owner<{ id: string }>(
        "INSERT INTO organizer (name, slug) VALUES ('Org Two', 'org-two') RETURNING id",
      );
      await owner(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')",
        [org[0]?.id, first, other[0]?.id, second],
      );
      const response = await me((await seedSession(first)).cookie);
      expect(response.json<{ memberships: Array<{ organizerId: string }> }>().memberships).toEqual([
        {
          organizerId: org[0]?.id,
          organizerName: "Org One",
          role: "owner",
          eventScope: null,
          suspension: null,
          legalPending: [],
        },
      ]);
    });
  });

  describe("cross-site requests", () => {
    it("refuses a state-changing cookie request without the dashboard's Origin", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user);
      for (const origin of [
        undefined,
        "https://evil.example",
        `${DASHBOARD_ORIGIN}.evil.example`,
      ]) {
        const response = await test.app.inject({
          method: "POST",
          url: "/v1/staff/auth/sign-out",
          headers: {
            cookie: session.cookie,
            "x-forwarded-for": "198.51.100.1",
            ...(origin ? { origin } : {}),
          },
        });
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({ code: "csrf_rejected" });
      }
      expect((await me(session.cookie)).statusCode).toBe(200);
    });

    it("lets a plain read through from any origin, and a sign-in step from no origin", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const session = await seedSession(user);
      expect((await me(session.cookie, { origin: "https://elsewhere.example" })).statusCode).toBe(
        200,
      );
      const noOrigin = await test.app.inject({
        method: "POST",
        url: "/v1/staff/auth/password",
        headers: { "x-forwarded-for": "198.51.100.2" },
        payload: { email: "nobody@najd.sa", password: PASSWORD },
      });
      expect(noOrigin.statusCode).toBe(401);
    });

    it("refuses a sign-in step from a different origin", async () => {
      const response = await postPassword(test, "nobody@najd.sa", PASSWORD, {
        origin: "https://evil.example",
      });
      expect(response.statusCode).toBe(403);
    });
  });

  describe("what the logs hold", () => {
    it("records the sign-in events with the request id, and none of the secrets or addresses", async () => {
      const lines: string[] = [];
      const logged = await startApp(db, {
        ...loggerOptions(testConfig()),
        level: "debug",
        stream: { write: (line: string) => void lines.push(line) },
      });
      try {
        const email = newEmail();
        const password = ["a", "distinctive", "test", "phrase", "for", "the", "log", "check"].join(
          " ",
        );
        const clientAddress = "198.51.100.77";
        const header = { "x-forwarded-for": clientAddress };
        await createStaff(db.owner, { email, password });
        const first = await postPassword(logged, email, password, header);
        const { challengeToken } = first.json<{ challengeToken: string }>();
        const done = await postCode(logged, challengeToken, logged.mail.lastCode(email), header);
        const cookieValue = String(done.headers["set-cookie"]).split(";")[0]?.split("=")[1] ?? "";
        await logged.app.inject({
          method: "GET",
          url: "/v1/staff/me",
          headers: withSession(`${COOKIE_NAME}=${cookieValue}`, header),
        });
        const text = lines.join("\n");
        expect(text).toContain("staff.password_ok");
        expect(text).toContain("staff.session_opened");
        expect(text).toMatch(/"addr":"[0-9a-f]{12}"/);
        expect(text).toContain(String(first.headers["x-request-id"]));
        for (const secret of [
          password,
          challengeToken,
          cookieValue,
          email,
          clientAddress,
          "127.0.0.1",
          "remoteAddress",
        ]) {
          expect(text, `log contains ${secret.slice(0, 8)}`).not.toContain(secret);
        }
      } finally {
        await logged.close();
      }
    });
  });

  const send = (cookie: string, method: "POST" | "DELETE", url: string, payload?: object) =>
    test.app.inject({
      method,
      url,
      headers: withSession(
        cookie,
        method === "POST" ? { "idempotency-key": crypto.randomUUID() } : {},
      ),
      ...(payload === undefined ? {} : { payload }),
    });

  describe("ending other sessions after a fresh code (T-810c, ASVS V7.5.2)", () => {
    it("asks a session older than 10 minutes for an emailed code, then ends the others", async () => {
      const email = newEmail();
      const user = await createStaff(db.owner, { email });
      const here = await seedSession(user, { ageMinutes: 11 });
      const laptop = await seedSession(user, { ageMinutes: 30 });
      const listed = await send(here.cookie, "DELETE", `/v1/staff/sessions/${laptop.id}`);
      expect([listed.statusCode, listed.json<{ code: string }>().code]).toEqual([
        403,
        "reauth_required",
      ]);
      const others = await send(here.cookie, "POST", "/v1/staff/sessions/end-others", {});
      expect(others.statusCode).toBe(403);
      const asked = await send(here.cookie, "POST", "/v1/staff/reauth/code", {});
      expect(asked.statusCode).toBe(202);
      const { challengeToken } = asked.json<{ challengeToken: string }>();
      const fromLaptop = await send(laptop.cookie, "POST", "/v1/staff/reauth/verify", {
        challengeToken,
        code: test.mail.lastCode(email),
      });
      expect(fromLaptop.statusCode).toBe(410);
      const confirmed = await send(here.cookie, "POST", "/v1/staff/reauth/verify", {
        challengeToken,
        code: test.mail.lastCode(email),
      });
      expect(confirmed.statusCode).toBe(200);
      const sessions = await test.app.inject({
        method: "GET",
        url: "/v1/staff/sessions",
        headers: withSession(here.cookie),
      });
      expect(sessions.json<{ freshUntil: string | null }>().freshUntil).not.toBeNull();
      const ended = await send(here.cookie, "POST", "/v1/staff/sessions/end-others", {});
      expect([ended.statusCode, ended.json<{ ended: number }>().ended]).toEqual([200, 1]);
      expect((await stateOf(laptop.id))?.revoked_at).not.toBeNull();
      expect((await me(here.cookie)).statusCode).toBe(200);
    });

    it("tells a wrong code from a right one, and answers how long the session stays fresh", async () => {
      const email = newEmail();
      const user = await createStaff(db.owner, { email });
      const here = await seedSession(user, { ageMinutes: 11 });
      const asked = await send(here.cookie, "POST", "/v1/staff/reauth/code", {});
      const { challengeToken, expiresInSeconds } = asked.json<{
        challengeToken: string;
        expiresInSeconds: number;
      }>();
      expect(expiresInSeconds).toBe(600);
      expect(test.mail.to(email).at(-1)?.text).toContain("It is valid for 10 minutes.");
      const code = test.mail.lastCode(email);
      const verify = (typed: string) =>
        send(here.cookie, "POST", "/v1/staff/reauth/verify", { challengeToken, code: typed });
      const wrong = await verify(code === "000000" ? "111111" : "000000");
      expect([wrong.statusCode, wrong.json<{ code: string }>().code]).toEqual([
        422,
        "invalid_code",
      ]);
      expect(wrong.json<{ details: { attemptsLeft: number } }>().details.attemptsLeft).toBe(4);
      const right = await verify(code);
      expect(right.statusCode).toBe(200);
      const freshFor = Date.parse(right.json<{ freshUntil: string }>().freshUntil) - Date.now();
      expect(freshFor).toBeGreaterThan(9 * 60_000);
      expect(freshFor).toBeLessThanOrEqual(10 * 60_000);
    });

    it("counts each wrong code in the sign-in failure windows and a right one not", async () => {
      const email = newEmail();
      const user = await createStaff(db.owner, { email });
      const here = await seedSession(user, { ageMinutes: 11 });
      const { challengeToken } = (
        await send(here.cookie, "POST", "/v1/staff/reauth/code", {})
      ).json<{ challengeToken: string }>();
      const code = test.mail.lastCode(email);
      const wrongCode = code === "000000" ? "111111" : "000000";
      const keys = createAuthKeys(testConfig().auth.secret);
      const ip = freshIp();
      const verify = (typed: string) =>
        test.app.inject({
          method: "POST",
          url: "/v1/staff/reauth/verify",
          headers: withSession(here.cookie, {
            "idempotency-key": crypto.randomUUID(),
            "x-forwarded-for": ip,
          }),
          payload: { challengeToken, code: typed },
        });

      expect((await verify(wrongCode)).statusCode).toBe(422);
      expect((await verify(wrongCode)).statusCode).toBe(422);
      expect(await failures(BUCKETS.failEmail, keys.emailKey(email))).toBe(2);
      expect(await failures(BUCKETS.failAddress, keys.addressKey(addressBucket(ip)))).toBe(2);

      expect((await verify(code)).statusCode).toBe(200);
      expect(await failures(BUCKETS.failEmail, keys.emailKey(email))).toBe(2);
    });

    it("holds a second code inside a minute and the hour's sixth, answers 503 when the email fails, and logs each", async () => {
      const lines: string[] = [];
      const logged = await startApp(db, {
        ...loggerOptions(testConfig()),
        level: "debug",
        stream: { write: (line: string) => void lines.push(line) },
      });
      const keys = createAuthKeys(testConfig().auth.secret);
      const ask = (cookie: string) =>
        logged.app.inject({
          method: "POST",
          url: "/v1/staff/reauth/code",
          headers: withSession(cookie, { "idempotency-key": crypto.randomUUID() }),
          payload: {},
        });
      try {
        const resender = await seedSession(await createStaff(db.owner, { email: newEmail() }), {
          ageMinutes: 11,
        });
        expect((await ask(resender.cookie)).statusCode).toBe(202);
        const again = await ask(resender.cookie);
        expect([again.statusCode, again.json<{ code: string }>().code]).toEqual([
          429,
          "too_many_attempts",
        ]);
        expect(Number(again.headers["retry-after"])).toBeGreaterThan(0);
        expect(Number(again.headers["retry-after"])).toBeLessThanOrEqual(60);

        const busyEmail = newEmail();
        const busy = await createStaff(db.owner, { email: busyEmail });
        await owner(
          `INSERT INTO auth_throttle (bucket, key, at)
           SELECT 'challenge_user', $1, clock_timestamp() FROM generate_series(1, 5)`,
          [keys.userKey(busy)],
        );
        const capped = await ask((await seedSession(busy, { ageMinutes: 11 })).cookie);
        expect(capped.statusCode).toBe(429);
        expect(logged.mail.to(busyEmail)).toHaveLength(0);

        logged.mail.failing = true;
        const failed = await ask(
          (
            await seedSession(await createStaff(db.owner, { email: newEmail() }), {
              ageMinutes: 11,
            })
          ).cookie,
        );
        expect([failed.statusCode, failed.json<{ code: string }>().code]).toEqual([
          503,
          "email_unavailable",
        ]);

        const events = lines
          .map((line) => JSON.parse(line) as Record<string, unknown>)
          .filter((line) => typeof line["event"] === "string" && line["event"].includes("staff."));
        const named = (event: string) => events.filter((line) => line["event"] === event);
        expect(named("staff.reauth_code_sent")).toHaveLength(1);
        expect(named("staff.reauth_throttled")).toHaveLength(2);
        expect(named("staff.email_unavailable")).toEqual([
          expect.objectContaining({ reason: "EmailSendError" }),
        ]);
        expect(lines.join("\n")).not.toContain(busyEmail);
      } finally {
        await logged.close();
      }
    });

    it("signs this session out with no code, and answers 404 for another person's session", async () => {
      const user = await createStaff(db.owner, { email: newEmail() });
      const stranger = await createStaff(db.owner, { email: newEmail() });
      const here = await seedSession(user, { ageMinutes: 20 });
      const theirs = await seedSession(stranger, { ageMinutes: 1 });
      expect(
        (await send(here.cookie, "DELETE", `/v1/staff/sessions/${theirs.id}`)).statusCode,
      ).toBe(404);
      expect((await stateOf(theirs.id))?.revoked_at).toBeNull();
      expect((await send(here.cookie, "DELETE", `/v1/staff/sessions/${here.id}`)).statusCode).toBe(
        204,
      );
      expect((await me(here.cookie)).statusCode).toBe(401);
    });

    it("answers 401 on the new session routes without a session", async () => {
      for (const url of [
        "/v1/staff/sessions/end-others",
        "/v1/staff/reauth/code",
        "/v1/staff/reauth/verify",
      ]) {
        const answer = await test.app.inject({
          method: "POST",
          url,
          headers: browserHeaders(),
          payload: {},
        });
        expect(answer.statusCode, url).toBe(401);
      }
    });
  });
});
