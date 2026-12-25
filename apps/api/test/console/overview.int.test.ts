import { randomBytes, randomUUID } from "node:crypto";
import {
  HEALTH_TILES,
  consoleOverviewAnswerSchema,
  consoleOverviewSchema,
  type ConsoleOverview,
  type ConsoleOverviewAnswer,
} from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OVERVIEW_CACHE_MS, createOverviewReader, type OverviewPart } from "#src/console/overview";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { questifyFixture, type QuestifyFixture } from "#test/support/questify";
import { TEST_DATABASE_URL, addMember } from "#test/support/test-db";

type Json = Record<string, unknown>;

const HOUR = 3_600_000;
/** A reader here waits for a part as long as it takes; what a slow one is answered is `last-good.test.ts`'s subject. */
const PATIENT = { waitMs: 60_000, firstMs: 60_000 };
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const minutesAgo = (at: string | null) => Math.round((Date.now() - Date.parse(at ?? "")) / 60_000);
/** What stands at `path` ("queues.content") of an answer. */
const valueAt = (answer: object, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => (value as Json)[key], answer);
const TRANSPORTS = {
  sms: true,
  promoSms: true,
  emailBackup: true,
  alertEmail: true,
  pushIos: true,
  pushAndroid: true,
} as const;

/**
 * The console's first page over HTTP (audit finding CP26, migration 0220): each queue counted as its own page counts
 * it, the live events by their busiest hour, the coming ones with their open checklist lines, the daily content that
 * runs out, the health tiles and what admins did last. It names no admin and no player and writes no audit entry.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("console overview over HTTP", () => {
  let f: QuestifyFixture;
  let test: TestApp;
  let adminId = "";
  let adminCookie = "";

  beforeAll(async () => {
    f = await questifyFixture();
    test = await startApp(f.db);
    adminId = await createStaff(f.db.owner, { email: "today@questify.test", admin: true });
    adminCookie = await signInFully(test, "today@questify.test");
  });
  afterAll(async () => {
    await test.close();
    await f.close();
  });

  const get = (path: string, cookie = adminCookie) =>
    test.app.inject({ method: "GET", url: `/v1/admin${path}`, headers: withSession(cookie) });
  const page = async <T = Json>(path: string): Promise<T> => {
    const answer = await get(path);
    expect(answer.statusCode, `${path} ${answer.body}`).toBe(200);
    return answer.json() as T;
  };
  /** A reader of its own, so nothing kept by the app's reader is answered; `clock` moves its time. */
  const readerAt = (
    clock: () => number = Date.now,
    unread: (part: OverviewPart, error: unknown) => void = () => undefined,
  ) => {
    const deps = { pool: test.pool, transports: TRANSPORTS };
    const reader = createOverviewReader(deps, clock, PATIENT);
    return (admin = adminId): Promise<ConsoleOverviewAnswer> => reader.read({ id: admin }, unread);
  };
  /** The same, for an answer that has every part. */
  const fresh = (clock?: () => number) => {
    const read = readerAt(clock);
    return async (): Promise<ConsoleOverview> => consoleOverviewSchema.parse(await read());
  };
  const today = (): Promise<ConsoleOverview> => fresh()();
  /** Runs `work` while the database has no function `door`: the part behind it cannot be read. */
  const without = async <T>(door: string, work: () => Promise<T>): Promise<T> => {
    await f.owner(`ALTER FUNCTION ${door} RENAME TO away_for_now`);
    try {
      return await work();
    } finally {
      await f.owner(`ALTER FUNCTION away_for_now RENAME TO ${door}`);
    }
  };
  const id = async (sql: string, values: unknown[] = []): Promise<string> =>
    (await f.owner<{ id: string }>(sql, values))[0]?.id ?? "";
  /** `n` new events of one phase, one after another (the owner's one connection takes one statement at a time). */
  const many = async (n: number, phase: "scheduled" | "live"): Promise<string[]> => {
    const made: string[] = [];
    for (let i = 0; i < n; i += 1) {
      made.push(await f.newEvent({ phase }));
    }
    return made;
  };

  const report = (target: string, minutes: number, urgent = false) =>
    id(
      `INSERT INTO content_report (target_kind, target_id, snapshot, reason, urgent, created_at, due_at)
       VALUES ('username', $1, '{"username": "seen_name"}', 'offensive', $2, $3, now()) RETURNING id`,
      [target, urgent, ago(minutes)],
    );
  const flag = async (enrollment: string, kind: string, minutes: number) =>
    id(
      `INSERT INTO flag (organizer_id, event_id, enrollment_id, kind, raised_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [f.ids.orgA, f.ids.eventA, enrollment, kind, ago(minutes)],
    );
  const suggestion = (player: string, minutes: number) =>
    id(
      `INSERT INTO ticket (player_id, kind, queue, body, idempotency_key, created_at)
       VALUES ($1, 'suggestion', 'questify', 'secret words', $2, $3) RETURNING id`,
      [player, randomUUID(), ago(minutes)],
    );
  const organizerNamed = (slug: string) =>
    id("INSERT INTO organizer (name, slug) VALUES ($1, $1) RETURNING id", [slug]);
  const wrote = (action: string, organizer: string | null = null, event: string | null = null) =>
    f.owner(
      `INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after)
       VALUES ('admin', $1, $2, $3, $4, 'organizer', $5, '{"reason": "A private reason"}')`,
      [adminId, organizer, event, action, randomUUID()],
    );
  const entries = async () =>
    (await f.owner<{ n: number }>("SELECT count(*)::int AS n FROM audit_log"))[0]?.n;

  describe("queues", () => {
    it("answers nothing waiting on an empty platform", async () => {
      const { queues } = await today();
      for (const key of ["activation", "features", "invitations", "flags", "tickets"] as const) {
        expect(queues[key], key).toEqual({ count: 0, oldestAt: null });
      }
      expect(queues.reports).toEqual({ count: 0, oldestAt: null, urgent: 0, dueAt: null });
    });

    it("counts each queue as its own page does, with the time of the oldest", async () => {
      const [one = "", two = "", three = ""] = await many(3, "scheduled");
      for (const [event, state, minutes] of [
        [one, "pending", 90],
        [two, "pending", 30],
        [three, "rejected", 500],
      ] as const) {
        await f.owner(
          `INSERT INTO event_activation_request (event_id, organizer_id, state, requested_at, note, decided_at)
           VALUES ($1, $2, $3, $4, CASE WHEN $3 = 'rejected' THEN 'No' END, CASE WHEN $3 = 'rejected' THEN now() END)`,
          [event, f.ids.orgA, state, ago(minutes)],
        );
        await f.owner(
          `INSERT INTO feature_request (organizer_id, event_id, feature, requested_by, requested_at)
           VALUES ($1, $2, 'bigScreen', $3, $4)`,
          [f.ids.orgA, event, adminId, ago(minutes)],
        );
        await f.owner(
          `INSERT INTO invitation_campaign (organizer_id, event_id, request_id, fingerprint, size, requested_at,
                                            state, admin_note, decided_at)
           VALUES ($1, $2, gen_random_uuid(), 'print', 50, $3, CASE WHEN $4 = 'pending' THEN 'requested' ELSE 'refused' END,
                   CASE WHEN $4 = 'pending' THEN NULL ELSE 'No' END, CASE WHEN $4 = 'pending' THEN NULL ELSE now() END)`,
          [f.ids.orgA, event, ago(minutes), state],
        );
      }
      // Granted since it was asked for: the request stays open, but its page leaves it out.
      await f.owner(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [three, f.ids.orgA],
      );
      const player = await f.newPlayer();
      const enrollment = await f.join(f.ids.eventA, player);
      const [first, second] = [randomUUID(), randomUUID()];
      await report(first, 200);
      await report(first, 10, true);
      const hurried = await report(second, 20);
      const done = await report(randomUUID(), 900);
      await f.owner(
        `UPDATE content_report SET status = 'dismissed', outcome = 'dismissed', handled_by = $2, handled_at = now(),
                                   due_at = created_at
         WHERE id = $1`,
        [done, adminId],
      );
      // Not the oldest one is the first to be due.
      await f.owner("UPDATE content_report SET due_at = $2 WHERE id = $1", [hurried, ago(5)]);
      await flag(enrollment, "burst", 70);
      await flag(enrollment, "impossible_speed", 5);
      const cleared = await flag(enrollment, "minigame", 800);
      await f.owner(
        "UPDATE flag SET status = 'cleared', resolution = 'cleared', resolved_at = now() WHERE id = $1",
        [cleared],
      );
      await suggestion(player, 45);
      await suggestion(player, 15);
      // One the event's own team still holds: not in Questify's queue.
      await f.owner(
        `INSERT INTO ticket (player_id, organizer_id, event_id, enrollment_id, kind, body, idempotency_key, created_at)
         VALUES ($1, $2, $3, $4, 'question', 'secret words', $5, $6)`,
        [player, f.ids.orgA, f.ids.eventA, enrollment, randomUUID(), ago(999)],
      );

      const { queues } = await today();
      const [activation, features, invitations, reports, flags, tickets] = await Promise.all([
        page<{ requests: unknown[] }>("/activation-requests"),
        page<{ requests: unknown[] }>("/feature-requests"),
        page<{ campaigns: { state: string }[] }>("/invitation-campaigns"),
        page<{ total: number; urgentTotal: number }>("/reports"),
        page<{ total: number }>("/flags"),
        page<{ counts: { open: number } }>("/tickets"),
      ]);
      expect(queues.activation.count).toBe(activation.requests.length);
      expect(queues.features.count).toBe(features.requests.length);
      expect(queues.invitations.count).toBe(
        invitations.campaigns.filter((campaign) => campaign.state === "requested").length,
      );
      expect(queues.reports).toMatchObject({ count: reports.total, urgent: reports.urgentTotal });
      expect(minutesAgo(queues.reports.dueAt ?? null)).toBe(5);
      expect(queues.flags.count).toBe(flags.total);
      expect(queues.tickets.count).toBe(tickets.counts.open);
      // Two of each wait, and the oldest is the one the test made first.
      expect(
        Object.fromEntries(
          (["activation", "features", "invitations", "reports", "flags", "tickets"] as const).map(
            (key) => [key, [queues[key].count, minutesAgo(queues[key].oldestAt)]],
          ),
        ),
      ).toEqual({
        activation: [2, 90],
        features: [2, 90],
        invitations: [2, 90],
        reports: [2, 200],
        flags: [2, 70],
        tickets: [2, 45],
      });
    });

    it("answers a queue's new number at once, while the shared part is still kept", async () => {
      const read = fresh();
      const before = await read();
      await suggestion(await f.newPlayer(), 1);
      const after = await read();
      expect(after.queues.tickets.count - before.queues.tickets.count).toBe(1);
    });
  });

  describe("live events", () => {
    it("answers the busiest eight that players can use, with their seats, limit and end", async () => {
      const busy = await f.newEvent({ phase: "live" });
      const quiet = await f.newEvent({ phase: "live", organizer: f.ids.orgB });
      await f.owner(
        "UPDATE event SET player_limit = 40, player_limit_mode = 'soft' WHERE id = $1",
        [busy],
      );
      const [one, two] = [await f.newPlayer(), await f.newPlayer()];
      await f.play(busy, one, 3);
      await f.play(busy, two, 1);
      const enrollment = await f.join(quiet, one);
      // An hour and a half ago: a point that no longer counts.
      await f.earn(quiet, enrollment, { at: ago(90) });

      const { live, liveTotal } = await today();
      expect(live[0]).toEqual({
        id: busy,
        name: { ar: "فعالية", en: expect.any(String) },
        organizer: { id: f.ids.orgA, name: "Najd Events" },
        players: 2,
        limit: 40,
        entriesHour: 4,
        endsAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      });
      expect(live.find((event) => event.id === quiet)).toMatchObject({
        organizer: { id: f.ids.orgB, name: "Tabuk Fest" },
        players: 1,
        limit: null,
        entriesHour: 0,
      });
      expect(liveTotal).toBe(live.length);

      const more = await many(8, "live");
      const grown = await today();
      expect(grown.live).toHaveLength(8);
      expect(grown.liveTotal).toBe(liveTotal + more.length);
    });

    it("leaves out an ended or suspended event, a paused organizer's and the App Review demo's", async () => {
      const organizer = await organizerNamed("paused");
      const demo = await organizerNamed("demo");
      const before = (await today()).liveTotal;
      const suspended = await f.newEvent({ phase: "live" });
      await f.newEvent({ phase: "live", organizer });
      const review = await f.newEvent({ phase: "live", organizer: demo });
      await f.newEvent({ phase: "ended" });
      expect((await today()).liveTotal).toBe(before + 3);
      await f.owner(
        "UPDATE event SET suspended_at = now(), suspended_by = $2, suspension_reason = 'For a test run' WHERE id = $1",
        [suspended, adminId],
      );
      await f.owner(
        `UPDATE organizer SET status = 'paused', suspended_at = now(), suspended_by = $2,
                              suspension_reason = 'For a test run' WHERE id = $1`,
        [organizer, adminId],
      );
      await f.owner(
        `INSERT INTO review_demo (organizer_id, event_id, contact, contact_key, contact_fp, created_by)
         VALUES ($1, $2, '+966500000730', $3, $4, $5)`,
        [demo, review, randomBytes(32), randomBytes(32), adminId],
      );
      expect((await today()).liveTotal).toBe(before);
    });
  });

  describe("coming events and daily content", () => {
    it("counts what the readiness page lists as blocked and names the next starts from now on", async () => {
      const [soon, late, passed] = [
        await f.newEvent({ phase: "scheduled" }),
        await f.newEvent({ phase: "scheduled" }),
        await f.newEvent({ phase: "scheduled" }),
      ];
      const start = async (event: string, hours: number, status: string) =>
        f.owner("UPDATE event SET starts_at = $2, status = $3 WHERE id = $1", [
          event,
          new Date(Date.now() + hours * HOUR),
          status,
        ]);
      await start(soon, 2, "scheduled");
      await start(late, 5, "scheduled");
      await start(passed, -1, "draft");

      const { soon: coming, queues } = await today();
      const { events } = await page<{
        events: { id: string; readiness: { counts: { blocking: number; warning: number } } }[];
      }>("/readiness");
      const countsOf = new Map(events.map((event) => [event.id, event.readiness.counts]));
      expect(countsOf.get(passed)?.blocking).toBeGreaterThan(0);
      expect(queues.readiness.count).toBe(
        events.filter((event) => event.readiness.counts.blocking > 0).length,
      );
      expect(queues.readiness.oldestAt).toBeNull();
      expect(queues.readiness.nextAt).toBe(coming[0]?.startsAt);
      expect(coming.slice(0, 2).map((event) => event.id)).toEqual([soon, late]);
      expect(coming.map((event) => event.id)).not.toContain(passed);
      expect(coming.length).toBeLessThanOrEqual(5);
      const counts = countsOf.get(soon);
      expect(coming[0]).toEqual({
        id: soon,
        name: { ar: "فعالية", en: expect.any(String) },
        organizer: { id: f.ids.orgA, name: "Najd Events" },
        startsAt: expect.stringMatching(/Z$/),
        open: (counts?.blocking ?? 0) + (counts?.warning ?? 0),
      });
    });

    it("counts the daily content that runs out as the Daily page warns of it", async () => {
      const day = new Date().toISOString().slice(0, 10);
      const { status } = await page<{
        status: { challenge: { warn: boolean }; word: Record<"ar" | "en", { warn: boolean }> };
      }>(`/daily?from=${day}&to=${day}`);
      const warned = [status.challenge, status.word.ar, status.word.en].filter((one) => one.warn);
      expect((await today()).queues.content).toEqual({ count: warned.length, oldestAt: null });
      expect(warned.length).toBeGreaterThan(0);
    });
  });

  it("answers the health page's tiles, the state of each alone", async () => {
    // The app's own reader goes without a part that a busy machine has not read yet.
    const health = await vi.waitFor(
      async () => consoleOverviewSchema.parse(await page("/overview")).health,
      { timeout: PATIENT.firstMs, interval: 200 },
    );
    const { tiles } = await page<{ tiles: { key: string; state: string }[] }>("/health");
    expect(health.map((tile) => tile.key)).toEqual([...HEALTH_TILES]);
    // The first tile is this moment's speed; the others read the same rows.
    expect(health.slice(1)).toEqual(tiles.slice(1).map(({ key, state }) => ({ key, state })));
    expect(Object.keys(health[0] ?? {}).toSorted()).toEqual(["key", "state"]);
  });

  describe("what admins did last", () => {
    it("answers eight entries, newest first, that say what and where and never who, whom or why", async () => {
      for (let i = 0; i < 9; i += 1) {
        await wrote("platform_settings.update");
      }
      await wrote("organizer.suspend", f.ids.orgA, f.ids.eventA);
      await wrote("console.organizers_read");
      const overview = await today();
      expect(overview.activity).toHaveLength(8);
      expect(overview.activity[0]).toEqual({
        id: expect.stringMatching(/^\d+$/),
        at: expect.stringMatching(/Z$/),
        action: "organizer.suspend",
        event: { id: f.ids.eventA, name: { ar: null, en: "Tech Fest" } },
        organizer: { id: f.ids.orgA, name: "Najd Events" },
      });
      expect(new Set(overview.activity.slice(1).map((entry) => entry.action))).toEqual(
        new Set(["platform_settings.update"]),
      );
      const text = JSON.stringify(overview);
      for (const hidden of [adminId, "today@questify.test", "A private reason", "secret words"]) {
        expect(text, hidden).not.toContain(hidden);
      }
    });

    it("writes no audit entry for a read, and its answer fits the shared shape", async () => {
      const before = await entries();
      const answer = await get("/overview");
      expect(answer.statusCode).toBe(200);
      expect(answer.headers["cache-control"]).toContain("no-store");
      expect(consoleOverviewAnswerSchema.parse(answer.json())).toEqual(answer.json());
      expect(await entries()).toBe(before);
    });
  });

  describe("the parts that are shared", () => {
    it("are kept for half a minute, then read again", async () => {
      let now = Date.now();
      const read = fresh(() => now);
      const before = await read();
      await f.newEvent({ phase: "live" });
      now += OVERVIEW_CACHE_MS - 1;
      expect(await read()).toMatchObject({ liveTotal: before.liveTotal, parts: before.parts });
      now += 1;
      const after = await read();
      expect(after.liveTotal).toBe(before.liveTotal + 1);
      const at = new Date(now).toISOString();
      expect(after.parts).toEqual({ live: at, soon: at, content: at, health: at });
    });

    it("are never answered to a caller the database refuses", async () => {
      const read = readerAt();
      await read();
      const editor = await addMember(f.db.owner, f.ids.orgA, "editor");
      const disabled = await createStaff(f.db.owner, {
        email: "gone@questify.test",
        admin: true,
        status: "disabled",
        passwordHash: "h",
      });
      for (const caller of [editor, disabled, randomUUID()]) {
        await expect(read(caller)).rejects.toMatchObject({ status: 404 });
      }
    });

    it.each([
      { part: "live", door: "console_live", brings: ["live", "liveTotal"] },
      { part: "soon", door: "readiness_soon", brings: ["soon", "queues.readiness"] },
      { part: "content", door: "daily_console", brings: ["queues.content"] },
      { part: "health", door: "console_health", brings: ["health"] },
    ] as const)(
      "fail alone: $part is named, never shown as nothing, and answers what it said last",
      async ({ part, door, brings }) => {
        let now = Date.now();
        const unread = vi.fn();
        const read = readerAt(() => now, unread);

        const never = await without(door, read);
        expect(never.parts[part]).toBeNull();
        expect(consoleOverviewAnswerSchema.parse(never)).toEqual(never);
        for (const path of brings) {
          expect(never).not.toHaveProperty(path);
        }
        expect(Object.values(never.parts).filter((at) => at === null)).toHaveLength(1);
        expect(unread.mock.calls).toEqual([[part, expect.objectContaining({ code: "42883" })]]);

        // The next to ask gets it at once, and from then on there is a last good value.
        const whole = consoleOverviewSchema.parse(await read());
        const at = new Date(now).toISOString();
        expect(whole.parts?.[part]).toBe(at);
        now += OVERVIEW_CACHE_MS;
        const later = consoleOverviewSchema.parse(await without(door, read));
        expect(later.parts?.[part]).toBe(at);
        for (const path of brings) {
          expect(later).toHaveProperty(path, valueAt(whole, path));
        }
        const others = Object.entries(later.parts ?? {}).filter(([name]) => name !== part);
        expect(new Set(others.map(([, time]) => time))).toEqual(
          new Set([new Date(now).toISOString()]),
        );
        expect(unread).toHaveBeenCalledTimes(2);
      },
    );
  });

  it("answers an organizer's owner 404", async () => {
    const owner = await createStaff(f.db.owner, { email: "owner@najd.test" });
    await f.owner(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
      [f.ids.orgA, owner],
    );
    const cookie = await signInFully(test, "owner@najd.test");
    for (const path of ["/overview", "/activity"]) {
      expect((await get(path, cookie)).statusCode, path).toBe(404);
    }
  });
});
