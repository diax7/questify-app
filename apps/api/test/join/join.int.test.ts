import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthKeys } from "#src/auth/keys";
import { addressBucket } from "#src/auth/normalize";
import { JOIN_CODE_MISSES } from "#src/join/join";
import { PUBLIC_LIST_LIMIT } from "#src/join/routes";
import { freshIp, startApp, testConfig, type TestApp } from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;

/**
 * Joining over HTTP (T-111): the public list, the join card by code, an event's quests before sign-in, the join itself
 * and the switcher's list; wrong codes are throttled per address and per player, right ones cost nothing.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("joining an event", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    ids = await seedTwoTenants(db.owner);
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;

  type EventSpec = {
    organizer?: string;
    access?: "public" | "unlisted" | "private";
    status?: string;
    methods?: string[];
    startsIn?: string;
    endsIn?: string;
  };

  const newEvent = async (spec: EventSpec = {}): Promise<{ id: string; code: string }> => {
    counter += 1;
    const code = `HJ${String(counter).padStart(4, "0")}`;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_ar, name_en, venue_en, status, access, join_methods, starts_at,
                          ends_at)
       VALUES ($1, $2, 'مهرجان', 'Join Fest', 'Hall 3', $3, $4, $5, now() + $6::interval, now() + $7::interval)
       RETURNING id`,
      [
        spec.organizer ?? ids.orgA,
        code,
        spec.status ?? "live",
        spec.access ?? "public",
        spec.methods ?? ["code", "qr", "link"],
        spec.startsIn ?? "-1 hour",
        spec.endsIn ?? "1 day",
      ],
    );
    return { id: event?.id ?? "", code };
  };

  /** A player with a bearer session. */
  const newPlayer = async (): Promise<{ id: string; token: string }> => {
    counter += 1;
    const [made] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`join_http_${counter}`],
    );
    const id = made?.id ?? "";
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [id, createHash("sha256").update(token).digest()],
    );
    return { id, token };
  };

  const get = (url: string, ip = freshIp(), token?: string) =>
    test.app.inject({
      method: "GET",
      url,
      headers: {
        "x-forwarded-for": ip,
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      },
    });
  const join = (token: string, payload: object, ip = freshIp()) =>
    test.app.inject({
      method: "POST",
      url: "/v1/join",
      headers: { authorization: `Bearer ${token}`, "x-forwarded-for": ip },
      payload: { via: "code", cardVersion: "0.2", ...payload },
    });

  const keys = createAuthKeys(testConfig().auth.secret);
  /** Puts `count` attempts of an address in a bucket, all of them `secondsAgo` old, without making the requests. */
  const attemptsOf = (bucket: string, key: Buffer, count: number, secondsAgo = 0) =>
    owner(
      `INSERT INTO auth_throttle (bucket, key, at)
       SELECT $1, $2, now() - make_interval(secs => $4) - n * interval '1 microsecond' FROM generate_series(1, $3) AS n`,
      [bucket, key, count, secondsAgo],
    );
  const attemptsFrom = (bucket: string, ip: string, count: number, secondsAgo = 0) =>
    attemptsOf(bucket, keys.addressKey(addressBucket(ip)), count, secondsAgo);
  const wrongCodesFrom = (ip: string, count: number, secondsAgo = 0) =>
    attemptsFrom("join_code_miss", ip, count, secondsAgo);
  /** The wrong codes counted against an address now. */
  const countedFrom = async (ip: string): Promise<number> =>
    (
      await owner<{ n: number }>(
        "SELECT count(*)::int AS n FROM auth_throttle WHERE bucket = 'join_code_miss' AND key = $1",
        [keys.addressKey(addressBucket(ip))],
      )
    )[0]?.n ?? 0;

  describe("the public list", () => {
    it("shows only public events that list themselves, page by page", async () => {
      const listed = [
        await newEvent({ methods: ["code", "public_list"] }),
        await newEvent({
          methods: ["public_list"],
          status: "scheduled",
          startsIn: "1 day",
          endsIn: "2 days",
        }),
        await newEvent({
          methods: ["public_list"],
          status: "scheduled",
          startsIn: "2 days",
          endsIn: "3 days",
        }),
      ];
      const hidden = [
        await newEvent(),
        await newEvent({ access: "unlisted" }),
        await newEvent({ access: "private" }),
      ];
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const page = await get(
          `/v1/public/events?limit=2${cursor === null ? "" : `&cursor=${cursor}`}`,
        );
        expect(page.statusCode).toBe(200);
        const body = page.json<{ events: { id: string }[]; nextCursor: string | null }>();
        expect(body.events.length).toBeLessThanOrEqual(2);
        seen.push(...body.events.map((event) => event.id));
        pages += 1;
        expect(body.nextCursor === null, `page ${pages}`).toBe(body.events.length < 2);
        cursor = body.nextCursor;
      } while (cursor !== null);
      expect(pages).toBe(2);
      expect(seen).toEqual(listed.map((event) => event.id));
      for (const event of hidden) {
        expect(seen).not.toContain(event.id);
      }
      const [first] = (await get("/v1/public/events")).json<{ events: Row[] }>().events;
      expect(first).toEqual({
        id: listed[0]?.id,
        joinCode: listed[0]?.code,
        name: { ar: "مهرجان", en: "Join Fest" },
        venue: { ar: null, en: "Hall 3" },
        kind: "physical",
        timezone: "Asia/Riyadh",
        startsAt: expect.any(String),
        endsAt: expect.any(String),
        statusNow: "live",
        branding: { banner: null, logo: false },
      });
    });

    it("refuses a malformed cursor or limit, and starts again from an unknown event", async () => {
      for (const query of [
        "cursor=***",
        "cursor=e30",
        "limit=0",
        "limit=101",
        "limit=two",
        "extra=1",
      ]) {
        expect((await get(`/v1/public/events?${query}`)).statusCode, query).toBe(400);
      }
      const stale = Buffer.from(
        JSON.stringify({ id: "00000000-0000-4000-8000-000000000000" }),
      ).toString("base64url");
      expect((await get(`/v1/public/events?cursor=${stale}`)).json()).toEqual(
        (await get("/v1/public/events")).json(),
      );
    });

    it("serves phones behind one address who open the list at the same moment", async () => {
      const door = freshIp();
      const answers = await Promise.all(
        Array.from({ length: 20 }, () => get("/v1/public/events?limit=1", door)),
      );
      expect(answers.map((answer) => answer.statusCode)).toEqual(Array(20).fill(200));
    });

    it("refuses an address past its budget of list reads, and no other address", async () => {
      const door = freshIp();
      expect(PUBLIC_LIST_LIMIT).toMatchObject({ max: 1200, windowSeconds: 60 });
      await attemptsFrom("public_list", door, PUBLIC_LIST_LIMIT.max - 1);
      expect((await get("/v1/public/events?limit=1", door)).statusCode).toBe(200);
      const blocked = await get("/v1/public/events?limit=1", door);
      expect(blocked.statusCode).toBe(429);
      // A malformed read is refused for what it is and costs the address nothing.
      expect((await get("/v1/public/events?limit=0", door)).statusCode).toBe(400);
      expect(blocked.json()).toMatchObject({
        code: "too_many_attempts",
        details: { retryAfterSeconds: Number(blocked.headers["retry-after"]) },
      });
      // The budget is per address.
      expect((await get("/v1/public/events?limit=1", freshIp())).statusCode).toBe(200);
    });
  });

  describe("the join card", () => {
    it("opens any access type by its code, in any case, with the card in both languages", async () => {
      const event = await newEvent({ access: "private", methods: ["link"] });
      const card = await get(`/v1/public/events/${event.code.toLowerCase()}`);
      expect(card.statusCode).toBe(200);
      expect(card.json()).toMatchObject({
        event: {
          id: event.id,
          joinCode: event.code,
          access: "private",
          joinMethods: ["link"],
          statusNow: "live",
        },
        card: {
          version: "0.2",
          title: { ar: "ما يراه منظِّم الفعالية", en: "What the event's organizer sees" },
          receives: [
            { en: "Your username and avatar" },
            { en: "Your points and the quests you complete in this event" },
            { en: "The prizes you collect" },
          ],
        },
      });
      expect(Object.keys(card.json<{ event: Row }>().event)).not.toContain("organizerId");
    });

    it("shows an ended event as ended, and nothing for a draft, archived, unknown or malformed code", async () => {
      const ended = await newEvent({ startsIn: "-2 days", endsIn: "-1 day" });
      expect((await get(`/v1/public/events/${ended.code}`)).json()).toMatchObject({
        event: { statusNow: "ended" },
      });
      const draft = await newEvent({ status: "draft" });
      const archived = await newEvent({ status: "archived" });
      for (const code of [draft.code, archived.code, "NOPE99", "x", "has-dash"]) {
        expect((await get(`/v1/public/events/${code}`)).statusCode, code).toBe(404);
      }
    });
  });

  describe("quests before sign-in", () => {
    it("lists a public event's visible quests without their answers, and keeps a private event's for members", async () => {
      const event = await newEvent({ access: "unlisted" });
      const [general] = await owner<{ id: string }>("SELECT id FROM category WHERE event_id = $1", [
        event.id,
      ]);
      await owner(
        `INSERT INTO quest (event_id, category_id, type, title_en, description_en, points, type_config)
         VALUES ($1, $2, 'enter_code', 'Say the word', 'Ask at booth 7', 50, '{"code": "FALCON42"}')`,
        [event.id, general?.id],
      );
      const quests = await get(`/v1/public/events/${event.code}/quests`);
      expect(quests.json()).toMatchObject({
        categories: [
          {
            id: general?.id,
            name: { en: "General" },
            quests: [
              {
                title: { en: "Say the word" },
                description: { en: "Ask at booth 7" },
                type: "enter_code",
                points: 50,
              },
            ],
          },
        ],
      });
      expect(quests.body).not.toContain("FALCON42");
      const hidden = await newEvent({ access: "private" });
      const refused = await get(`/v1/public/events/${hidden.code}/quests`);
      expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([
        403,
        "members_only",
      ]);
      expect((await get("/v1/public/events/NOPE99/quests")).statusCode).toBe(404);
    });
  });

  describe("wrong codes", () => {
    const { perAddress, perPlayer, windowSeconds } = JOIN_CODE_MISSES;

    it("lets 600 wrong codes through from one address, then refuses with the wait", async () => {
      const event = await newEvent({ access: "unlisted" });
      const door = freshIp();
      expect(perAddress).toBe(600);
      await wrongCodesFrom(door, perAddress - 1);
      expect((await get("/v1/public/events/LASTONE", door)).statusCode).toBe(404);
      for (const path of ["", "/rules", "/quests"]) {
        const blocked = await get(`/v1/public/events/${event.code}${path}`, door);
        const retryAfter = Number(blocked.headers["retry-after"]);
        expect(blocked.statusCode, path).toBe(429);
        expect(retryAfter).toBeGreaterThan(windowSeconds - 30);
        expect(retryAfter).toBeLessThanOrEqual(windowSeconds);
        expect(blocked.json()).toMatchObject({
          code: "too_many_attempts",
          details: { retryAfterSeconds: retryAfter },
        });
      }
      // The refused lookups cost nothing, and no other address pays.
      expect(await countedFrom(door)).toBe(perAddress);
      expect((await get(`/v1/public/events/${event.code}`, freshIp())).statusCode).toBe(200);
    });

    it("answers a crowd with the right code at the same moment, and counts none of it", async () => {
      const event = await newEvent({ access: "unlisted" });
      const door = freshIp();
      await wrongCodesFrom(door, perAddress - 1);
      const crowd = await Promise.all(
        Array.from({ length: 200 }, () => get(`/v1/public/events/${event.code}`, door)),
      );
      expect(crowd.filter((answer) => answer.statusCode !== 200)).toEqual([]);
      expect(await countedFrom(door)).toBe(perAddress - 1);
    });

    it("keeps the door open for the signed-in when their network has used up its wrong codes", async () => {
      const event = await newEvent({ access: "unlisted" });
      const door = freshIp();
      await wrongCodesFrom(door, perAddress);
      const player = await newPlayer();
      const answers: number[] = [];
      for (const path of ["", "/quests", "/rules"]) {
        const url = `/v1/public/events/${event.code}${path}`;
        answers.push((await get(url, door, player.token)).statusCode);
      }
      // An event with no prizes has no rules: a right code all the same.
      expect(answers).toEqual([200, 200, 404]);
      const joined = await join(player.token, { joinCode: event.code }, door);
      expect(joined.statusCode).toBe(200);
      expect(joined.json()).toMatchObject({ eventId: event.id, alreadyMember: false });
      // Their own wrong code is theirs: the address holds what it held.
      expect((await get("/v1/public/events/OWNMISS", door, player.token)).statusCode).toBe(404);
      expect(await countedFrom(door)).toBe(perAddress);
    });

    it("still opens an event the public list shows to anyone, and tells nothing about the others", async () => {
      const listed = await newEvent({ methods: ["code", "link", "public_list"] });
      const listedOnPaper = await newEvent({ access: "unlisted", methods: ["code", "link"] });
      const publicNotListed = await newEvent({ methods: ["code", "link"] });
      const over = await newEvent({
        methods: ["public_list"],
        startsIn: "-2 days",
        endsIn: "-1 day",
      });
      const door = freshIp();
      await wrongCodesFrom(door, perAddress);
      expect((await get(`/v1/public/events/${listed.code}`, door)).statusCode).toBe(200);
      expect((await get(`/v1/public/events/${listed.code}/quests`, door)).statusCode).toBe(200);
      const refusals = await Promise.all(
        [listedOnPaper.code, publicNotListed.code, over.code, "NOPE99"].map((code) =>
          get(`/v1/public/events/${code}`, door),
        ),
      );
      const [first] = refusals;
      for (const refusal of refusals) {
        expect(refusal.statusCode).toBe(429);
        expect(refusal.json()).toEqual(first?.json());
      }
    });

    it("says how long until there is room again, not how long the whole window is", async () => {
      const event = await newEvent({ access: "unlisted" });
      const door = freshIp();
      // Three more than the budget (they were typed at the same moment): the wait ends with the fourth oldest.
      await wrongCodesFrom(door, 3, windowSeconds - 10);
      await wrongCodesFrom(door, 1, windowSeconds - 100);
      await wrongCodesFrom(door, perAddress - 1);
      const blocked = await get(`/v1/public/events/${event.code}`, door);
      expect(blocked.statusCode).toBe(429);
      const wait = Number(blocked.headers["retry-after"]);
      expect(wait).toBeGreaterThan(80);
      expect(wait).toBeLessThanOrEqual(100);
    });

    it("treats a session that is over as no session: the address answers for its wrong codes", async () => {
      const door = freshIp();
      const gone = randomBytes(32).toString("base64url");
      for (const token of [gone, "not-a-token"]) {
        expect((await get("/v1/public/events/GONE99", door, token)).statusCode).toBe(404);
      }
      expect(await countedFrom(door)).toBe(2);
    });

    it("never counts a malformed code, which can name no event", async () => {
      const event = await newEvent();
      const door = freshIp();
      const player = await newPlayer();
      for (let i = 0; i < 70; i += 1) {
        const code = ["x-ABCD", "ABCD-x", "AB", "ABCD.EF"][i % 4] ?? "";
        expect((await get(`/v1/public/events/${code}`, door)).statusCode).toBe(404);
      }
      for (let i = 0; i < 25; i += 1) {
        expect((await join(player.token, { joinCode: "x-ABCD" }, door)).statusCode).toBe(404);
      }
      expect((await get(`/v1/public/events/${event.code}`, door)).statusCode).toBe(200);
      expect((await join(player.token, { joinCode: event.code }, door)).statusCode).toBe(200);
    });

    it("lets a burst of wrong codes pass the budget by no more than the lookups running at once", async () => {
      const door = freshIp();
      await wrongCodesFrom(door, perAddress - 10);
      const answers = await Promise.all(
        Array.from({ length: 80 }, (_, i) =>
          get(`/v1/public/events/BURST${String(i).padStart(2, "0")}`, door),
        ),
      );
      const statuses = answers.map((answer) => answer.statusCode);
      const missed = statuses.filter((status) => status === 404).length;
      expect(missed).toBeGreaterThanOrEqual(10);
      // Each lookup holds one of the pool's connections (8 in tests) from the count to the record.
      expect(missed).toBeLessThanOrEqual(10 + 8 - 1);
      expect(statuses.filter((status) => status !== 404 && status !== 429)).toEqual([]);
      expect(await countedFrom(door)).toBe(perAddress - 10 + missed);
      expect((await get("/v1/public/events/LATE99", door)).statusCode).toBe(429);
    });

    it("holds a player's own misses, on the card and on the join, against them from any address", async () => {
      const player = await newPlayer();
      const doors: string[] = [];
      for (let i = 0; i < perPlayer; i += 1) {
        const code = `PMIS${String(i).padStart(2, "0")}`;
        const door = freshIp();
        doors.push(door);
        const answer =
          i % 2 === 0
            ? await join(player.token, { joinCode: code }, door)
            : await get(`/v1/public/events/${code}`, door, player.token);
        expect(answer.statusCode).toBe(404);
      }
      expect(perPlayer).toBe(20);
      const event = await newEvent({ access: "unlisted" });
      expect((await join(player.token, { joinCode: event.code })).statusCode).toBe(429);
      const card = await get(`/v1/public/events/${event.code}`, freshIp(), player.token);
      expect(card.statusCode).toBe(429);
      // Nobody else at those addresses pays, and the player still gets into an event the list shows.
      for (const door of doors) {
        expect(await countedFrom(door)).toBe(0);
      }
      const listed = await newEvent({ methods: ["public_list", "code"] });
      expect((await join(player.token, { joinCode: listed.code })).statusCode).toBe(200);
    });

    it("stops an account that guesses slowly all day, so many accounts are no way around it", async () => {
      const event = await newEvent({ access: "unlisted" });
      const { perPlayerDay } = JOIN_CODE_MISSES;
      expect(perPlayerDay).toBe(100);
      const slow = await newPlayer();
      const patient = await newPlayer();
      // Never more than the ten minutes allow: the first of them twenty hours ago, so its room comes back in four.
      const hours = [20, 16, 12, 8, 4];
      for (const [index, hour] of hours.entries()) {
        const key = keys.playerKey(slow.id);
        await attemptsOf("join_code_miss", key, perPlayerDay / hours.length, hour * 3600);
        const other = keys.playerKey(patient.id);
        const count = perPlayerDay / hours.length - (index === 0 ? 1 : 0);
        await attemptsOf("join_code_miss", other, count, hour * 3600);
      }
      const url = `/v1/public/events/${event.code}`;
      const refused = [
        await get(url, freshIp(), slow.token),
        await join(slow.token, { joinCode: event.code }),
      ];
      for (const answer of refused) {
        expect(answer.statusCode).toBe(429);
        expect(Number(answer.headers["retry-after"])).toBeGreaterThan(4 * 3600 - 60);
        expect(Number(answer.headers["retry-after"])).toBeLessThanOrEqual(4 * 3600);
      }
      expect((await get(url, freshIp(), patient.token)).statusCode).toBe(200);
      expect((await get("/v1/public/events/HUNDRD", freshIp(), patient.token)).statusCode).toBe(
        404,
      );
      expect((await get(url, freshIp(), patient.token)).statusCode).toBe(429);
    });
  });

  describe("joining", () => {
    it("joins, answers the same enrollment again, and lists it for the switcher", async () => {
      const player = await newPlayer();
      const open = await newEvent();
      const closed = await newEvent({ organizer: ids.orgB, access: "private" });
      const first = await join(player.token, { joinCode: open.code.toLowerCase(), via: "qr" });
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({
        enrollmentId: expect.any(String),
        eventId: open.id,
        status: "active",
        alreadyMember: false,
        welcome: 0,
        waitlisted: false,
      });
      expect((await join(player.token, { joinCode: open.code })).json()).toEqual({
        ...first.json<Row>(),
        alreadyMember: true,
      });
      expect((await join(player.token, { joinCode: closed.code })).json()).toMatchObject({
        eventId: closed.id,
        status: "pending",
      });
      const mine = await test.app.inject({
        method: "GET",
        url: "/v1/me/events",
        headers: { authorization: `Bearer ${player.token}` },
      });
      expect(
        mine.json<{ events: Row[] }>().events.map((event) => [event["id"], event["status"]]),
      ).toEqual([
        [closed.id, "pending"],
        [open.id, "active"],
      ]);
      expect(mine.json<{ events: Row[] }>().events[1]).toMatchObject({
        score: 0,
        balance: 0,
        statusNow: "live",
      });
    });

    it("answers each refusal with its own code and joins nothing", async () => {
      const player = await newPlayer();
      const ended = await newEvent({ startsIn: "-2 days", endsIn: "-1 day" });
      const qrOnly = await newEvent({ methods: ["qr"] });
      const banned = await newEvent();
      await join(player.token, { joinCode: banned.code });
      await owner("UPDATE enrollment SET status = 'banned' WHERE player_id = $1", [player.id]);
      for (const [payload, status, code] of [
        [{ joinCode: ended.code }, 409, "event_ended"],
        [{ joinCode: qrOnly.code }, 403, "join_method_off"],
        [{ joinCode: banned.code }, 403, "join_not_allowed"],
        [{ joinCode: "NOPE99" }, 404, "not_found"],
        [{ joinCode: "has-dash" }, 404, "not_found"],
      ] as const) {
        const refused = await join(player.token, payload);
        expect(
          [refused.statusCode, refused.json<{ code: string }>().code],
          payload.joinCode,
        ).toEqual([status, code]);
        expect(Object.keys(refused.json<{ details?: Row }>().details ?? {})).toEqual([]);
      }
      expect(
        await owner("SELECT status FROM enrollment WHERE player_id = $1", [player.id]),
      ).toEqual([{ status: "banned" }]);
    });

    it("answers a full event with the waiting list offered, lists a waitlist join, and refuses a declined player", async () => {
      const event = await newEvent();
      await owner("UPDATE event SET player_limit_mode = 'hard', player_limit = 1 WHERE id = $1", [
        event.id,
      ]);
      expect((await join((await newPlayer()).token, { joinCode: event.code })).statusCode).toBe(
        200,
      );
      const late = await newPlayer();
      const full = await join(late.token, { joinCode: event.code });
      expect([full.statusCode, full.json<{ code: string }>().code]).toEqual([409, "event_full"]);
      expect(full.json<{ details: Row }>().details).toEqual({ waitlist: true });
      const listed = await join(late.token, { joinCode: event.code, waitlist: true });
      expect(listed.json()).toMatchObject({ status: "pending", waitlisted: true });
      const mine = await test.app.inject({
        method: "GET",
        url: "/v1/me/events",
        headers: { authorization: `Bearer ${late.token}` },
      });
      expect(mine.json<{ events: Row[] }>().events[0]).toMatchObject({
        status: "pending",
        waitlisted: true,
      });
      await owner("UPDATE enrollment SET status = 'declined' WHERE player_id = $1", [late.id]);
      const declined = await join(late.token, { joinCode: event.code, waitlist: true });
      expect([declined.statusCode, declined.json<{ code: string }>().code]).toEqual([
        403,
        "join_declined",
      ]);
      expect(
        (
          await test.app.inject({
            method: "GET",
            url: "/v1/me/events",
            headers: { authorization: `Bearer ${late.token}` },
          })
        ).json<{ events: Row[] }>().events[0],
      ).toMatchObject({ status: "declined", waitlisted: false });
      expect((await join(late.token, { joinCode: event.code, waitlist: "yes" })).statusCode).toBe(
        400,
      );
    });

    it("joins by a link or from the public list, which only a listed event takes", async () => {
      const listed = await newEvent({ methods: ["link", "public_list"] });
      const unlisted = await newEvent({ methods: ["code"] });
      const player = await newPlayer();
      expect(
        (await join(player.token, { joinCode: listed.code, via: "public_list" })).statusCode,
      ).toBe(200);
      expect(
        (await join((await newPlayer()).token, { joinCode: listed.code, via: "link" })).statusCode,
      ).toBe(200);
      const refused = await join(player.token, { joinCode: unlisted.code, via: "public_list" });
      expect(refused.json<{ code: string }>().code).toBe("join_method_off");
    });

    it("tells a malformed card version from a stale one", async () => {
      const player = await newPlayer();
      const event = await newEvent();
      for (const version of ["v0.1", "0.1x", "1.2.3.4", "new"]) {
        expect(
          (await join(player.token, { joinCode: event.code, cardVersion: version })).statusCode,
          version,
        ).toBe(400);
      }
      for (const version of ["1", "10.1", "0.10", "1.2.3"]) {
        expect(
          (await join(player.token, { joinCode: event.code, cardVersion: version })).statusCode,
          version,
        ).toBe(422);
      }
    });

    it("asks for the card in force, refuses a malformed body and needs a session", async () => {
      const player = await newPlayer();
      const event = await newEvent();
      const stale = await join(player.token, { joinCode: event.code, cardVersion: "0.0" });
      expect(stale.statusCode).toBe(422);
      expect(stale.json()).toMatchObject({
        code: "card_version_stale",
        details: { card: { version: "0.2" } },
      });
      for (const payload of [
        { via: "sms" },
        { cardVersion: "v1" },
        { extra: true },
        { joinCode: "TOOLONGCODE99" },
      ]) {
        expect((await join(player.token, { joinCode: event.code, ...payload })).statusCode).toBe(
          400,
        );
      }
      const anonymous = await test.app.inject({
        method: "POST",
        url: "/v1/join",
        payload: { joinCode: event.code, via: "code", cardVersion: "0.2" },
      });
      expect(anonymous.statusCode).toBe(401);
      expect(await owner("SELECT 1 FROM enrollment WHERE player_id = $1", [player.id])).toEqual([]);
    });
  });
});
