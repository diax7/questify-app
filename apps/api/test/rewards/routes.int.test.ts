import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Reward = {
  id: string;
  stock: number;
  unitsOut: number;
  stockLeft: number;
  price: number;
  opensAt: string | null;
};

const key = () => ({ "idempotency-key": randomUUID() });
const heldUrl = (event: string) => `/v1/events/${event}/held-prizes`;

describe.skipIf(TEST_DATABASE_URL === undefined)("rewards over HTTP (T-201, T-202)", () => {
  let db: TestDatabase;
  let test: TestApp;
  let counter = 0;
  let orgId = "";
  let eventId = "";
  let cookie = "";
  let base = "";

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    const [org] = await owner<{ id: string }>(
      "INSERT INTO organizer (name, slug) VALUES ('Najd Events', 'rewards') RETURNING id",
    );
    orgId = org?.id ?? "";
    const staff = await createStaff(db.owner, { email: "owner@rewards.test" });
    await owner(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [orgId, staff],
    );
    cookie = await signInFully(test, "owner@rewards.test");
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, 'Hall B', 'SHOP1', 'Shop Fest', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [orgId],
    );
    eventId = event?.id ?? "";
    base = `/v1/organizers/${orgId}/events/${eventId}`;
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  async function owner<T extends Record<string, unknown>>(sql: string, values: unknown[] = []) {
    return (await db.owner.query<T>(sql, values)).rows;
  }

  /** The event's shop close as the database computes it, as JSON sends it. */
  const closesAtOf = async (event: string): Promise<string | undefined> =>
    (
      await owner<{ at: Date }>(
        "SELECT ends_at + make_interval(days => shop_days_after) AS at FROM event WHERE id = $1",
        [event],
      )
    )[0]?.at.toISOString();

  /** An ended event of the organizer whose window closes `closesIn` from now (negative: closed that long ago). */
  const endedEvent = async (closesIn: string): Promise<{ id: string; url: string }> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, 'Hall B', $2, 'After', 'live', now() - interval '10 days',
               now() + $3::interval - interval '3 days') RETURNING id`,
      [orgId, `AFTER${counter}`, closesIn],
    );
    return {
      id: event?.id ?? "",
      url: `/v1/organizers/${orgId}/events/${event?.id}/shop`,
    };
  };
  const daysOf = async (event: string) =>
    (await owner<{ d: number }>("SELECT shop_days_after AS d FROM event WHERE id = $1", [event]))[0]
      ?.d;
  const audits = async (event: string) =>
    (
      await owner("SELECT 1 FROM audit_log WHERE target_id = $1 AND action = 'event.shop.update'", [
        event,
      ])
    ).length;

  const call = (
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    url: string,
    payload?: object,
    headers: Record<string, string> = {},
  ): Promise<LightMyRequestResponse> =>
    test.app.inject({
      method,
      url,
      headers: withSession(cookie, headers),
      ...(payload === undefined ? {} : { payload }),
    });

  const asPlayer = (
    token: string,
    method: "GET" | "POST",
    url: string,
    headers: Record<string, string> = {},
  ) => test.app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...headers } });

  const putGoal = (token: string | undefined, event: string, payload: object) =>
    test.app.inject({
      method: "PUT",
      url: `/v1/events/${event}/goal`,
      headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
      payload,
    });

  /** A player with a session, enrolled in the event, holding `points` paid through the ledger. */
  const newPlayer = async (points: number, event = eventId): Promise<string> => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`buyer_${counter}`],
    );
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [player?.id, createHash("sha256").update(token).digest()],
    );
    const [enrolled] = await owner<{ id: string }>(
      "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
      [orgId, event, player?.id],
    );
    const [general] = await owner<{ id: string }>("SELECT id FROM category WHERE event_id = $1", [
      event,
    ]);
    const [quest] = await owner<{ id: string }>(
      "INSERT INTO quest (event_id, category_id, type, title_en, points) VALUES ($1, $2, 'scan_qr', 'Q', $3) RETURNING id",
      [event, general?.id, points],
    );
    const [done] = await owner<{ id: string }>(
      `INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method, idempotency_key)
       VALUES ($1, $2, $3, $4, 1, 'qr', $5) RETURNING id`,
      [orgId, event, enrolled?.id, quest?.id, randomUUID()],
    );
    await owner(
      `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, completion_id,
                                 quest_id, actor)
       VALUES ($1, $2, $3, 'quest', $4, $4, $5, $6, 'player')`,
      [orgId, event, enrolled?.id, points, done?.id, quest?.id],
    );
    return token;
  };

  const newReward = async (fields: object = {}): Promise<Reward> => {
    const made = await call(
      "POST",
      `${base}/rewards`,
      { kind: "item", name: { ar: "هودي", en: "Hoodie" }, price: 200, stock: 2, ...fields },
      key(),
    );
    expect(made.statusCode).toBe(201);
    return made.json<{ reward: Reward }>().reward;
  };

  type Held = { id: string; reservedUntil: string; source: string };
  const heldOf = (token: string, event = eventId) => asPlayer(token, "GET", heldUrl(event));
  const reserve = async (token: string, rewardId: string): Promise<string> => {
    const made = await asPlayer(token, "POST", `/v1/rewards/${rewardId}/reserve`, key());
    expect(made.statusCode).toBe(201);
    return made.json<{ redemption: { id: string } }>().redemption.id;
  };
  /** The owner's own switch, which also drops the composed configuration the shop's read is cached with. */
  const shopSwitch = async (enabled: boolean) => {
    const saved = await call("PUT", `${base}/features/shop`, { enabled });
    expect(saved.json()).toEqual({ shop: enabled });
  };
  /** Reserve, with what the player's button showed. */
  const tap = (token: string, rewardId: string, payload?: object, same = key(), at = test) =>
    at.app.inject({
      method: "POST",
      url: `/v1/rewards/${rewardId}/reserve`,
      headers: { authorization: `Bearer ${token}`, ...same },
      ...(payload === undefined ? {} : { payload }),
    });
  const costs = async (rewardId: string, price: number) => {
    const edited = await call("PATCH", `${base}/rewards/${rewardId}`, { price });
    expect(edited.statusCode).toBe(200);
  };
  /** A print of every table's rows: what a call has written shows here, wherever it was, a message in a queue as well. */
  const everything = async (): Promise<Readonly<Record<string, string>>> => {
    const tables = await owner<{ name: string }>(
      `SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables
         WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`,
    );
    const prints = tables.map(
      ({ name }) => `SELECT '${name}' AS name,
           md5(coalesce(string_agg(t::text, ' ' ORDER BY t::text), '')) AS print FROM ${name} t`,
    );
    const rows = await owner<{ name: string; print: string }>(prints.join(" UNION ALL "));
    return Object.fromEntries(rows.map(({ name, print }) => [name, print]));
  };
  /** How many messages have gone out. */
  const told = () => test.mail.sent.length + test.sms.sent.length;
  const balanceOf = async (token: string) =>
    (await asPlayer(token, "GET", `/v1/events/${eventId}/shop`)).json<{ balance: number }>()
      .balance;

  describe("the dashboard", () => {
    it("creates, lists, edits and removes a reward, audited", async () => {
      const reward = await newReward({ opensAt: "2030-01-01T10:00", section: "merch" });
      expect(reward).toMatchObject({ stock: 2, unitsOut: 0, stockLeft: 2 });
      // The event's wall clock in Riyadh, stored as the instant.
      expect(reward.opensAt).toBe("2030-01-01T07:00:00.000Z");
      const listed = (await call("GET", `${base}/rewards`)).json<{
        shop: object;
        rewards: Reward[];
      }>();
      expect(listed.shop).toEqual({
        pickupMinutes: 120,
        daysAfter: 3,
        rules: { ar: null, en: null },
        spendLowersRank: false,
        desk: { location: { ar: null, en: "Hall B" }, pin: null, hours: null },
        handoverConfirm: "collect_first",
        reservation: true,
        state: "open",
        closesAt: await closesAtOf(eventId),
      });
      expect(listed.rewards.map((r) => r.id)).toContain(reward.id);
      const edited = await call("PATCH", `${base}/rewards/${reward.id}`, {
        stock: 5,
        opensAt: null,
      });
      expect(edited.json<{ reward: Reward }>().reward).toMatchObject({ stock: 5, opensAt: null });
      expect((await call("DELETE", `${base}/rewards/${reward.id}`)).statusCode).toBe(204);
      expect((await call("PATCH", `${base}/rewards/${reward.id}`, { stock: 1 })).statusCode).toBe(
        404,
      );
      const actions = await owner<{ action: string }>(
        "SELECT action FROM audit_log WHERE target_id = $1 ORDER BY id",
        [reward.id],
      );
      expect(actions.map((a) => a.action)).toEqual([
        "reward.create",
        "reward.update",
        "reward.remove",
      ]);
    });

    it("refuses bad rewards with the field named", async () => {
      const blank = await call(
        "POST",
        `${base}/rewards`,
        { kind: "item", name: { en: " " }, price: 1, stock: 1 },
        key(),
      );
      expect(blank.json()).toMatchObject({ code: "invalid_reward", details: { field: "name" } });
      const backwards = await call(
        "POST",
        `${base}/rewards`,
        {
          kind: "item",
          name: { en: "X" },
          price: 1,
          stock: 1,
          opensAt: "2030-01-02T10:00",
          closesAt: "2030-01-01T10:00",
        },
        key(),
      );
      expect(backwards.json()).toMatchObject({ details: { field: "closesAt" } });
      const digital = await call(
        "POST",
        `${base}/rewards`,
        { kind: "digital_code", name: { en: "X" }, price: 1, stock: 1 },
        key(),
      );
      expect(digital.statusCode).toBe(400);
    });

    it("keeps the stock above the units reserved (409)", async () => {
      const reward = await newReward({ price: 10, stock: 2 });
      const token = await newPlayer(100);
      await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, key());
      const lowered = await call("PATCH", `${base}/rewards/${reward.id}`, { stock: 0 });
      expect(lowered.statusCode).toBe(409);
      expect(lowered.json()).toMatchObject({
        code: "stock_below_reserved",
        details: { unitsOut: 1 },
      });
    });

    it("answers 404 for another event's reward and another organizer's event", async () => {
      const reward = await newReward();
      const [other] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP2', 'Other', now() + interval '1 day', now() + interval '2 days') RETURNING id`,
        [orgId],
      );
      const elsewhere = `/v1/organizers/${orgId}/events/${other?.id}/rewards/${reward.id}`;
      expect((await call("PATCH", elsewhere, { stock: 9 })).statusCode).toBe(404);
      expect((await call("DELETE", elsewhere)).statusCode).toBe(404);
      const [stranger] = await owner<{ id: string }>(
        "INSERT INTO organizer (name, slug) VALUES ('Tabuk', 'rewards-b') RETURNING id",
      );
      expect(
        (await call("GET", `/v1/organizers/${stranger?.id}/events/${eventId}/rewards`)).statusCode,
      ).toBe(404);
    });

    it("saves the shop settings and refuses them out of range", async () => {
      const saved = await call("PUT", `${base}/shop`, {
        pickupMinutes: 60,
        rules: { en: "One per person." },
      });
      expect(saved.json()).toEqual({
        shop: {
          pickupMinutes: 60,
          daysAfter: 3,
          rules: { ar: null, en: "One per person." },
          spendLowersRank: false,
          desk: { location: { ar: null, en: "Hall B" }, pin: null, hours: null },
          handoverConfirm: "collect_first",
          reservation: true,
          state: "open",
          closesAt: await closesAtOf(eventId),
        },
      });
      expect((await call("PUT", `${base}/shop`, { pickupMinutes: 5 })).statusCode).toBe(400);
      await call("PUT", `${base}/shop`, { pickupMinutes: 120, rules: { en: "" } });
    });

    it("writes the shop's rules one language at a time: the one that is left out stays, an empty one goes", async () => {
      const en = "One per person.";
      const ar = "واحدة لكل شخص.";
      for (const [rules, after] of [
        [{ en }, { ar: null, en }],
        [{ ar }, { ar, en }],
        [{}, { ar, en }],
        [{ en: " " }, { ar, en: null }],
        [{ ar: "" }, { ar: null, en: null }],
      ]) {
        const saved = await call("PUT", `${base}/shop`, { rules });
        expect(saved.json().shop.rules).toEqual(after);
      }
    });

    it("answers every field of a reward, and its settings in the audit", async () => {
      const reward = await newReward({
        name: { ar: "قبعة", en: "Cap" },
        description: { en: "Blue" },
        price: 30,
        stock: 4,
        perPlayerLimit: 2,
        opensAt: "2030-01-01T10:00",
        closesAt: "2030-01-02T10:00",
        section: "food",
        tags: { new: true, limited: true },
      });
      expect(reward).toEqual({
        id: reward.id,
        kind: "item",
        name: { ar: "قبعة", en: "Cap" },
        description: { ar: null, en: "Blue" },
        price: 30,
        stock: 4,
        unitsOut: 0,
        stockLeft: 4,
        perPlayerLimit: 2,
        opensAt: "2030-01-01T07:00:00.000Z",
        closesAt: "2030-01-02T07:00:00.000Z",
        section: "food",
        tags: { new: true, limited: true },
        image: null,
        position: expect.any(Number),
        lowCodes: false,
      });
      const [logged] = await owner<{ after: Record<string, unknown> }>(
        "SELECT after FROM audit_log WHERE target_id = $1 AND action = 'reward.create'",
        [reward.id],
      );
      expect(logged?.after).toMatchObject({
        opensAt: "2030-01-01T07:00:00.000Z",
        closesAt: "2030-01-02T07:00:00.000Z",
        perPlayerLimit: 2,
      });
    });

    it("edits each field the patch names, refuses bad values, and audits only a real change", async () => {
      const reward = await newReward();
      const edited = await call("PATCH", `${base}/rewards/${reward.id}`, {
        price: 7,
        perPlayerLimit: 3,
        tags: { new: true },
        closesAt: "2030-01-01T10:00",
      });
      expect(edited.json<{ reward: object }>().reward).toMatchObject({
        price: 7,
        perPlayerLimit: 3,
        tags: { new: true, limited: false },
        closesAt: "2030-01-01T07:00:00.000Z",
      });
      expect(
        (
          await call("PATCH", `${base}/rewards/${reward.id}`, { opensAt: "2030-01-01T11:00" })
        ).json(),
      ).toMatchObject({ code: "invalid_reward", details: { field: "closesAt" } });
      for (const bad of [
        { price: 0 },
        { price: 1_000_001 },
        { perPlayerLimit: 0 },
        { perPlayerLimit: 101 },
        { opensAt: "x2030-01-01T10:00" },
        { opensAt: "2030-01-01T10:00:00" },
        { name: { fr: "Chapeau" } },
        { name: { en: "x".repeat(121) } },
        { tags: { hot: true } },
      ]) {
        expect(
          (await call("PATCH", `${base}/rewards/${reward.id}`, bad)).statusCode,
          JSON.stringify(bad),
        ).toBe(400);
      }
      expect((await call("PATCH", `${base}/rewards/${reward.id}`, { price: 7 })).statusCode).toBe(
        200,
      );
      const updates = await owner(
        "SELECT 1 FROM audit_log WHERE target_id = $1 AND action = 'reward.update'",
        [reward.id],
      );
      expect(updates).toHaveLength(1);
    });

    it("lets the stock fall to what is reserved and shows what is left", async () => {
      const reward = await newReward({ price: 10, stock: 3 });
      const token = await newPlayer(100);
      await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, key());
      const lowered = await call("PATCH", `${base}/rewards/${reward.id}`, { stock: 1 });
      expect(lowered.json<{ reward: object }>().reward).toMatchObject({
        stock: 1,
        unitsOut: 1,
        stockLeft: 0,
      });
      await call("PATCH", `${base}/rewards/${reward.id}`, { stock: 4 });
      const listed = (await call("GET", `${base}/rewards`)).json<{ rewards: Reward[] }>();
      expect(listed.rewards.find((r) => r.id === reward.id)).toMatchObject({
        stock: 4,
        unitsOut: 1,
        stockLeft: 3,
      });
    });

    it("answers 404 for an event that is not the organizer's", async () => {
      const missing = `/v1/organizers/${orgId}/events/${randomUUID()}`;
      expect((await call("GET", `${missing}/rewards`)).statusCode).toBe(404);
      expect(
        (
          await call(
            "POST",
            `${missing}/rewards`,
            { kind: "item", name: { en: "X" }, price: 1, stock: 1 },
            key(),
          )
        ).statusCode,
      ).toBe(404);
      expect((await call("PUT", `${missing}/shop`, { daysAfter: 1 })).statusCode).toBe(404);
    });

    it("refuses changes once the event is archived, but not after it ended", async () => {
      const [archived] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP3', 'Old', 'archived', now() - interval '9 days', now() - interval '8 days') RETURNING id`,
        [orgId],
      );
      const old = `/v1/organizers/${orgId}/events/${archived?.id}`;
      const refused = await call(
        "POST",
        `${old}/rewards`,
        { kind: "item", name: { en: "X" }, price: 1, stock: 1 },
        key(),
      );
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: "event_archived" });
      expect((await call("PUT", `${old}/shop`, { daysAfter: 1 })).json()).toMatchObject({
        code: "event_archived",
      });
      const [ended] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP4', 'Done', 'ended', now() - interval '2 days', now() - interval '1 day') RETURNING id`,
        [orgId],
      );
      const made = await call(
        "POST",
        `/v1/organizers/${orgId}/events/${ended?.id}/rewards`,
        { kind: "experience", name: { en: "Tour" }, price: 1, stock: 1 },
        key(),
      );
      expect(made.statusCode).toBe(201);
    });

    it("adds up to 100 rewards to an event, at the end, and refuses the next", async () => {
      const [crowded] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP5', 'Busy', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [orgId],
      );
      await owner(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total, position)
         SELECT $1, 'item', 'R' || n, 1, 1, n FROM generate_series(0, 97) AS n`,
        [crowded?.id],
      );
      await owner(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total, position, status)
         VALUES ($1, 'item', 'Gone', 1, 1, 500, 'removed')`,
        [crowded?.id],
      );
      const url = `/v1/organizers/${orgId}/events/${crowded?.id}/rewards`;
      const body = { kind: "item", name: { en: "Last" }, price: 1, stock: 1 };
      const last = await call("POST", url, body, key());
      expect(last.statusCode).toBe(201);
      expect(last.json<{ reward: { position: number } }>().reward.position).toBe(98);
      expect((await call("POST", url, body, key())).statusCode).toBe(201);
      const over = await call("POST", url, body, key());
      expect(over.statusCode).toBe(409);
      expect(over.json()).toMatchObject({ code: "limit_reached", details: { limit: 100 } });
    });

    it("stores the shop settings, keeps what is not sent, and audits only a change", async () => {
      const [quiet] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP6', 'Quiet', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [orgId],
      );
      const url = `/v1/organizers/${orgId}/events/${quiet?.id}`;
      expect((await call("PUT", `${url}/shop`, { daysAfter: 30 })).statusCode).toBe(200);
      expect((await call("PUT", `${url}/shop`, { daysAfter: 31 })).statusCode).toBe(400);
      expect((await call("PUT", `${url}/shop`, { daysAfter: -1 })).statusCode).toBe(400);
      expect((await call("PUT", `${url}/shop`, {})).statusCode).toBe(200);
      expect((await call("PUT", `${url}/shop`, { rules: { ar: "واحدة" } })).statusCode).toBe(200);
      expect((await call("GET", `${url}/rewards`)).json()).toMatchObject({
        shop: { pickupMinutes: 120, daysAfter: 30, rules: { ar: "واحدة", en: null } },
      });
      const audited = await owner(
        "SELECT 1 FROM audit_log WHERE target_id = $1 AND action = 'event.shop.update'",
        [quiet?.id],
      );
      expect(audited).toHaveLength(2);
    });
  });

  describe("the shop's window after the end (T-410, ADR-336)", () => {
    it("takes a longer window while open, answers its close, and refuses a shorter one", async () => {
      const event = await endedEvent("1 day");
      const longer = await call("PUT", event.url, { daysAfter: 5 });
      expect(longer.statusCode).toBe(200);
      expect(longer.json()).toMatchObject({
        shop: { daysAfter: 5, state: "open", closesAt: await closesAtOf(event.id) },
      });
      const shorter = await call("PUT", event.url, { daysAfter: 4 });
      expect(shorter.statusCode).toBe(409);
      expect(shorter.json()).toMatchObject({
        code: "shop_window_locked",
        details: { reason: "shorter" },
        message: { ar: expect.stringContaining("أيام بقاء المتجر"), en: expect.any(String) },
      });
      expect((await call("PUT", event.url, { daysAfter: 5, pickupMinutes: 60 })).statusCode).toBe(
        200,
      );
      expect((await call("PUT", event.url, { pickupMinutes: 90 })).statusCode).toBe(200);
      expect(await daysOf(event.id)).toBe(5);
      expect(await audits(event.id)).toBe(3);
    });

    it("freezes a closed window on the database's clock, the API's own clock unasked", async () => {
      const event = await endedEvent("-1 minute");
      // The API's clock runs 5 minutes behind: by it the shop would still be open.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() - 5 * 60_000);
      try {
        for (const daysAfter of [10, 4, 1]) {
          const refused = await call("PUT", event.url, { daysAfter });
          expect(refused.statusCode, String(daysAfter)).toBe(409);
          expect(refused.json()).toMatchObject({
            code: "shop_window_locked",
            details: { reason: "closed" },
          });
        }
        const same = await call("PUT", event.url, { daysAfter: 3, rules: { en: "Thanks." } });
        expect(same.statusCode).toBe(200);
        expect(same.json()).toMatchObject({ shop: { state: "closed", daysAfter: 3 } });
        const listed = await call("GET", event.url.replace(/shop$/, "rewards"));
        expect(listed.json()).toMatchObject({
          shop: { state: "closed", closesAt: await closesAtOf(event.id) },
        });
      } finally {
        vi.useRealTimers();
      }
      expect(await daysOf(event.id)).toBe(3);
      expect(await audits(event.id)).toBe(1);
    });

    it("answers closed when the guard refuses a request whose transaction began before the close", async () => {
      const event = await endedEvent("1 day");
      const [{ closes } = { closes: new Date() }] = await owner<{ closes: Date }>(
        `UPDATE event SET ends_at = clock_timestamp() + interval '2 seconds' - interval '3 days' WHERE id = $1
         RETURNING ends_at + interval '3 days' AS closes`,
        [event.id],
      );
      await db.owner.query("BEGIN");
      let pending: Promise<LightMyRequestResponse> | undefined;
      try {
        await db.owner.query("SELECT 1 FROM event WHERE id = $1 FOR UPDATE", [event.id]);
        pending = call("PUT", event.url, { daysAfter: 5 });
        let waiting: { started: Date; query: string }[] = [];
        for (let attempt = 0; attempt < 100 && waiting.length === 0; attempt += 1) {
          // A transaction reads one snapshot of the statistics unless it is cleared first.
          await owner("SELECT pg_stat_clear_snapshot()");
          waiting = await owner<{ started: Date; query: string }>(
            `SELECT xact_start AS started, query FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'
               AND query LIKE '%event_status_now(status, starts_at, ends_at)%FROM event%FOR NO KEY UPDATE%'`,
          );
          if (waiting.length === 0) await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(waiting[0]?.query).toContain("FOR NO KEY UPDATE");
        // updateShop waits on the event lock in a transaction begun before the close: by its `now()` the shop is open.
        expect(waiting).toHaveLength(1);
        expect(waiting[0]?.started.getTime()).toBeLessThan(closes.getTime());
        await new Promise((resolve) => setTimeout(resolve, 2500));
      } finally {
        await db.owner.query("COMMIT");
      }
      const refused = await pending;
      expect(refused?.statusCode).toBe(409);
      expect(refused?.json()).toMatchObject({
        code: "shop_window_locked",
        details: { reason: "closed" },
      });
      expect(await daysOf(event.id)).toBe(3);
      expect(await audits(event.id)).toBe(0);
    });
  });

  describe("the player's shop", () => {
    it("reserves, shows it and cancels it, with the balance moving each time", async () => {
      const reward = await newReward({ price: 200, stock: 1 });
      const token = await newPlayer(300);
      const shop = await asPlayer(token, "GET", `/v1/events/${eventId}/shop`);
      expect(shop.statusCode).toBe(200);
      expect(shop.json()).toMatchObject({
        balance: 300,
        shop: { state: "open", firstRedemption: true },
      });
      const reserved = await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, key());
      expect(reserved.statusCode).toBe(201);
      const body = reserved.json<{
        redemption: { id: string };
        balance: number;
        stockLeft: number;
      }>();
      expect(body).toMatchObject({ balance: 100, stockLeft: 0, replayed: false });
      const after = (await asPlayer(token, "GET", `/v1/events/${eventId}/shop`)).json<{
        shop: { firstRedemption: boolean };
        redemptions: { id: string; status: string }[];
      }>();
      expect(after.shop.firstRedemption).toBe(false);
      expect(after.redemptions[0]).toMatchObject({ id: body.redemption.id, status: "reserved" });
      const other = await newPlayer(500);
      const sold = await asPlayer(other, "POST", `/v1/rewards/${reward.id}/reserve`, key());
      expect(sold.json()).toMatchObject({ code: "sold_out" });
      expect(
        (await asPlayer(other, "POST", `/v1/redemptions/${body.redemption.id}/cancel`)).statusCode,
      ).toBe(404);
      const cancelled = await asPlayer(
        token,
        "POST",
        `/v1/redemptions/${body.redemption.id}/cancel`,
      );
      expect(cancelled.json()).toMatchObject({
        balance: 300,
        stockLeft: 1,
        redemption: { status: "cancelled" },
      });
    });

    it("answers each refusal with its code", async () => {
      const token = await newPlayer(50);
      const dear = await newReward({ price: 100 });
      expect(
        (await asPlayer(token, "POST", `/v1/rewards/${dear.id}/reserve`, key())).json(),
      ).toMatchObject({ code: "not_enough_balance" });
      const later = await newReward({ price: 1, opensAt: "2099-01-01T10:00" });
      expect(
        (await asPlayer(token, "POST", `/v1/rewards/${later.id}/reserve`, key())).json(),
      ).toMatchObject({ code: "reward_not_open", details: { reason: "not_started" } });
      const once = await newReward({ price: 1, perPlayerLimit: 1 });
      await asPlayer(token, "POST", `/v1/rewards/${once.id}/reserve`, key());
      expect(
        (await asPlayer(token, "POST", `/v1/rewards/${once.id}/reserve`, key())).json(),
      ).toMatchObject({ code: "reward_limit_reached", details: { limit: 1 } });
      expect(
        (await asPlayer(token, "POST", `/v1/rewards/${randomUUID()}/reserve`, key())).statusCode,
      ).toBe(404);
    });

    it("answers 403 feature_off to a reserve while the event's shop is off (T-602c)", async () => {
      const token = await newPlayer(50);
      const reward = await newReward({ price: 1 });
      await owner(
        `UPDATE event SET config = jsonb_set(config, '{features}', coalesce(config -> 'features', '{}')
           || '{"shop": false}'::jsonb) WHERE id = $1`,
        [eventId],
      );
      try {
        const refused = await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, key());
        expect([refused.statusCode, refused.json().code]).toEqual([403, "feature_off"]);
      } finally {
        await owner("UPDATE event SET config = config #- '{features,shop}' WHERE id = $1", [
          eventId,
        ]);
      }
    });

    it("needs a session, membership and an Idempotency-Key", async () => {
      const reward = await newReward({ price: 1 });
      expect(
        (await test.app.inject({ method: "GET", url: `/v1/events/${eventId}/shop` })).statusCode,
      ).toBe(401);
      const token = await newPlayer(10);
      expect((await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`)).statusCode).toBe(
        400,
      );
      expect((await asPlayer(token, "GET", `/v1/events/${randomUUID()}/shop`)).statusCode).toBe(
        404,
      );
    });

    it("answers the shop uncached, with every field of a reward", async () => {
      const reward = await newReward({ price: 5, stock: 3, section: "merch", tags: { new: true } });
      const token = await newPlayer(20);
      const shop = await asPlayer(token, "GET", `/v1/events/${eventId}/shop`);
      expect(shop.headers["cache-control"]).toBe("no-store");
      const body = shop.json<{ rewards: { id: string }[] }>();
      expect(body.rewards.find((r) => r.id === reward.id)).toEqual({
        id: reward.id,
        kind: "item",
        name: { ar: "هودي", en: "Hoodie" },
        description: { ar: null, en: null },
        price: 5,
        stockLeft: 3,
        perPlayerLimit: null,
        heldByMe: 0,
        opensAt: null,
        closesAt: null,
        section: "merch",
        tags: { new: true, limited: false, popular: false },
        communityLock: null,
        image: null,
      });
    });

    it("replays a retry with the first answer, and refuses a pending member's refusal", async () => {
      const reward = await newReward({ price: 5, stock: 3 });
      const token = await newPlayer(20);
      const same = key();
      const first = await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, same);
      const again = await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, same);
      expect(first.statusCode).toBe(201);
      expect(again.statusCode).toBe(201);
      expect(again.json<{ redemption: object }>().redemption).toEqual(
        first.json<{ redemption: object }>().redemption,
      );
      const pending = await newPlayer(20);
      await owner(
        "UPDATE enrollment SET status = 'pending' WHERE player_id = (SELECT id FROM player WHERE username = $1)",
        [`buyer_${counter}`],
      );
      const refused = await asPlayer(pending, "POST", `/v1/rewards/${reward.id}/reserve`, key());
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({
        code: "enrollment_inactive",
        details: { reason: "pending" },
      });
    });

    describe("the price on the button (FR-506)", () => {
      it("is the only one ever taken: at another, dearer or cheaper, nothing is written anywhere", async () => {
        const once = { price: 40, perPlayerLimit: 1 };
        const item = await newReward({ ...once, stock: 1 });
        const digital = await newReward({ ...once, kind: "digital", stock: undefined });
        await call("POST", `${base}/rewards/${digital.id}/codes`, { codes: ["LAST-1"] }, key());
        const token = await newPlayer(100);
        await owner("UPDATE event SET spend_lowers_rank = true WHERE id = $1", [eventId]);
        try {
          for (const { id } of [item, digital]) {
            for (const price of [60, 20]) {
              await costs(id, price);
              const before = [await everything(), told()];
              const refused = await tap(token, id, { price: 40 });
              expect(refused.statusCode).toBe(409);
              expect(refused.json()).toEqual({
                code: "price_changed",
                message: { ar: expect.any(String), en: expect.any(String) },
                details: {},
              });
              expect([await everything(), told()]).toEqual(before);
            }
            // So the only unit, the only code and the limit of one are all still there for the price of now.
            const before = await everything();
            const made = await tap(token, id, { price: 20 });
            expect(made.json()).toMatchObject({ redemption: { price: 20 }, stockLeft: 0 });
            const after = await everything();
            const written = Object.keys(after).filter((name) => after[name] !== before[name]);
            expect(written).toEqual(
              expect.arrayContaining(
                ["enrollment", "ledger_entry", "ranking_repair", "redemption", "reward"].map(
                  (name) => `public.${name}`,
                ),
              ),
            );
          }
          expect(await balanceOf(token)).toBe(60);
        } finally {
          await owner("UPDATE event SET spend_lowers_rank = false WHERE id = $1", [eventId]);
        }
      });

      it("counts for a new reservation only: the same request gets its first answer, whatever the reward costs since", async () => {
        const reward = await newReward({ price: 40 });
        const token = await newPlayer(100);
        const same = key();
        const first = await tap(token, reward.id, { price: 40 }, same);
        expect(first.statusCode).toBe(201);
        await costs(reward.id, 60);
        const again = await tap(token, reward.id, { price: 40 }, same);
        expect([again.statusCode, again.json()]).toEqual([201, first.json()]);
        // The stored answer is gone after a day; then the reservation itself tells.
        const later = await startApp(db);
        try {
          const retold = await tap(token, reward.id, { price: 40 }, same, later);
          expect(retold.statusCode).toBe(200);
          expect(retold.json()).toEqual({ ...first.json<object>(), replayed: true });
        } finally {
          await later.close();
        }
        expect(await balanceOf(token)).toBe(60);
      });

      it("is a whole number, and an older app that does not say it pays what the reward costs", async () => {
        const reward = await newReward({ price: 40 });
        const token = await newPlayer(100);
        for (const payload of [{ price: 39.5 }, { price: -1 }, { price: "40" }, { cost: 40 }]) {
          expect((await tap(token, reward.id, payload)).statusCode).toBe(400);
        }
        expect(await balanceOf(token)).toBe(100);
        for (const payload of [undefined, {}]) {
          expect((await tap(token, reward.id, payload)).statusCode).toBe(201);
        }
        expect(await balanceOf(token)).toBe(20);
      });
    });

    it("refuses a reservation once the shop has closed, and a cancel once it expired", async () => {
      const [over] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'SHOP7', 'Over', 'ended', now() - interval '9 days', now() - interval '8 days') RETURNING id`,
        [orgId],
      );
      const late = await newPlayer(50, over?.id);
      const [gone] = await owner<{ id: string }>(
        "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Late', 1, 1) RETURNING id",
        [over?.id],
      );
      const closed = await asPlayer(late, "POST", `/v1/rewards/${gone?.id}/reserve`, key());
      expect(closed.statusCode).toBe(403);
      expect(closed.json()).toMatchObject({ code: "shop_closed", details: { reason: "closed" } });

      const reward = await newReward({ price: 5, stock: 1 });
      const token = await newPlayer(20);
      const reserved = (
        await asPlayer(token, "POST", `/v1/rewards/${reward.id}/reserve`, key())
      ).json<{ redemption: { id: string } }>();
      await owner(
        "UPDATE redemption SET reserved_until = now() - interval '1 minute' WHERE id = $1",
        [reserved.redemption.id],
      );
      await owner("SELECT expire_one_reservation()");
      const ended = await asPlayer(
        token,
        "POST",
        `/v1/redemptions/${reserved.redemption.id}/cancel`,
      );
      expect(ended.statusCode).toBe(409);
      expect(ended.json()).toMatchObject({
        code: "reservation_ended",
        details: { status: "expired" },
      });
    });

    it("pins a goal, shows it in the shop and clears it (T-213)", async () => {
      const reward = await newReward({ price: 50 });
      const token = await newPlayer(10);
      const pinned = await putGoal(token, eventId, { rewardId: reward.id });
      expect(pinned.statusCode).toBe(200);
      expect(pinned.json()).toEqual({ goalRewardId: reward.id });
      const shop = await asPlayer(token, "GET", `/v1/events/${eventId}/shop`);
      expect(shop.json<{ goalRewardId: string | null }>().goalRewardId).toBe(reward.id);
      expect((await putGoal(token, eventId, { rewardId: reward.id })).statusCode).toBe(200);
      expect((await putGoal(token, eventId, { rewardId: null })).json()).toEqual({
        goalRewardId: null,
      });
      const cleared = await asPlayer(token, "GET", `/v1/events/${eventId}/shop`);
      expect(cleared.json<{ goalRewardId: string | null }>().goalRewardId).toBeNull();
    });

    it("refuses a goal without a session, a bad body, a stranger and a reward not in the shop", async () => {
      const reward = await newReward({ price: 50 });
      const token = await newPlayer(10);
      expect((await putGoal(undefined, eventId, { rewardId: reward.id })).statusCode).toBe(401);
      expect((await putGoal(token, eventId, {})).statusCode).toBe(400);
      expect((await putGoal(token, eventId, { rewardId: "x" })).statusCode).toBe(400);
      expect((await putGoal(token, eventId, { rewardId: null, extra: 1 })).statusCode).toBe(400);
      expect((await putGoal(token, randomUUID(), { rewardId: null })).statusCode).toBe(404);
      expect((await putGoal(token, eventId, { rewardId: randomUUID() })).statusCode).toBe(404);
      expect((await call("DELETE", `${base}/rewards/${reward.id}`)).statusCode).toBe(204);
      const removed = await putGoal(token, eventId, { rewardId: reward.id });
      expect(removed.statusCode).toBe(404);
      expect(removed.json()).toMatchObject({ code: "not_found" });
    });
  });

  describe("prizes players still hold (T-602d)", () => {
    it("lists a prize reserved before the shop went off, with the desk, and nothing it should hide", async () => {
      const reward = await newReward({ price: 10, stock: 5 });
      const token = await newPlayer(100);
      const id = await reserve(token, reward.id);
      await shopSwitch(false);
      try {
        const shop = await asPlayer(token, "GET", `/v1/events/${eventId}/shop`);
        expect([shop.statusCode, shop.json().code]).toEqual([403, "feature_off"]);
        const held = await heldOf(token);
        expect(held.statusCode).toBe(200);
        expect(held.headers["cache-control"]).toBe("no-store");
        const body = held.json<{ desk: object; prizes: Held[] }>();
        expect(body.desk).toMatchObject({
          location: { en: "Hall B" },
          confirm: "collect_first",
          state: "open",
        });
        expect(body.prizes).toEqual([
          {
            id,
            kind: "item",
            name: { ar: "هودي", en: "Hoodie" },
            reservedUntil: expect.any(String),
            collectUntil: null,
            rank: null,
            source: "shop",
          },
        ]);
      } finally {
        await shopSwitch(true);
      }
    });

    it("lists only the bearer's own active holdings, soonest deadline first", async () => {
      const reward = await newReward({ price: 5, stock: 10 });
      const mine = await newPlayer(100);
      const theirs = await newPlayer(100);
      const cancelled = await reserve(mine, reward.id);
      const later = await reserve(mine, reward.id);
      const sooner = await reserve(mine, reward.id);
      const other = await reserve(theirs, reward.id);
      await asPlayer(mine, "POST", `/v1/redemptions/${cancelled}/cancel`);
      await owner(
        "UPDATE redemption SET reserved_until = now() + interval '5 minutes' WHERE id = $1",
        [sooner],
      );
      const body = (await heldOf(mine)).json<{ prizes: Held[] }>();
      expect(body.prizes.map((prize) => prize.id)).toEqual([sooner, later]);
      const others = (await heldOf(theirs)).json<{ prizes: Held[] }>();
      expect(others.prizes.map((prize) => prize.id)).toEqual([other]);
    });

    it("finds an old held prize behind more than 100 newer redemptions", async () => {
      const reward = await newReward({ price: 5, stock: 10 });
      const token = await newPlayer(100);
      const old = await reserve(token, reward.id);
      await owner(
        `INSERT INTO redemption (organizer_id, event_id, enrollment_id, reward_id, price, status, idempotency_key,
                                 reserved_until, ended_at, ended_by, created_at)
         SELECT d.organizer_id, d.event_id, d.enrollment_id, d.reward_id, d.price, 'cancelled', 'newer-' || g,
                d.reserved_until, now(), 'player', now() + g * interval '1 second'
         FROM redemption d CROSS JOIN generate_series(1, 120) g WHERE d.id = $1`,
        [old],
      );
      const body = (await heldOf(token)).json<{ prizes: Held[] }>();
      expect(body.prizes.map((prize) => prize.id)).toEqual([old]);
    });

    it("stops listing a prize once its time ran out", async () => {
      const reward = await newReward({ price: 5, stock: 10 });
      const token = await newPlayer(100);
      const gone = await reserve(token, reward.id);
      const kept = await reserve(token, reward.id);
      await owner(
        "UPDATE redemption SET reserved_until = now() - interval '1 minute' WHERE id = $1",
        [gone],
      );
      await owner("SELECT expire_one_reservation()");
      const body = (await heldOf(token)).json<{ prizes: Held[] }>();
      expect(body.prizes.map((prize) => prize.id)).toEqual([kept]);
    });

    it("answers a stranger, a pending member and a missing session without a prize", async () => {
      const reward = await newReward({ price: 5, stock: 10 });
      const member = await newPlayer(100);
      await reserve(member, reward.id);
      const stranger = await newPlayer(10, (await endedEvent("1 day")).id);
      expect((await heldOf(stranger)).statusCode).toBe(404);
      expect((await heldOf(member, randomUUID())).statusCode).toBe(404);
      const pending = await newPlayer(10);
      await owner(
        "UPDATE enrollment SET status = 'pending' WHERE player_id = (SELECT id FROM player WHERE username = $1)",
        [`buyer_${counter}`],
      );
      expect((await heldOf(pending)).statusCode).toBe(404);
      const anonymous = await test.app.inject({ method: "GET", url: heldUrl(eventId) });
      expect(anonymous.statusCode).toBe(401);
    });

    it("counts the prizes players hold for the team, only reserved ones of active members", async () => {
      const [fresh] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall B', 'HELD1', 'Held', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [orgId],
      );
      const event = fresh?.id ?? "";
      const [reward] = await owner<{ id: string }>(
        "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Cap', 5, 20) RETURNING id",
        [event],
      );
      const url = `/v1/organizers/${orgId}/events/${event}/held-prizes`;
      expect((await call("GET", url)).json()).toEqual({ held: 0 });
      const first = await newPlayer(100, event);
      const second = await newPlayer(100, event);
      const left = await newPlayer(100, event);
      await reserve(first, reward?.id ?? "");
      await reserve(first, reward?.id ?? "");
      const cancelled = await reserve(second, reward?.id ?? "");
      await reserve(left, reward?.id ?? "");
      await asPlayer(second, "POST", `/v1/redemptions/${cancelled}/cancel`);
      expect((await call("GET", url)).json()).toEqual({ held: 3 });
      await owner(
        "UPDATE enrollment SET status = 'removed' WHERE player_id = (SELECT id FROM player WHERE username = $1)",
        [`buyer_${counter}`],
      );
      expect((await call("GET", url)).json()).toEqual({ held: 2 });
    });

    it("leaves rehearsal accounts out of the team's count (FOLLOWUPS batch 20)", async () => {
      const [fresh] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall C', 'HELD3', 'Rehearsed', 'scheduled', now() + interval '1 day', now() + interval '2 days')
         RETURNING id`,
        [orgId],
      );
      const event = fresh?.id ?? "";
      const [reward] = await owner<{ id: string }>(
        "INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Cap', 5, 20) RETURNING id",
        [event],
      );
      for (const via of ["rehearsal", "code"]) {
        const [player] = await owner<{ id: string }>(
          "INSERT INTO player (username) VALUES ($1) RETURNING id",
          [`held_${via}`],
        );
        const [enrolled] = await owner<{ id: string }>(
          "INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via) VALUES ($1, $2, $3, $4) RETURNING id",
          [orgId, event, player?.id, via],
        );
        await owner(
          `INSERT INTO redemption (organizer_id, event_id, enrollment_id, reward_id, price, idempotency_key, reserved_until)
           VALUES ($1, $2, $3, $4, 5, $5, now() + interval '1 day')`,
          [orgId, event, enrolled?.id, reward?.id, randomUUID()],
        );
      }
      const url = `/v1/organizers/${orgId}/events/${event}/held-prizes`;
      expect((await call("GET", url)).json()).toEqual({ held: 1 });
    });

    it("keeps the team's count to its own organizer's events", async () => {
      const [rival] = await owner<{ id: string }>(
        "INSERT INTO organizer (name, slug) VALUES ('Rival Events', 'rival-held') RETURNING id",
      );
      const rivalStaff = await createStaff(db.owner, { email: "owner@rival-held.test" });
      await owner(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
        [rival?.id, rivalStaff],
      );
      const rivalCookie = await signInFully(test, "owner@rival-held.test");
      const own = `/v1/organizers/${orgId}/events/${eventId}/held-prizes`;
      const across = await test.app.inject({
        method: "GET",
        url: `/v1/organizers/${rival?.id}/events/${eventId}/held-prizes`,
        headers: withSession(rivalCookie),
      });
      expect([across.statusCode, across.json().code]).toEqual([404, "not_found"]);
      const into = await test.app.inject({
        method: "GET",
        url: own,
        headers: withSession(rivalCookie),
      });
      expect(into.statusCode).toBe(404);
      expect((await test.app.inject({ method: "GET", url: own })).statusCode).toBe(401);
    });

    it("answers an editor limited to other events as not found, and their own as a count", async () => {
      const [allowed] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, desk_location_en, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, 'Hall C', 'HELD2', 'Allowed', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [orgId],
      );
      const editor = await createStaff(db.owner, { email: "editor@rewards-held.test" });
      await owner(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role, event_scope) VALUES ($1, $2, 'editor', $3)",
        [orgId, editor, [allowed?.id]],
      );
      const limited = await signInFully(test, "editor@rewards-held.test");
      const read = (event: string | undefined) =>
        test.app.inject({
          method: "GET",
          url: `/v1/organizers/${orgId}/events/${event}/held-prizes`,
          headers: withSession(limited),
        });
      await reserve(await newPlayer(100), (await newReward({ price: 5, stock: 10 })).id);
      const outside = await read(eventId);
      expect([outside.statusCode, outside.json().code]).toEqual([404, "not_found"]);
      const inside = await read(allowed?.id);
      expect([inside.statusCode, inside.json()]).toEqual([200, { held: 0 }]);
    });
  });
});
