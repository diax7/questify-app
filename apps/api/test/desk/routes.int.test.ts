import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMyCodeKey, myCode } from "#src/quests/qr";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { linkPath, startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;

/** The test config's QR secret (test/support/auth-app.ts), so a test can show a real My QR. */
const MY_KEY = createMyCodeKey("q".repeat(40));

/**
 * The prize desk over HTTP (T-206): the dashboard's desk settings and the item-reward rule, the operator's header,
 * lookup, handover in both modes, the poll, cancel, the player's Collect, Accept and Not now, and My QR's items.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("prize desk over HTTP", () => {
  let db: TestDatabase;
  let media: MediaFixture;
  let test: TestApp;
  let organizer = "";
  let ownerCookie = "";
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    media = await startMediaFixture();
    test = await startApp(db, false, {}, { storage: media.store });
    organizer =
      (
        await db.owner.query<{ id: string }>(
          "INSERT INTO organizer (name, slug) VALUES ('desk-org', 'desk-org') RETURNING id",
        )
      ).rows[0]?.id ?? "";
    const ownerId = await createStaff(db.owner, { email: "owner@desk.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [organizer, ownerId],
    );
    ownerCookie = await signInFully(test, "owner@desk.test");
  });
  afterAll(async () => {
    await test.close();
    await media.close();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;

  const newEvent = async (mode = "collect_first"): Promise<string> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at, timezone,
                          desk_location_en, handover_confirm)
       VALUES ($1, $2, 'Desk Fest', 'live', now() - interval '1 hour', now() + interval '1 day', 'Asia/Riyadh',
               'Hall B', $3)
       RETURNING id`,
      [organizer, `DESKH${counter}`, mode],
    );
    return event?.id ?? "";
  };

  const fund = async (event: string, enrollment: string, points: number) => {
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points)
       SELECT $1, id, 'scan_qr', 'Q', $2 FROM category WHERE event_id = $1 LIMIT 1 RETURNING id`,
      [event, points],
    );
    const [done] = await owner<{ id: string }>(
      `INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                     idempotency_key)
       VALUES ($1, $2, $3, $4, 1, 'qr', $5) RETURNING id`,
      [organizer, event, enrollment, quest?.id, randomUUID()],
    );
    await owner(
      `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta,
                                 completion_id, quest_id, actor)
       VALUES ($1, $2, $3, 'quest', $4, $4, $5, $6, 'player')`,
      [organizer, event, enrollment, points, done?.id, quest?.id],
    );
  };

  /** A signed-in player; enrolled with 1000 points when an event is given. */
  const newPlayer = async (event?: string) => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`desk_${counter}`],
    );
    const id = player?.id ?? "";
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [id, createHash("sha256").update(token).digest()],
    );
    if (event !== undefined) {
      const [enrolled] = await owner<{ id: string }>(
        "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
        [organizer, event, id],
      );
      await fund(event, enrolled?.id ?? "", 1000);
    }
    return { id, token, code: myCode(MY_KEY, id, 1) };
  };

  const assign = (event: string, player: string, abilities = ["hand_over"]) =>
    owner(
      "INSERT INTO staff_assignment (organizer_id, event_id, player_id, abilities) VALUES ($1, $2, $3, $4)",
      [organizer, event, player, abilities],
    );

  const newOperator = async (event: string, abilities?: string[]) => {
    const person = await newPlayer();
    await assign(event, person.id, abilities);
    return person;
  };

  const newReward = async (event: string, kind = "item") =>
    (
      await owner<{ id: string }>(
        "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, $2, 'Hoodie', 100, 5) RETURNING id",
        [event, kind],
      )
    )[0]?.id ?? "";

  const app = (
    method: "GET" | "POST",
    path: string,
    token?: string,
    payload?: object,
    key: string | null = randomUUID(),
  ) =>
    test.app.inject({
      method,
      url: path,
      headers: {
        ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
        ...(key === null ? {} : { "idempotency-key": key }),
      },
      ...(payload === undefined ? {} : { payload }),
    });

  const dashboard = (method: "GET" | "PUT" | "POST", path: string, payload?: object) =>
    test.app.inject({
      method,
      url: `/v1/organizers/${organizer}${path}`,
      headers: withSession(ownerCookie, { "idempotency-key": randomUUID() }),
      ...(payload === undefined ? {} : { payload }),
    });

  const reserve = async (token: string, reward: string): Promise<string> =>
    (await app("POST", `/v1/rewards/${reward}/reserve`, token)).json<{
      redemption: { id: string };
    }>().redemption.id;

  describe("the dashboard's desk (FR-1716, ADR-150)", () => {
    it("saves the place, pin, hours and mode, and answers them back", async () => {
      const event = await newEvent();
      const saved = await dashboard("PUT", `/events/${event}/shop`, {
        desk: {
          location: { ar: "القاعة ب", en: "Hall B" },
          pin: { lat: 24.7136, lng: 46.6753 },
          hours: [
            { opensAt: "2030-01-01T16:00", closesAt: "2030-01-01T22:00" },
            { opensAt: "2030-01-02T10:00", closesAt: "2030-01-02T18:00" },
          ],
        },
        handoverConfirm: "desk_offer",
      });
      expect(saved.statusCode).toBe(200);
      expect(saved.json<{ shop: Row }>().shop).toMatchObject({
        desk: {
          location: { ar: "القاعة ب", en: "Hall B" },
          pin: { lat: 24.7136, lng: 46.6753 },
          hours: [
            { opensAt: "2030-01-01T13:00:00.000Z", closesAt: "2030-01-01T19:00:00.000Z" },
            { opensAt: "2030-01-02T07:00:00.000Z", closesAt: "2030-01-02T15:00:00.000Z" },
          ],
        },
        handoverConfirm: "desk_offer",
      });
      const listed = await dashboard("GET", `/events/${event}/rewards`);
      expect(listed.json<{ shop: { desk: Row } }>().shop.desk["hours"]).toHaveLength(2);

      const off = await dashboard("PUT", `/events/${event}/shop`, { desk: { hours: null } });
      expect(off.json<{ shop: { desk: Row } }>().shop.desk).toMatchObject({
        hours: null,
        location: { en: "Hall B" },
      });
    });

    it("refuses overlapping, reversed or too many windows", async () => {
      const event = await newEvent();
      const put = (hours: object[]) =>
        dashboard("PUT", `/events/${event}/shop`, { desk: { hours } });
      const overlap = await put([
        { opensAt: "2030-01-01T10:00", closesAt: "2030-01-01T14:00" },
        { opensAt: "2030-01-01T13:00", closesAt: "2030-01-01T18:00" },
      ]);
      expect(overlap.statusCode).toBe(422);
      expect(overlap.json()).toMatchObject({ details: { field: "deskHours" } });
      expect(
        (await put([{ opensAt: "2030-01-01T14:00", closesAt: "2030-01-01T10:00" }])).statusCode,
      ).toBe(422);
      const many = Array.from({ length: 15 }, (_, day) => ({
        opensAt: `2030-01-${String(day + 1).padStart(2, "0")}T10:00`,
        closesAt: `2030-01-${String(day + 1).padStart(2, "0")}T12:00`,
      }));
      expect((await put(many)).statusCode).toBe(400);
      expect((await put(many.slice(0, 14))).statusCode).toBe(200);
    });

    it("asks for the place before an item reward, and keeps it while one is active", async () => {
      const event = await newEvent();
      await owner("UPDATE event SET desk_location_en = NULL WHERE id = $1", [event]);
      const item = { kind: "item", name: { en: "Mug" }, price: 5, stock: 1 };
      const refused = await dashboard("POST", `/events/${event}/rewards`, item);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: "desk_needed" });
      const experience = await dashboard("POST", `/events/${event}/rewards`, {
        ...item,
        kind: "experience",
      });
      expect(experience.statusCode).toBe(201);

      await dashboard("PUT", `/events/${event}/shop`, { desk: { location: { en: "Gate 3" } } });
      expect((await dashboard("POST", `/events/${event}/rewards`, item)).statusCode).toBe(201);
      const cleared = await dashboard("PUT", `/events/${event}/shop`, {
        desk: { location: { en: "" } },
      });
      expect(cleared.json()).toMatchObject({ code: "desk_needed" });
      expect(
        (await dashboard("PUT", `/events/${event}/shop`, { pickupMinutes: 30 })).statusCode,
      ).toBe(200);
    });
  });

  describe("collect first", () => {
    it("shows the desk on the shop, then Collect, lookup and Handed over", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      const reward = await newReward(event);
      const id = await reserve(fan.token, reward);

      const shop = await app("GET", `/v1/events/${event}/shop`, fan.token, undefined, null);
      expect(shop.json<{ shop: Row }>().shop["desk"]).toEqual({
        location: { ar: null, en: "Hall B" },
        pin: null,
        hours: null,
        state: "open",
        confirm: "collect_first",
        timeZone: "Asia/Riyadh",
      });

      const header = await app(
        "GET",
        `/v1/operator/events/${event}/desk`,
        desk.token,
        undefined,
        null,
      );
      expect(header.json<{ desk: Row }>().desk).toMatchObject({
        state: "open",
        confirm: "collect_first",
      });

      const early = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      expect(early.statusCode).toBe(409);
      expect(early.json()).toMatchObject({ code: "not_ready" });

      const collected = await app(
        "POST",
        `/v1/redemptions/${id}/collect`,
        fan.token,
        undefined,
        null,
      );
      expect(collected.statusCode).toBe(200);
      expect(collected.json<{ collectUntil: string }>().collectUntil).toMatch(/Z$/);
      const items = await app("GET", "/v1/me/desk-items", fan.token, undefined, null);
      expect(items.json()).toMatchObject({ items: [{ id, state: "collecting" }], watch: false });

      const looked = await app("POST", "/v1/operator/desk/lookup", desk.token, {
        eventId: event,
        code: fan.code,
      });
      expect(looked.json()).toMatchObject({
        result: "found",
        player: { username: expect.stringMatching(/^desk_/) },
        active: true,
        hold: null,
        items: [{ id, kind: "item", ready: true, offered: false }],
      });
      expect(JSON.stringify(looked.json())).not.toContain("price");

      const key = randomUUID();
      const handed = await app(
        "POST",
        `/v1/operator/redemptions/${id}/hand-over`,
        desk.token,
        undefined,
        key,
      );
      expect(handed.json()).toEqual({ status: "handed_over", offerUntil: null, replayed: false });
      const again = await app(
        "POST",
        `/v1/operator/redemptions/${id}/hand-over`,
        desk.token,
        undefined,
        key,
      );
      expect(again.json()).toEqual(handed.json());

      const after = await app("GET", `/v1/events/${event}/shop`, fan.token, undefined, null);
      expect(after.json<{ redemptions: Row[]; balance: number }>()).toMatchObject({
        balance: 900,
        redemptions: [{ id, status: "handed_over", collectUntil: null }],
      });
      const cancel = await app("POST", `/v1/operator/redemptions/${id}/cancel`, desk.token);
      expect(cancel.json()).toMatchObject({
        code: "reservation_ended",
        details: { status: "handed_over" },
      });
    });
  });

  describe("desk offer", () => {
    it("offers, polls, lets the player decline and accept", async () => {
      const event = await newEvent("desk_offer");
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      const id = await reserve(fan.token, await newReward(event, "experience"));

      const watching = await app("GET", "/v1/me/desk-items", fan.token, undefined, null);
      expect(watching.json()).toEqual({
        items: [],
        sales: [],
        watch: true,
        handedOver: [],
        serverNow: expect.stringMatching(/Z$/),
      });
      const collect = await app(
        "POST",
        `/v1/redemptions/${id}/collect`,
        fan.token,
        undefined,
        null,
      );
      expect(collect.json()).toMatchObject({ code: "handover_mode" });
      const early = await app("POST", `/v1/redemptions/${id}/accept`, fan.token);
      expect(early.json()).toMatchObject({ code: "offer_gone" });

      const offered = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      expect(offered.json()).toMatchObject({ status: "offered", replayed: false });
      const poll = await app("GET", `/v1/operator/redemptions/${id}`, desk.token, undefined, null);
      expect(poll.headers["cache-control"]).toBe("no-store");
      expect(poll.json()).toMatchObject({ status: "reserved", offered: true });

      const declined = await app(
        "POST",
        `/v1/redemptions/${id}/decline`,
        fan.token,
        undefined,
        null,
      );
      expect(declined.statusCode).toBe(204);
      await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      const accepted = await app("POST", `/v1/redemptions/${id}/accept`, fan.token);
      expect(accepted.json()).toEqual({ status: "handed_over", replayed: false });
      const polled = await app(
        "GET",
        `/v1/operator/redemptions/${id}`,
        desk.token,
        undefined,
        null,
      );
      expect(polled.json()).toMatchObject({ status: "handed_over", offered: false });
    });
  });

  describe("refusals", () => {
    it("answers each lookup refusal as a result, and a non-operator with 403", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const scanner = await newOperator(event, ["scan_quests"]);
      const fan = await newPlayer(event);
      const stranger = await newPlayer(await newEvent());
      const look = (token: string, code: string) =>
        app("POST", "/v1/operator/desk/lookup", token, { eventId: event, code });
      expect((await look(desk.token, "nonsense")).json()).toEqual({
        result: "refused",
        reason: "invalid_code",
      });
      expect((await look(desk.token, myCode(MY_KEY, fan.id, 2))).json()).toEqual({
        result: "refused",
        reason: "old_code",
      });
      expect((await look(desk.token, desk.code)).json()).toEqual({
        result: "refused",
        reason: "self_scan",
      });
      expect((await look(desk.token, stranger.code)).json()).toEqual({
        result: "refused",
        reason: "not_in_event",
      });
      expect((await look(scanner.token, fan.code)).json()).toEqual({
        result: "refused",
        reason: "ability_off",
      });
      const outsider = await look(fan.token, fan.code);
      expect(outsider.statusCode).toBe(403);
      expect(outsider.json()).toMatchObject({ code: "not_operator" });
    });

    it("maps the handover refusals", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const scanner = await newOperator(event, ["scan_quests"]);
      const fan = await newPlayer(event);
      const id = await reserve(fan.token, await newReward(event));
      await app("POST", `/v1/redemptions/${id}/collect`, fan.token, undefined, null);

      const off = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, scanner.token);
      expect(off.statusCode).toBe(403);
      expect(off.json()).toMatchObject({ code: "ability_off" });
      const unknown = await app(
        "POST",
        `/v1/operator/redemptions/${randomUUID()}/hand-over`,
        desk.token,
      );
      expect(unknown.statusCode).toBe(404);

      await owner(
        `UPDATE event SET desk_hours = tstzmultirange(tstzrange(now() + interval '1 hour', now() + interval '2 hours'))
         WHERE id = $1`,
        [event],
      );
      const closed = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      expect(closed.statusCode).toBe(403);
      expect(closed.json()).toMatchObject({ code: "desk_closed" });
      await owner("UPDATE event SET desk_hours = NULL WHERE id = $1", [event]);

      await owner("UPDATE enrollment SET status = 'banned' WHERE player_id = $1", [fan.id]);
      const banned = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      expect(banned.statusCode).toBe(409);
      expect(banned.json()).toMatchObject({ code: "held" });
      const held = await app("POST", "/v1/operator/desk/lookup", desk.token, {
        eventId: event,
        code: fan.code,
      });
      expect(held.json()).toMatchObject({ active: true, hold: "held" });
      for (const answer of [banned, held]) {
        expect(JSON.stringify(answer.json())).not.toContain("banned");
      }
      await owner(
        "UPDATE enrollment SET status = 'active', redeem_paused_at = now() WHERE player_id = $1",
        [fan.id],
      );
      const paused = await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
      expect(paused.statusCode).toBe(409);
      expect(paused.json()).toMatchObject({ code: "paused" });
      const collect = await app(
        "POST",
        `/v1/redemptions/${id}/collect`,
        fan.token,
        undefined,
        null,
      );
      expect(collect.statusCode).toBe(403);
      expect(collect.json()).toMatchObject({ code: "redeem_paused" });
      const reserveAgain = await app(
        "POST",
        `/v1/rewards/${await newReward(event)}/reserve`,
        fan.token,
      );
      expect(reserveAgain.statusCode).toBe(403);
      expect(reserveAgain.json()).toMatchObject({ code: "redeem_paused" });

      const cancelled = await app("POST", `/v1/operator/redemptions/${id}/cancel`, desk.token);
      expect(cancelled.json()).toMatchObject({ status: "cancelled", replayed: false });
    });

    it("needs a session, and an Idempotency-Key on the unsafe desk calls", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const id = randomUUID();
      expect(
        (await app("GET", `/v1/operator/events/${event}/desk`, undefined, undefined, null))
          .statusCode,
      ).toBe(401);
      expect((await app("GET", "/v1/me/desk-items", undefined, undefined, null)).statusCode).toBe(
        401,
      );
      expect(
        (await app("POST", `/v1/redemptions/${id}/collect`, undefined, undefined, null)).statusCode,
      ).toBe(401);
      for (const path of [
        `/v1/operator/redemptions/${id}/hand-over`,
        `/v1/operator/redemptions/${id}/cancel`,
        `/v1/redemptions/${id}/accept`,
      ]) {
        expect((await app("POST", path, desk.token, undefined, null)).statusCode).toBe(400);
      }
    });
  });

  const find = (token: string, event: string, query: string) =>
    app("POST", `/v1/operator/events/${event}/desk/find`, token, { query }, null);

  it("answers a held player's accept as no live offer, and a paused one as paused (ADR-154)", async () => {
    const event = await newEvent("desk_offer");
    const desk = await newOperator(event);
    const fan = await newPlayer(event);
    const id = await reserve(fan.token, await newReward(event));
    await app("POST", `/v1/operator/redemptions/${id}/hand-over`, desk.token);
    await owner("UPDATE enrollment SET status = 'banned' WHERE player_id = $1", [fan.id]);
    const held = await app("POST", `/v1/redemptions/${id}/accept`, fan.token);
    expect(held.statusCode).toBe(409);
    expect(held.json()).toMatchObject({ code: "offer_gone" });
    await owner(
      "UPDATE enrollment SET status = 'active', redeem_paused_at = now() WHERE player_id = $1",
      [fan.id],
    );
    const paused = await app("POST", `/v1/redemptions/${id}/accept`, fan.token);
    expect(paused.statusCode).toBe(409);
    expect(paused.json()).toMatchObject({ code: "paused" });
  });

  /** Everything that waits at the event's desk, as the operator behind `token` reads it. */
  const waiting = (token: string, event: string, query = "") =>
    app("GET", `/v1/operator/events/${event}/desk/waiting${query}`, token, undefined, null);
  const waitingIds = async (token: string, event: string) =>
    (await waiting(token, event)).json<{ items: Row[] }>().items.map((item) => item["id"]);

  /** A full name of `player` in the event, which shows it to its team. */
  const showName = async (event: string, player: string, name: string) => {
    const [field] = await owner<{ id: string }>(
      `INSERT INTO event_join_field (organizer_id, event_id, kind, position)
       VALUES ($1, $2, 'full_name', 0) RETURNING id`,
      [organizer, event],
    );
    await owner(
      `INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value)
       SELECT n.id, $2, n.organizer_id, n.event_id, $4 FROM enrollment n
       WHERE n.event_id = $1 AND n.player_id = $3`,
      [event, field?.id, player, name],
    );
    await owner(
      "UPDATE event SET name_display = 'full_name', name_audience = 'staff' WHERE id = $1",
      [event],
    );
  };

  /** The picture of a reward, as the team's upload leaves it: a stored row, the large JPEG and its small copy. */
  const givePhoto = async (event: string, reward: string) => {
    const id = randomUUID();
    const key = `o/${organizer}/e/${event}/picture/${id}.jpg`;
    const small = Buffer.from("small copy");
    await media.store.put(key, Buffer.from("large picture"));
    await media.store.put(key.replace("/picture/", "/picturesmall/"), small);
    await owner(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, key, request_key, state, bytes, width, height,
                                 stored_at)
       VALUES ($1, $2, $3, 'picture', $4, $1::uuid::text, 'stored', 13, 800, 600, now())`,
      [id, organizer, event, key],
    );
    await owner("UPDATE reward SET image = $2 WHERE id = $1", [reward, id]);
    return small;
  };

  describe("everything that waits at a desk", () => {
    it("lists every prize oldest first, page by page, as a scan of its player shows it", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const [sara, omar] = [await newPlayer(event), await newPlayer(event)];
      const [photographed, plain] = [await newReward(event), await newReward(event, "experience")];
      const small = await givePhoto(event, photographed);
      const first = await reserve(omar.token, plain);
      const second = await reserve(sara.token, photographed);
      const third = await reserve(omar.token, photographed);

      const list = await waiting(desk.token, event);
      expect(list.statusCode).toBe(200);
      expect(list.headers["cache-control"]).toBe("no-store");
      const { items, nextCursor } = list.json<{ items: Row[]; nextCursor: string | null }>();
      expect(items.map((item) => item["id"])).toEqual([first, second, third]);
      expect(nextCursor).toBeNull();
      expect(items[0]).toMatchObject({ kind: "experience", photoUrl: null, photoExpiresAt: null });
      expect(list.body).not.toMatch(/price|score|balance|phone/);

      const scanned = (
        await app("POST", "/v1/operator/desk/lookup", desk.token, {
          eventId: event,
          code: sara.code,
        })
      ).json<{ player: Row; active: boolean; hold: unknown; items: Row[] }>();
      const { player, active, hold, photoUrl, photoExpiresAt, ...prize } = items[1] ?? {};
      expect({ player, active, hold }).toEqual({
        player: scanned.player,
        active: scanned.active,
        hold: scanned.hold,
      });
      expect(scanned.items[0]).toMatchObject(prize);
      expect(Date.parse(String(photoExpiresAt))).toBeGreaterThan(Date.now());
      for (const url of [photoUrl, scanned.items[0]?.["photoUrl"]]) {
        const photo = await test.app.inject({ method: "GET", url: linkPath(String(url)) });
        expect(photo.statusCode).toBe(200);
        expect(photo.rawPayload).toEqual(small);
      }

      const page = (await waiting(desk.token, event, "?limit=2")).json<{
        items: Row[];
        nextCursor: string;
      }>();
      expect(page.items.map((item) => item["id"])).toEqual([first, second]);
      // The last prize of the page is handed over meanwhile: the next page still goes on behind it.
      await app("POST", `/v1/operator/redemptions/${second}/cancel`, desk.token);
      const rest = await waiting(desk.token, event, `?limit=2&cursor=${page.nextCursor}`);
      expect(rest.json()).toMatchObject({ items: [{ id: third }], nextCursor: null });
    });

    it("leaves out what this desk cannot hand over, and says when a player is held", async () => {
      const event = await newEvent();
      const [desk, fan] = [await newPlayer(event), await newPlayer(event)];
      const reward = await newReward(event);
      const [over, collecting, waits] = [
        await reserve(fan.token, reward),
        await reserve(fan.token, reward),
        await reserve(fan.token, reward),
      ];
      // They played before they stood at the desk.
      const own = await reserve(desk.token, reward);
      await assign(event, desk.id);
      await owner(
        "UPDATE redemption SET reserved_until = now() - interval '1 minute' WHERE id = ANY ($1)",
        [[over, collecting]],
      );
      await owner(
        "UPDATE redemption SET collect_until = now() + interval '5 minutes' WHERE id = $1",
        [collecting],
      );
      expect(await waitingIds(desk.token, event)).toEqual([collecting, waits]);
      expect(await waitingIds((await newOperator(event)).token, event)).toEqual([
        collecting,
        waits,
        own,
      ]);

      await owner("UPDATE enrollment SET redeem_paused_at = now() WHERE player_id = $1", [fan.id]);
      expect((await waiting(desk.token, event)).json()).toMatchObject({
        items: [{ hold: "paused" }, { hold: "paused" }],
      });
    });

    it("names a player in full only while the event shows full names to its team", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      await reserve(fan.token, await newReward(event));
      expect((await waiting(desk.token, event)).json()).toMatchObject({
        items: [{ player: { fullName: null } }],
      });
      await showName(event, fan.id, "Sara Ahmed");
      expect((await waiting(desk.token, event)).json()).toMatchObject({
        items: [{ player: { fullName: "Sara Ahmed" } }],
      });
      await owner("UPDATE event SET name_display = 'username' WHERE id = $1", [event]);
      expect((await waiting(desk.token, event)).body).not.toContain("Sara");
    });

    it("opens for an operator of that event who hands over prizes, and for nobody else", async () => {
      const [event, other] = [await newEvent(), await newEvent()];
      const fan = await newPlayer(event);
      await reserve(fan.token, await newReward(event));
      const refused = async (token: string, asked = event) => {
        const answer = await waiting(token, asked);
        return [answer.statusCode, answer.json<Row>()["code"]];
      };
      expect(await refused(fan.token)).toEqual([403, "not_operator"]);
      expect(await refused((await newOperator(other)).token)).toEqual([403, "not_operator"]);
      expect(await refused((await newOperator(event, ["award"])).token)).toEqual([
        403,
        "ability_off",
      ]);
      const desk = await newOperator(event);
      expect(await refused(desk.token, randomUUID())).toEqual([403, "not_operator"]);
      expect((await waiting("", event)).statusCode).toBe(401);
      for (const query of ["?limit=0", "?limit=101", "?cursor=no", "?after=x"]) {
        expect((await waiting(desk.token, event, query)).statusCode, query).toBe(400);
      }
      // Another desk's prize as the cursor starts the list again; it never opens the other event.
      const [theirs] = await owner<{ id: string }>(
        "SELECT id FROM redemption WHERE event_id = $1",
        [event],
      );
      const cursor = Buffer.from(JSON.stringify({ id: theirs?.id })).toString("base64url");
      const elsewhere = await waiting((await newOperator(other)).token, other, `?cursor=${cursor}`);
      expect(elsewhere.json()).toEqual({ items: [], nextCursor: null });
    });
  });

  describe("find by username or phone (FR-1848)", () => {
    it("finds by username, @username or a local mobile, and answers none for nobody", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      const [named] = await owner<{ username: string }>(
        "SELECT username FROM player WHERE id = $1",
        [fan.id],
      );
      await owner(
        "INSERT INTO player_contact (player_id, phone_e164) VALUES ($1, '+966598765432')",
        [fan.id],
      );
      const id = await reserve(fan.token, await newReward(event));
      for (const query of [named?.username ?? "", `@${named?.username ?? ""}`, "0598765432"]) {
        expect((await find(desk.token, event, query)).json()).toMatchObject({
          result: "found",
          player: { username: named?.username },
          active: true,
          hold: null,
          items: [{ id }],
        });
      }
      expect((await find(desk.token, event, "nobody_here")).json()).toEqual({ result: "none" });
      // Only a leading @ is dropped: an @ inside the name is searched as typed.
      const inside = `${named?.username.slice(0, 2) ?? ""}@${named?.username.slice(2) ?? ""}`;
      expect((await find(desk.token, event, inside)).json()).toEqual({ result: "none" });
      expect((await find(desk.token, event, "")).statusCode).toBe(400);
    });

    it("keeps one record of each search by phone number, without the number", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      await owner(
        "INSERT INTO player_contact (player_id, phone_e164) VALUES ($1, '+966598765433')",
        [fan.id],
      );
      for (const query of ["0598765433", "nobody_here", "0598765434"]) {
        expect((await find(desk.token, event, query)).statusCode).toBe(200);
      }
      const rows = await owner<{ after: Row; request_id: string | null }>(
        "SELECT * FROM audit_log WHERE event_id = $1 AND action = 'operator.player_search' ORDER BY id",
        [event],
      );
      expect(rows.map((row) => row.after)).toEqual(
        [true, false].map((found) => ({ player: desk.id, door: "desk", by: "phone", found })),
      );
      expect(rows.every((row) => row.request_id !== null)).toBe(true);
      expect(JSON.stringify(rows)).not.toMatch(/59876543[34]/);
    });

    it("shows the desk the full name of the player found or scanned while the event shows full names (T-615)", async () => {
      const event = await newEvent();
      const desk = await newOperator(event);
      const fan = await newPlayer(event);
      const [named] = await owner<{ username: string }>(
        "SELECT username FROM player WHERE id = $1",
        [fan.id],
      );
      await showName(event, fan.id, "Sara Ahmed");
      await owner("UPDATE event SET name_display = 'username' WHERE id = $1", [event]);
      const found = await find(desk.token, event, named?.username ?? "");
      expect(found.json()).toMatchObject({ player: { fullName: null } });
      expect(found.body).not.toMatch(/Sara/);
      await owner(
        "UPDATE event SET name_display = 'full_name', name_audience = 'staff' WHERE id = $1",
        [event],
      );
      expect((await find(desk.token, event, named?.username ?? "")).json()).toMatchObject({
        result: "found",
        player: { username: named?.username, fullName: "Sara Ahmed" },
      });
      const scanned = await app("POST", "/v1/operator/desk/lookup", desk.token, {
        eventId: event,
        code: fan.code,
      });
      expect(scanned.json()).toMatchObject({ player: { fullName: "Sara Ahmed" } });
    });

    it("needs the hand-over ability and stops at 30 finds in 10 minutes", async () => {
      const event = await newEvent();
      const awarder = await newOperator(event, ["award"]);
      const off = await find(awarder.token, event, "someone");
      expect(off.statusCode).toBe(403);
      expect(off.json()).toMatchObject({ code: "ability_off" });
      const desk = await newOperator(event);
      for (let i = 0; i < 30; i += 1) {
        expect((await find(desk.token, event, `nobody_${i}`)).statusCode).toBe(200);
      }
      const limited = await find(desk.token, event, "nobody");
      expect(limited.statusCode).toBe(429);
      expect(limited.headers["retry-after"]).toBeDefined();
    });
  });
});
