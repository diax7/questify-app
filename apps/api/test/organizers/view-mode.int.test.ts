import { randomUUID } from "node:crypto";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORGANIZER_PREFIX } from "#src/route-access";
import { seedAnalytics } from "#test/support/analytics-seed";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Route = Readonly<{ method: string; url: string }>;

/** Routes support never reaches in a view (ADR-524): a 404 from the deny-by-default list, not from the handler. */
const REFUSED_IN_VIEW = ["GET /events/:eventId/codes", "GET /events/:eventId/rehearsal"];
/** The one read that needs a body: it names the members behind the phone numbers it is given. */
const READ_BY_POST = "POST /events/:eventId/bulk-awards/preview";
const ADMIN = "viewer@questify.test";

/** A page's "as of" times differ between two reads a moment apart; everything else must match. */
const timeless = (body: string) =>
  body.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})/g, "<time>");

/** The tables whose rows differ between two snapshots. */
const changed = (before: Record<string, string>, after: Record<string, string>) =>
  Object.keys(after).filter((name) => before[name] !== after[name]);

/**
 * The view as organizer over HTTP (T-712, ADR-521 to ADR-524), generated from the app's route inventory so a new
 * organizer route is covered without editing this file: every write answers 403 `support_view_only` and changes
 * nothing; every read answers without a server error, writes nothing, and shows what an edit grant shows. Both kinds of
 * visit leave the same record of what was read, and the organizer never learns which admin it was.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "view as organizer (every organizer route)",
  () => {
    let db: TestDatabase;
    let test: TestApp;
    let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
    let eventP: string;
    let adminCookie: string;
    let ownerCookie: string;
    let routes: Route[];

    const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
      (await db.owner.query<T>(sql, values)).rows;

    beforeAll(async () => {
      db = await createTestDatabase();
      test = await startApp(db);
      ids = await seedTwoTenants(db.owner);
      await owner(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
        [ids.orgA, await createStaff(db.owner, { email: "owner@view.test" })],
      );
      ownerCookie = await signInFully(test, "owner@view.test");
      // Before go-live, no rehearsal opened yet: a first read of the rehearsal card would write (review MAJOR 1).
      eventP =
        (
          await owner<{ id: string }>(
            `INSERT INTO event (organizer_id, join_code, name_en, name_ar, status, starts_at, ends_at)
           VALUES ($1, 'VIEWP1', 'Preview Fest', 'مهرجان المعاينة', 'scheduled', now() + interval '2 days',
                   now() + interval '4 days') RETURNING id`,
            [ids.orgA],
          )
        )[0]?.id ?? "";
      await seedAnalytics(db.owner, eventP);
      await createStaff(db.owner, { email: ADMIN, admin: true });
      adminCookie = await signInFully(test, ADMIN);
      routes = test.app.routeInventory
        .filter(
          (route) => route.url.startsWith(`${ORGANIZER_PREFIX}/`) || route.url === ORGANIZER_PREFIX,
        )
        .map(({ method, url }) => ({ method, url }));
    });
    afterAll(async () => {
      await test.close();
      await db.close();
    });

    const urlOf = (pattern: string, eventId = eventP, organizerId = ids.orgA) =>
      pattern
        .replace(":organizerId", organizerId)
        .replace(":eventId", eventId)
        .replace(/:[a-zA-Z]+/g, () => randomUUID());
    const call = (
      method: string,
      url: string,
      payload?: object,
      cookie = adminCookie,
    ): Promise<LightMyRequestResponse> =>
      test.app.inject({
        method: method as "GET",
        url,
        headers: withSession(cookie, { "idempotency-key": randomUUID() }),
        ...(payload === undefined ? {} : { payload }),
      });
    const open = async (kind: "view" | "edit", eventId = eventP) => {
      const answer = await call("POST", `/v1/admin/events/${eventId}/support`, {
        kind,
        reason: "Organizer asked for help with the dashboard",
      });
      expect(answer.statusCode, answer.body).toBe(201);
      return answer.json<{ grant: { grantId: string; kind: string } }>().grant;
    };
    const keyOf = (route: Route) => `${route.method} ${route.url.slice(ORGANIZER_PREFIX.length)}`;
    const reads = () => routes.filter((route) => route.method === "GET");
    const writes = () =>
      routes.filter((route) => route.method !== "GET" && route.method !== "HEAD");

    /**
     * Every public table's rows as one md5 each, read directly (review MINOR: not pg_stat counters). The view's own
     * bookkeeping is left out: its `support.viewed` audit rows and `support_view` throttle rows, and the sign-in's
     * session row, whose last-seen time any signed-in request moves.
     */
    const snapshot = async (): Promise<Record<string, string>> => {
      const tables = await owner<{ name: string }>(
        `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> 'staff_session' ORDER BY 1`,
      );
      const skip: Record<string, string> = {
        audit_log: "WHERE action <> 'support.viewed'",
        auth_throttle: "WHERE bucket <> 'support_view'",
      };
      const sums: Record<string, string> = {};
      for (const { name } of tables) {
        const [row] = await owner<{ sum: string }>(
          `SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS sum
         FROM "${name}" t ${skip[name] ?? ""}`,
        );
        sums[name] = row?.sum ?? "";
      }
      return sums;
    };

    it("covers the whole organizer surface (a guard against an empty sweep)", () => {
      expect(writes().length).toBeGreaterThan(100);
      expect(reads().length).toBeGreaterThan(40);
    });

    const viewAnswers = new Map<string, Readonly<{ status: number; body: string }>>();

    it("refuses every write under a view with 403 support_view_only, and changes nothing", async () => {
      const grant = await open("view");
      expect(grant.kind).toBe("view");
      const before = await snapshot();
      const wrong: string[] = [];
      for (const route of writes()) {
        const answer = await call(route.method, urlOf(route.url), {});
        if (
          answer.statusCode !== 403 ||
          answer.json<{ code?: string }>().code !== "support_view_only"
        ) {
          wrong.push(`${keyOf(route)} -> ${answer.statusCode} ${answer.body.slice(0, 120)}`);
        }
      }
      expect(wrong).toEqual([]);
      expect(changed(before, await snapshot())).toEqual([]);
    });

    it("answers every read without a server error, writing nothing, and logs it with ids only", async () => {
      const before = await snapshot();
      const broken: string[] = [];
      for (const route of reads()) {
        const answer = await call("GET", urlOf(route.url));
        viewAnswers.set(keyOf(route), { status: answer.statusCode, body: timeless(answer.body) });
        if (
          answer.statusCode >= 500 ||
          answer.json<{ code?: string }>().code === "support_view_only"
        ) {
          broken.push(`${keyOf(route)} -> ${answer.statusCode} ${answer.body.slice(0, 160)}`);
        }
      }
      expect(broken).toEqual([]);
      expect(changed(before, await snapshot())).toEqual([]);
      for (const key of REFUSED_IN_VIEW) {
        expect(viewAnswers.get(key)?.status ?? 404, key).toBe(404);
      }
      const logged = await owner<{ after: { route: string; ids: Record<string, string> } }>(
        "SELECT after FROM audit_log WHERE action = 'support.viewed' AND event_id = $1",
        [eventP],
      );
      expect(logged.length).toBeGreaterThan(20);
      for (const { after } of logged) {
        expect(Object.keys(after).toSorted()).toEqual(["ids", "route"]);
        expect(after.route).toMatch(/^GET \/[a-zA-Z0-9/:_-]+$/);
      }
      expect(JSON.stringify(logged)).not.toMatch(/@|example\.com|questify\.test|an1_/);
    });

    it("refuses the codes and the rehearsal card in a view, and opens nothing else of the organizer", async () => {
      for (const path of ["/codes", "/rehearsal"]) {
        expect(
          (await call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId${path}`))).statusCode,
        ).toBe(404);
      }
      expect(
        (await call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId`, ids.eventA))).statusCode,
      ).toBe(404);
      expect(
        (await call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId`, ids.eventB, ids.orgB)))
          .statusCode,
      ).toBe(404);
      expect((await call("GET", urlOf(`${ORGANIZER_PREFIX}/members`))).statusCode).toBe(404);
      const list = await call("GET", urlOf(`${ORGANIZER_PREFIX}/events`));
      expect(list.statusCode).toBe(200);
      expect(list.body).toContain(eventP);
      expect(list.body).not.toContain(ids.eventA);
    });

    it("answers a page's parallel reads all at once (review MAJOR 2)", async () => {
      const page = [
        "",
        "/quests",
        "/rewards",
        "/players",
        "/sponsors",
        "/analytics/participation",
      ].map((path) => call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId${path}`)));
      const statuses = (await Promise.all(page)).map((answer) => answer.statusCode);
      expect(statuses).toEqual([200, 200, 200, 200, 200, 200]);
    });

    it("shows on every read what an edit grant on the same event shows", async () => {
      const grant = await open("edit");
      expect(grant.kind).toBe("edit");
      const differ: string[] = [];
      for (const route of reads()) {
        const key = keyOf(route);
        if (REFUSED_IN_VIEW.includes(key)) {
          continue;
        }
        // A route with an id beyond the event gets a fresh random one per call: its status is compared, not its body.
        const extraIds = /:(?!organizerId|eventId)[a-zA-Z]+/.test(route.url);
        const seen = viewAnswers.get(key);
        const answer = await call("GET", urlOf(route.url));
        if (
          seen?.status !== answer.statusCode ||
          (!extraIds && seen.body !== timeless(answer.body))
        ) {
          differ.push(
            `${key}: view ${seen?.status} ${seen?.body.slice(0, 80)} / edit ${answer.statusCode}`,
          );
        }
      }
      expect(differ).toEqual([]);
      // Why the rehearsal card is refused in a view: before go-live its first read writes (review MAJOR 1).
      const before = await snapshot();
      const card = await call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId/rehearsal`));
      expect(card.statusCode).toBe(200);
      expect(changed(before, await snapshot()).length).toBeGreaterThan(0);
    });

    it("refuses writes for the view's kind only: an edit grant never answers support_view_only", async () => {
      const viewOnly: string[] = [];
      for (const route of writes()) {
        const answer = await call(route.method, urlOf(route.url), {});
        if (
          answer.statusCode === 403 &&
          answer.json<{ code?: string }>().code === "support_view_only"
        ) {
          viewOnly.push(keyOf(route));
        }
      }
      expect(viewOnly).toEqual([]);
    });

    it("logs an edit visit's reads like a view's, with what only an edit may open", async () => {
      for (const key of REFUSED_IN_VIEW) {
        const opened = await call("GET", urlOf(`${ORGANIZER_PREFIX}${key.slice("GET ".length)}`));
        expect(opened.statusCode, key).toBe(200);
      }
      const preview = await call(
        "POST",
        urlOf(`${ORGANIZER_PREFIX}/events/:eventId/bulk-awards/preview`),
        { lines: "+966500000901" },
      );
      expect(preview.statusCode, preview.body).toBe(200);
      const logged = async (kind: "view" | "edit") =>
        (
          await owner<{ route: string }>(
            `SELECT DISTINCT a.after->>'route' AS route
             FROM audit_log a JOIN support_grant g ON g.id::text = a.target_id
             WHERE a.action = 'support.viewed' AND a.event_id = $1 AND g.kind = $2`,
            [eventP, kind],
          )
        )
          .map((row) => row.route)
          .toSorted();
      const [inView, inEdit] = [await logged("view"), await logged("edit")];
      expect(inView.length).toBeGreaterThan(20);
      expect(inEdit).toEqual([...inView, ...REFUSED_IN_VIEW, READ_BY_POST].toSorted());
      const rows = await owner("SELECT * FROM audit_log WHERE action = 'support.viewed'");
      expect(JSON.stringify(rows)).not.toMatch(/500000901|@/);
    });

    it("holds an edit visit's reads at the same 240 a minute, and never its writes", async () => {
      await owner(
        `INSERT INTO auth_throttle (bucket, key, at)
         SELECT 'support_view', t.key, now() FROM (SELECT key FROM auth_throttle WHERE bucket = 'support_view' LIMIT 1) t,
                generate_series(1, 240)`,
      );
      const read = await call("GET", urlOf(`${ORGANIZER_PREFIX}/events/:eventId/quests`));
      expect(read.statusCode).toBe(429);
      expect(read.headers["retry-after"]).toBeDefined();
      const write = await call(
        "POST",
        urlOf(`${ORGANIZER_PREFIX}/events/:eventId/players/:enrollmentId/awards`),
        {},
      );
      expect(write.statusCode).toBe(400);
      await owner("DELETE FROM auth_throttle WHERE bucket = 'support_view'");
    });

    it("tells the organizer that Questify support gave points, never which admin", async () => {
      await owner(
        "UPDATE event SET status = 'live', starts_at = now() - interval '1 hour' WHERE id = $1",
        [eventP],
      );
      const [someone] = await owner<{ id: string }>(
        "SELECT id FROM enrollment WHERE event_id = $1 AND status = 'active' LIMIT 1",
        [eventP],
      );
      const award = await call(
        "POST",
        urlOf(`${ORGANIZER_PREFIX}/events/:eventId/players/${someone?.id}/awards`),
        { points: 5, reason: "The scanner was down" },
      );
      expect(award.statusCode, award.body).toBe(201);
      const naming: string[] = [];
      for (const route of reads()) {
        const url = urlOf(route.url.replace(":enrollmentId", someone?.id ?? ""));
        if ((await call("GET", url, undefined, ownerCookie)).body.includes(ADMIN)) {
          naming.push(keyOf(route));
        }
      }
      expect(naming).toEqual([]);
      const list = await call(
        "GET",
        urlOf(`${ORGANIZER_PREFIX}/events/:eventId/awards`),
        undefined,
        ownerCookie,
      );
      expect(list.statusCode, list.body).toBe(200);
      expect(list.body).toContain("questify-support");
    });
  },
);
