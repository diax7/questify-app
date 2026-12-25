import { createHash, randomBytes, randomUUID } from "node:crypto";
import { activityPageSchema, questsNextSchema } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;

const CONFIG = {
  enter_code: { code: "SECRET" },
  submission: { accepts: ["text"], autoApprove: false, resubmit: false },
};

/**
 * Inside an event over HTTP (T-113): its Home and quests for members, and the quest an organizer pins as Up next.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the event home over HTTP", () => {
  let db: TestDatabase;
  let test: TestApp;
  let organizer: string;
  let otherOrganizer: string;
  let cookie: string;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    const made = async (name: string) =>
      (
        await db.owner.query<{ id: string }>(
          "INSERT INTO organizer (name, slug) VALUES ($1, $1) RETURNING id",
          [name],
        )
      ).rows[0]?.id ?? "";
    organizer = await made("home-org");
    otherOrganizer = await made("home-other");
    const editor = await createStaff(db.owner, { email: "editor@home.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
      [organizer, editor],
    );
    cookie = await signInFully(test, "editor@home.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;

  const focusOf = async (event: string) =>
    (
      await owner<{ focus_quest_id: string | null }>(
        "SELECT focus_quest_id FROM event WHERE id = $1",
        [event],
      )
    )[0]?.focus_quest_id;

  const shopsOf = (context: { playerId?: string; organizerId?: string }) =>
    withRequestContext(db.app, context, async () =>
      (await db.app.query("SELECT event_id FROM own_open_shops()")).rows.map(
        (row: Row) => row["event_id"],
      ),
    );

  type EventSpec = { org?: string; status?: string; startsIn?: string; endsIn?: string };

  const newEvent = async (spec: EventSpec = {}): Promise<{ id: string; category: string }> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_ar, name_en, venue_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'مهرجان', 'Home Fest', 'Hall 3', $3, now() + $4::interval, now() + $5::interval) RETURNING id`,
      [
        spec.org ?? organizer,
        `HOME${counter}`,
        spec.status ?? "live",
        spec.startsIn ?? "-1 hour",
        spec.endsIn ?? "1 day",
      ],
    );
    const [category] = await owner<{ id: string }>("SELECT id FROM category WHERE event_id = $1", [
      event?.id,
    ]);
    return { id: event?.id ?? "", category: category?.id ?? "" };
  };

  const newQuest = async (
    event: { id: string; category: string },
    fields: {
      points?: number;
      cap?: number;
      visible?: boolean;
      title?: string;
      type?: keyof typeof CONFIG;
    } = {},
  ): Promise<string> => {
    const type = fields.type ?? "enter_code";
    // Each new quest comes last in its category: the trail's order is the order they were made in.
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, title_en, points, repeat_cap, visible, type, type_config, position)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, count(*) FROM quest WHERE category_id = $2 RETURNING id`,
      [
        event.id,
        event.category,
        fields.title ?? "A quest",
        fields.points ?? 10,
        fields.cap ?? 1,
        fields.visible ?? true,
        type,
        JSON.stringify(CONFIG[type]),
      ],
    );
    return quest?.id ?? "";
  };

  /** A player with a bearer session, enrolled in the event with a status, or not at all. */
  const newPlayer = async (
    event: string | null,
    status = "active",
  ): Promise<{ id: string; token: string }> => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`home_http_${counter}`],
    );
    const id = player?.id ?? "";
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [id, createHash("sha256").update(token).digest()],
    );
    if (event !== null) {
      await owner(
        "INSERT INTO enrollment (organizer_id, event_id, player_id, status) SELECT organizer_id, id, $2, $3 FROM event WHERE id = $1",
        [event, id, status],
      );
    }
    return { id, token };
  };

  const complete = (player: string, quest: string) =>
    withRequestContext(db.app, { playerId: player }, () =>
      db.app.query("SELECT * FROM complete_quest($1, 'code', NULL, 'SECRET', $2, NULL)", [
        quest,
        randomUUID(),
      ]),
    );

  /** A player's answer to a quest that takes answers; it waits for the event's team. */
  const send = async (player: string, quest: string) => {
    await owner(
      `INSERT INTO player_acceptance (player_id, document, version, method)
       VALUES ($1, 'community_guidelines', '1.0', 'submission') ON CONFLICT DO NOTHING`,
      [player],
    );
    return withRequestContext(db.app, { playerId: player }, () =>
      db.app.query("SELECT * FROM submit_quest($1, 'Hall 3, by the gate', '1.0', $2)", [
        quest,
        randomUUID(),
      ]),
    );
  };

  const asPlayer = (token: string, url: string) =>
    test.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

  const listOf = async (token: string, event: string) =>
    questsNextSchema.parse((await asPlayer(token, `/v1/events/${event}/quests`)).json());

  /** The next quest as Home names it, and as the quest list does. */
  const both = async (token: string, event: string) => {
    const home = (await asPlayer(token, `/v1/events/${event}/home`)).json<{
      upNext: { questId: string } | null;
    }>();
    return [home.upNext?.questId ?? null, (await listOf(token, event)).upNextId];
  };

  const flash = (quest: string, minutes: number) =>
    owner(
      `UPDATE quest SET flash = true, opens_at = now() - interval '1 minute',
                        closes_at = now() + make_interval(mins => $2) WHERE id = $1`,
      [quest, minutes],
    );

  const pin = (event: string, questId: string | null, org = organizer, payload?: object) =>
    test.app.inject({
      method: "PUT",
      url: `/v1/organizers/${org}/events/${event}/focus`,
      headers: withSession(cookie),
      payload: payload ?? { questId },
    });

  describe("GET /v1/events/:eventId/home", () => {
    it("gives an active member the event, their standing and progress, and Up next", async () => {
      const event = await newEvent();
      const small = await newQuest(event, { points: 5 });
      const next = await newQuest(event, { points: 15, title: "Second stop" });
      const twice = await newQuest(event, { points: 20, cap: 2 });
      await newQuest(event, { points: 99, visible: false });
      const player = await newPlayer(event.id);
      await complete(player.id, small);
      await complete(player.id, twice);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.statusCode).toBe(200);
      expect(home.json()).toMatchObject({
        event: {
          id: event.id,
          name: { ar: "مهرجان", en: "Home Fest" },
          venue: { ar: null, en: "Hall 3" },
          timezone: "Asia/Riyadh",
          statusNow: "live",
        },
        // `twice` can be done once more, and its lantern burns already; the hidden quest counts for nothing.
        standing: { status: "active", score: 25, balance: 25, questsDone: 2, questsTotal: 3 },
        upNext: {
          questId: next,
          title: { ar: null, en: "Second stop" },
          points: 15,
          type: "enter_code",
        },
        rankingOn: true,
      });
      expect(home.body).not.toContain("SECRET");
    });

    it("says as many lit lanterns as the list, and the story says the same once the event is over", async () => {
      const event = await newEvent();
      const player = await newPlayer(event.id);
      await complete(player.id, await newQuest(event));
      await complete(player.id, await newQuest(event, { cap: 3 }));
      await newQuest(event);
      const said = async () => {
        const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
        const list = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
        const { categories } = list.json<{ categories: { quests: { done: number }[] }[] }>();
        const quests = categories.flatMap((stage) => stage.quests);
        return {
          home: home.json<{ standing: { questsDone: number } }>().standing.questsDone,
          list: quests.filter((quest) => quest.done > 0).length,
        };
      };
      expect(await said()).toEqual({ home: 2, list: 2 });
      await owner("UPDATE event SET ends_at = now() - interval '1 second' WHERE id = $1", [
        event.id,
      ]);
      expect(await said()).toEqual({ home: 2, list: 2 });
      const story = await asPlayer(player.token, `/v1/events/${event.id}/recap`);
      expect(story.json()).toMatchObject({ questsDone: 2 });
    });

    it("follows the organizer's pin while the quest is open for the player", async () => {
      const event = await newEvent();
      await newQuest(event, { points: 40 });
      const pinned = await newQuest(event, { points: 1 });
      const player = await newPlayer(event.id);
      expect((await pin(event.id, pinned)).statusCode).toBe(200);
      const upNext = async () =>
        (await asPlayer(player.token, `/v1/events/${event.id}/home`)).json<{
          upNext: { questId: string } | null;
        }>().upNext?.questId;
      expect(await upNext()).toBe(pinned);
      await complete(player.id, pinned);
      expect(await upNext()).not.toBe(pinned);
    });

    it("has no Up next before the event starts", async () => {
      const event = await newEvent({ status: "scheduled", startsIn: "1 day", endsIn: "2 days" });
      await newQuest(event);
      const player = await newPlayer(event.id);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.json()).toMatchObject({ event: { statusNow: "scheduled" }, upNext: null });
    });

    it("shows the next reachable reward, then the pinned goal (T-213)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { points: 30 });
      const reward = async (name: string, price: number, stock = 5) =>
        (
          await owner<{ id: string }>(
            `INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', $2, $3, $4)
             RETURNING id`,
            [event.id, name, price, stock],
          )
        )[0]?.id ?? "";
      await reward("Sticker", 10);
      const coffee = await reward("Coffee", 50);
      await reward("Gone", 40, 0);
      const hoodie = await reward("Hoodie", 500);
      const player = await newPlayer(event.id);
      await complete(player.id, quest);
      const goalOf = async () =>
        (await asPlayer(player.token, `/v1/events/${event.id}/home`)).json<{ goal: unknown }>()
          .goal;
      expect(await goalOf()).toEqual({
        rewardId: coffee,
        name: { ar: null, en: "Coffee" },
        price: 50,
        left: 20,
        pinned: false,
        soldOut: false,
        communityLock: null,
        shut: null,
        opensAt: null,
        image: null,
      });
      await withRequestContext(db.app, { playerId: player.id }, () =>
        db.app.query("SELECT set_goal($1, $2)", [event.id, hoodie]),
      );
      expect(await goalOf()).toMatchObject({ rewardId: hoodie, left: 470, pinned: true });
    });

    it("says what keeps the goal from being reserved exactly when the shop would refuse it", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { points: 30 });
      const player = await newPlayer(event.id);
      await complete(player.id, quest);
      const asMe = <T>(work: () => Promise<T>) =>
        withRequestContext(db.app, { playerId: player.id }, work);
      /** A prize the points are enough for, made the goal: what Home says of it, and what the shop answers. */
      const goalAndShop = async (kind: "item" | "digital", opens = "NULL") => {
        const [prize] = await owner<{ id: string; opens: Date | null }>(
          `INSERT INTO reward (event_id, kind, name_en, price, stock_total, opens_at)
           VALUES ($1, $2, 'Prize', 5, 1, ${opens}) RETURNING id, opens_at AS opens`,
          [event.id, kind],
        );
        const id = prize?.id ?? "";
        if (kind === "digital") {
          await owner(
            `INSERT INTO reward_code (organizer_id, event_id, reward_id, code_cipher, code_hash)
             VALUES ($1, $2, $3, $4, $5)`,
            [organizer, event.id, id, randomBytes(40), randomBytes(32)],
          );
        }
        await asMe(() => db.app.query("SELECT set_goal($1, $2)", [event.id, id]));
        const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
        const { goal } = home.json<{ goal: Record<string, unknown> }>();
        expect(goal).toMatchObject({
          rewardId: id,
          left: 0,
          opensAt: prize?.opens?.toISOString() ?? null,
        });
        const shop = await asMe(() =>
          db.app.query("SELECT status FROM reserve_reward($1, $2)", [id, randomUUID()]),
        ).then(
          ({ rows }) => (rows[0] as { status: string }).status,
          (error: { detail?: string }) => error.detail,
        );
        return [goal["shut"], shop];
      };
      const set = (change: string) => owner(`UPDATE event SET ${change} WHERE id = $1`, [event.id]);

      expect(await goalAndShop("item")).toEqual([null, "reserved"]);
      expect(await goalAndShop("item", "now() + interval '1 hour'")).toEqual([
        "not_yet",
        "not_started",
      ]);
      await set("desk_location_en = 'Hall B', reservation_on = false");
      expect(await goalAndShop("item")).toEqual(["at_desk", "reservation_off"]);
      expect(await goalAndShop("digital")).toEqual([null, "delivered"]);
      await set(
        "reservation_on = true, desk_hours = tstzmultirange(tstzrange(now() - interval '2 hours', now() - interval '1 hour'))",
      );
      expect(await goalAndShop("item")).toEqual(["desk_finished", "desk_finished"]);
      await set(
        "status = 'scheduled', starts_at = now() + interval '1 day', ends_at = now() + interval '2 days', desk_hours = NULL",
      );
      expect(await goalAndShop("item")).toEqual(["shop_closed", "not_open"]);
    });

    it("shows no goal when the event's shop is off", async () => {
      const event = await newEvent();
      await owner(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Hoodie', 500, 5)`,
        [event.id],
      );
      await owner(`UPDATE event SET config = '{"features": {"shop": false}}' WHERE id = $1`, [
        event.id,
      ]);
      const player = await newPlayer(event.id);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.json<{ goal: unknown; shopWindow: unknown }>()).toMatchObject({
        goal: null,
        shopWindow: null,
      });
    });

    it("sends the shop's window with the desk's end, and no goal once it has closed (T-410)", async () => {
      const event = await newEvent({ startsIn: "-3 days", endsIn: "-1 day" });
      await owner(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'item', 'Hoodie', 500, 5)`,
        [event.id],
      );
      const [{ desk } = { desk: new Date() }] = await owner<{ desk: Date }>(
        `UPDATE event SET desk_location_en = 'Hall B',
                          desk_hours = tstzmultirange(tstzrange(now() - interval '1 hour', now() + interval '1 hour'))
         WHERE id = $1 RETURNING upper(desk_hours) AS desk`,
        [event.id],
      );
      const player = await newPlayer(event.id);
      const read = async () =>
        (await asPlayer(player.token, `/v1/events/${event.id}/home`)).json<{
          shopWindow: unknown;
          goal: unknown;
          standing: unknown;
        }>();
      const closes = async () =>
        (
          await owner<{ at: Date }>(
            "SELECT ends_at + make_interval(days => shop_days_after) AS at FROM event WHERE id = $1",
            [event.id],
          )
        )[0]?.at.toISOString();
      const open = await read();
      expect(open.shopWindow).toEqual({
        state: "open",
        closesAt: await closes(),
        deskEndsAt: desk.toISOString(),
      });
      expect(open.goal).toMatchObject({ price: 500 });
      await owner(
        `UPDATE event SET starts_at = now() - interval '10 days',
                          ends_at = now() - interval '1 minute' - make_interval(days => shop_days_after)
         WHERE id = $1`,
        [event.id],
      );
      const closed = await read();
      expect(closed.shopWindow).toMatchObject({ state: "closed", closesAt: await closes() });
      expect(closed.goal).toBeNull();
      expect(closed.standing).toMatchObject({ status: "active", balance: 0 });
    });

    it("says of each shop in the list of a player's events what the event's own Home says", async () => {
      const player = await newPlayer(null);
      const joined = async (spec: EventSpec, status = "active", via = "code") => {
        const event = await newEvent(spec);
        await owner(
          `INSERT INTO enrollment (organizer_id, event_id, player_id, status, joined_via)
           VALUES ($1, $2, $3, $4, $5)`,
          [organizer, event.id, player.id, status, via],
        );
        return event.id;
      };
      const off = await joined({});
      await owner(`UPDATE event SET config = '{"features": {"shop": false}}' WHERE id = $1`, [off]);
      const expected = new Map([
        [await joined({}), true],
        [await joined({ status: "scheduled", startsIn: "1 day", endsIn: "2 days" }), true],
        [await joined({ startsIn: "-3 days", endsIn: "-1 day" }), true],
        [await joined({ status: "draft" }, "active", "rehearsal"), true],
        [await joined({ startsIn: "-90 days", endsIn: "-80 days" }), false],
        [await joined({ status: "archived", startsIn: "-3 days", endsIn: "-1 day" }), false],
        [await joined({}, "pending"), false],
        [await joined({}, "declined"), false],
        [off, false],
      ]);
      const listed = async () => {
        const answer = await asPlayer(player.token, "/v1/me/events");
        const { events } = answer.json<{ events: { id: string; shopOpen: boolean }[] }>();
        return new Map(events.map(({ id, shopOpen }) => [id, shopOpen]));
      };
      const seen = await listed();
      expect(seen).toEqual(expected);
      for (const [event, open] of seen) {
        const home = (await asPlayer(player.token, `/v1/events/${event}/home`)).json<{
          shopWindow: { state: string } | null;
        }>();
        const { shopWindow } = home;
        expect(shopWindow !== null && shopWindow.state !== "closed", event).toBe(open);
      }
      // A suspended event answers no Home, and nothing can be spent there now.
      const [first = ""] = expected.keys();
      await owner(
        "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
        [first],
      );
      expect((await listed()).get(first)).toBe(false);
    });

    it("names the shops of the asking player alone, and none while a switch above the event is off", async () => {
      const event = await newEvent();
      const player = await newPlayer(event.id);
      const stranger = await newPlayer(null);
      expect(await shopsOf({ playerId: player.id })).toEqual([event.id]);
      expect(await shopsOf({ playerId: stranger.id })).toEqual([]);
      expect(await shopsOf({ organizerId: organizer })).toEqual([]);
      expect(await shopsOf({})).toEqual([]);
      await owner(
        "INSERT INTO organizer_feature_override (organizer_id, feature, enabled) VALUES ($1, 'shop', false)",
        [organizer],
      );
      try {
        expect(await shopsOf({ playerId: player.id })).toEqual([]);
      } finally {
        await owner("DELETE FROM organizer_feature_override WHERE organizer_id = $1", [organizer]);
      }
      expect(await shopsOf({ playerId: player.id })).toEqual([event.id]);
      await owner(
        `UPDATE platform_setting SET value = value || '{"shop": {"enabled": false}}' WHERE key = 'features'`,
      );
      try {
        expect(await shopsOf({ playerId: player.id })).toEqual([]);
      } finally {
        await owner("UPDATE platform_setting SET value = value - 'shop' WHERE key = 'features'");
      }
      expect(await shopsOf({ playerId: player.id })).toEqual([event.id]);
    });

    it("says when the ranking is off", async () => {
      const event = await newEvent();
      await owner(`UPDATE event SET config = '{"features": {"ranking": false}}' WHERE id = $1`, [
        event.id,
      ]);
      const player = await newPlayer(event.id);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.json()).toMatchObject({ rankingOn: false });
    });

    it("asks for the location prompt only for an in-person event with a venue pin, never sending the pin (T-303b)", async () => {
      const event = await newEvent();
      const player = await newPlayer(event.id);
      const read = async () =>
        (await asPlayer(player.token, `/v1/events/${event.id}/home`)).json<{
          event: { locationPrompt: boolean };
        }>().event;
      expect((await read()).locationPrompt).toBe(false);
      await owner("UPDATE event SET venue_lat = 24.7136, venue_lng = 46.6753 WHERE id = $1", [
        event.id,
      ]);
      expect((await read()).locationPrompt).toBe(true);
      expect(JSON.stringify(await read())).not.toMatch(/24\.71|46\.67/);
      await owner("UPDATE event SET kind = 'virtual' WHERE id = $1", [event.id]);
      expect((await read()).locationPrompt).toBe(false);
    });

    it("reads the ranking switch of an unlisted or private event the player joined", async () => {
      for (const access of ["unlisted", "private"]) {
        const event = await newEvent();
        await owner("UPDATE event SET access = $2 WHERE id = $1", [event.id, access]);
        const player = await newPlayer(event.id);
        const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
        expect(home.json(), access).toMatchObject({ rankingOn: true });
      }
    });

    it("gives a pending member the event and 'pending' only", async () => {
      const event = await newEvent();
      await newQuest(event);
      const player = await newPlayer(event.id, "pending");
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.statusCode).toBe(200);
      const body = home.json<Row>();
      expect(body["standing"]).toEqual({ status: "pending", waitlisted: false });
      expect(body["upNext"]).toBeNull();
      expect(body["goal"]).toBeNull();
    });

    it("tells a declined player so on Home, and nothing else; the quests refuse them (ADR-167)", async () => {
      const event = await newEvent();
      await newQuest(event);
      const player = await newPlayer(event.id, "declined");
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.statusCode).toBe(200);
      expect(home.json<Row>()["standing"]).toEqual({ status: "declined" });
      expect(home.json<Row>()["upNext"]).toBeNull();
      const quests = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
      expect([quests.statusCode, quests.json().code]).toEqual([403, "not_enrolled"]);
    });

    it.each(["left", "removed", "banned"])("refuses a %s member", async (status) => {
      const event = await newEvent();
      const player = await newPlayer(event.id, status);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.statusCode).toBe(403);
      expect(home.json()).toMatchObject({ code: "not_enrolled" });
    });

    it("answers a stranger the same for an event that exists and one that does not", async () => {
      const event = await newEvent();
      const stranger = await newPlayer(null);
      const real = await asPlayer(stranger.token, `/v1/events/${event.id}/home`);
      const missing = await asPlayer(stranger.token, `/v1/events/${randomUUID()}/home`);
      expect(real.statusCode).toBe(403);
      expect(missing.statusCode).toBe(403);
      expect(real.json()).toEqual(missing.json());
    });

    it("needs a signed-in player and an event id", async () => {
      const event = await newEvent();
      expect(
        (await test.app.inject({ method: "GET", url: `/v1/events/${event.id}/home` })).statusCode,
      ).toBe(401);
      const player = await newPlayer(event.id);
      expect((await asPlayer(player.token, "/v1/events/not-a-uuid/home")).statusCode).toBe(400);
    });
  });

  describe("GET /v1/events/:eventId/quests", () => {
    it("gives an active member the categories and visible quests with their own progress", async () => {
      const event = await newEvent();
      const shown = await newQuest(event, { cap: 2 });
      await newQuest(event, { visible: false });
      const player = await newPlayer(event.id);
      await complete(player.id, shown);
      const answer = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
      expect(answer.statusCode).toBe(200);
      const { event: about, categories } = answer.json<{
        event: Row;
        categories: { id: string; quests: Row[] }[];
      }>();
      const [times] = await owner<{ starts_at: Date; ends_at: Date }>(
        "SELECT starts_at, ends_at FROM event WHERE id = $1",
        [event.id],
      );
      expect(about).toEqual({
        statusNow: "live",
        timezone: "Asia/Riyadh",
        rehearsal: false,
        startsAt: times?.starts_at.toISOString(),
        endsAt: times?.ends_at.toISOString(),
      });
      expect(categories.map((category) => category.id)).toEqual([event.category]);
      expect(categories[0]).toMatchObject({ name: { ar: "عام", en: "General" } });
      expect(categories[0]?.quests).toEqual([
        {
          id: shown,
          title: { ar: null, en: "A quest" },
          description: { ar: null, en: null },
          type: "enter_code",
          points: 10,
          repeatCap: 2,
          opensAt: null,
          closesAt: null,
          done: 1,
          waiting: 0,
          waitingPoints: null,
          livePoll: false,
          skipped: false,
          earned: 10,
          verification: [],
          state: "open",
          lock: null,
          steps: null,
          item: null,
          place: null,
          placeName: null,
          minutes: null,
          difficulty: null,
          tip: null,
          communityLock: null,
          meet: null,
          game: null,
          submission: null,
          flash: null,
          boost: null,
          firstBonus: null,
        },
      ]);
      expect(answer.body).not.toContain("SECRET");
    });

    it("marks a vote its organizer opens live, whoever reads the list, and no plain vote", async () => {
      const event = await newEvent();
      const options = ["a", "b"].map((id) => ({ id, text: { en: id } }));
      const live = { choices: "one", results: "after_vote", minutes: 5 };
      const [plain, opened] = await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, title_en, points, type, type_config, position)
         SELECT $1, $2, 'Vote', 5, 'vote', config, at
         FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY v(config, at) RETURNING id`,
        [event.id, event.category, JSON.stringify([{ options }, { options, live }])],
      );
      for (const player of [await newPlayer(event.id), await newPlayer(event.id)]) {
        const { categories } = await listOf(player.token, event.id);
        expect(
          categories.flatMap(({ quests }) => quests.map(({ id, livePoll }) => [id, livePoll])),
        ).toEqual([
          [plain?.id, false],
          [opened?.id, true],
        ]);
      }
    });

    it("refuses a stranger", async () => {
      const event = await newEvent();
      const stranger = await newPlayer(null);
      const answer = await asPlayer(stranger.token, `/v1/events/${event.id}/quests`);
      expect(answer.statusCode).toBe(403);
      expect(answer.json()).toMatchObject({ code: "not_enrolled" });
    });

    it("tells a pending member they wait for approval, and nothing else", async () => {
      const event = await newEvent();
      await newQuest(event);
      const player = await newPlayer(event.id, "pending");
      const answer = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
      expect(answer.statusCode).toBe(403);
      expect(answer.json()).toMatchObject({ code: "membership_pending" });
      expect(answer.body).not.toContain("A quest");
    });

    it.each(["left", "removed", "banned"])("refuses a %s member", async (status) => {
      const event = await newEvent();
      const player = await newPlayer(event.id, status);
      const answer = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
      expect(answer.statusCode).toBe(403);
      expect(answer.json()).toMatchObject({ code: "not_enrolled" });
    });

    it("gives each quest its state on the server's clock, and the event's status and zone", async () => {
      const event = await newEvent();
      const open = await newQuest(event);
      const finishedQuest = await newQuest(event);
      const later = await newQuest(event);
      const over = await newQuest(event);
      await owner("UPDATE quest SET opens_at = now() + interval '1 hour' WHERE id = $1", [later]);
      await owner("UPDATE quest SET closes_at = now() - interval '1 minute' WHERE id = $1", [over]);
      const player = await newPlayer(event.id);
      await complete(player.id, finishedQuest);
      const answer = await asPlayer(player.token, `/v1/events/${event.id}/quests`);
      const body = answer.json<{ event: Row; categories: { quests: Row[] }[] }>();
      expect(body.event).toMatchObject({
        statusNow: "live",
        timezone: "Asia/Riyadh",
        rehearsal: false,
      });
      const stateOf = (id: string) =>
        body.categories[0]?.quests.find((q) => q["id"] === id)?.["state"];
      expect([open, finishedQuest, later, over].map(stateOf)).toEqual([
        "open",
        "done",
        "not_yet",
        "closed",
      ]);
    });

    it("says not live for every unfinished quest before the event starts", async () => {
      const event = await newEvent({ status: "scheduled", startsIn: "1 day", endsIn: "2 days" });
      await newQuest(event);
      const player = await newPlayer(event.id);
      const body = (await asPlayer(player.token, `/v1/events/${event.id}/quests`)).json<{
        event: Row;
        categories: { quests: Row[] }[];
      }>();
      expect(body.event["statusNow"]).toBe("scheduled");
      expect(body.categories[0]?.quests[0]?.["state"]).toBe("not_live");
    });
  });

  describe("the next quest and the answers in review (ADR-845)", () => {
    it("names one quest on Home and in the list: the pinned, the flash that ends first, the first in order", async () => {
      const event = await newEvent();
      const word = await newQuest(event, { points: 5 });
      const big = await newQuest(event, { points: 90 });
      const later = await newQuest(event);
      const sooner = await newQuest(event);
      const player = await newPlayer(event.id);
      const next = () => both(player.token, event.id);
      expect(await next()).toEqual([word, word]);
      await flash(later, 40);
      await flash(sooner, 10);
      expect(await next()).toEqual([sooner, sooner]);
      expect((await pin(event.id, big)).statusCode).toBe(200);
      expect(await next()).toEqual([big, big]);
      const done = [
        [big, sooner],
        [sooner, later],
        [later, word],
        [word, null],
      ] as const;
      for (const [quest, after] of done) {
        await complete(player.id, quest);
        expect(await next()).toEqual([after, after]);
      }
    });

    it("never names a quest whose answer waits for review or was refused for good", async () => {
      const event = await newEvent();
      const stand = await newQuest(event, { type: "submission", points: 30 });
      const word = await newQuest(event);
      const player = await newPlayer(event.id);
      const other = await newPlayer(event.id);
      const waiting = async (token: string) =>
        (await listOf(token, event.id)).categories.flatMap((category) =>
          category.quests.map((quest) => [quest.id, quest.waiting]),
        );
      expect((await pin(event.id, stand)).statusCode).toBe(200);
      expect(await both(player.token, event.id)).toEqual([stand, stand]);
      await send(player.id, stand);
      expect(await both(player.token, event.id)).toEqual([word, word]);
      expect(await waiting(player.token)).toEqual([
        [stand, 1],
        [word, 0],
      ]);
      expect(await both(other.token, event.id)).toEqual([stand, stand]);
      expect(await waiting(other.token)).toEqual([
        [stand, 0],
        [word, 0],
      ]);
      await owner(
        "UPDATE submission SET status = 'rejected', reason = 'Off topic', reviewed_at = now() WHERE quest_id = $1",
        [stand],
      );
      expect(await both(player.token, event.id)).toEqual([word, word]);
      expect(await waiting(player.token)).toEqual([
        [stand, 0],
        [word, 0],
      ]);
      await owner(
        `UPDATE quest SET type_config = type_config || '{"resubmit": true}' WHERE id = $1`,
        [stand],
      );
      expect(await both(player.token, event.id)).toEqual([stand, stand]);
    });

    it("says what an answer in review will pay: the points when it was sent, doubled where a boost ran then", async () => {
      const event = await newEvent();
      const player = await newPlayer(event.id);
      const other = await newPlayer(event.id);
      const before = await newQuest(event, { type: "submission", points: 30 });
      const boosted = await newQuest(event, { type: "submission", points: 45 });
      const pays = async (token: string) =>
        (await listOf(token, event.id)).categories.flatMap((category) =>
          category.quests.map((quest) => [quest.id, quest.waitingPoints]),
        );
      await send(player.id, before);
      await owner(
        `INSERT INTO boost (organizer_id, event_id, category_id, starts_at, ends_at)
         VALUES ($1, $2, $3, now(), now() + interval '1 hour')`,
        [organizer, event.id, event.category],
      );
      await send(player.id, boosted);
      await owner("UPDATE boost SET ends_at = now() WHERE event_id = $1", [event.id]);
      expect(await pays(player.token)).toEqual([
        [before, 30],
        [boosted, 90],
      ]);
      expect(await pays(other.token)).toEqual([
        [before, null],
        [boosted, null],
      ]);
    });
  });

  describe("GET /v1/events/:eventId/activity", () => {
    it("begins with the answers in review, and pages past them with no gap and no repeat (FR-410)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { cap: 5, title: "Find the word" });
      const stand = await newQuest(event, {
        type: "submission",
        points: 30,
        title: "Show your stand",
      });
      const player = await newPlayer(event.id);
      for (let n = 0; n < 3; n += 1) {
        await complete(player.id, quest);
      }
      await send(player.id, stand);
      const read = (query: string) =>
        asPlayer(player.token, `/v1/events/${event.id}/activity?${query}`);
      const first = activityPageSchema.parse((await read("limit=2")).json());
      const word = { ar: "Find the word", en: "Find the word" };
      expect(
        first.entries.map((line) => [line.kind, line.scoreDelta, line.points, line.title]),
      ).toEqual([
        ["pending", 0, 30, { ar: "Show your stand", en: "Show your stand" }],
        ["quest", 10, undefined, word],
        ["quest", 10, undefined, word],
      ]);
      expect(first.nextCursor).toBe(first.entries[2]?.id);
      const second = activityPageSchema.parse(
        (await read(`limit=2&cursor=${first.nextCursor}`)).json(),
      );
      expect(second.entries.map((line) => line.kind)).toEqual(["quest"]);
      expect(second.nextCursor).toBeNull();
      expect(new Set([...first.entries, ...second.entries].map((line) => line.id)).size).toBe(4);
      expect((await read(`cursor=${first.entries[0]?.id}`)).statusCode).toBe(400);
      const home = await asPlayer(player.token, `/v1/events/${event.id}/home`);
      expect(home.json()).toMatchObject({ standing: { pendingPoints: 30, score: 30 } });
    });

    it("lists the player's own points record, newest first, page by page", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { cap: 5, title: "Find the word" });
      const player = await newPlayer(event.id);
      for (let n = 0; n < 4; n += 1) {
        await complete(player.id, quest);
      }
      const first = await asPlayer(player.token, `/v1/events/${event.id}/activity?limit=3`);
      expect(first.statusCode).toBe(200);
      const page = first.json<{ entries: Row[]; nextCursor: string | null }>();
      expect(page.entries).toHaveLength(3);
      expect(page.entries[0]).toMatchObject({
        kind: "quest",
        scoreDelta: 10,
        balanceDelta: 10,
        reason: { type: "quest", questId: quest, title: { ar: null, en: "Find the word" } },
      });
      expect(page.nextCursor).toBe(page.entries[2]?.["id"]);
      const rest = (
        await asPlayer(
          player.token,
          `/v1/events/${event.id}/activity?limit=3&cursor=${page.nextCursor}`,
        )
      ).json<{ entries: Row[]; nextCursor: string | null }>();
      expect(rest.entries).toHaveLength(1);
      expect(rest.nextCursor).toBeNull();
    });

    it("refuses a malformed cursor or limit", async () => {
      const event = await newEvent();
      const player = await newPlayer(event.id);
      for (const query of [
        "cursor=abc",
        "cursor=0",
        "cursor=-1",
        "cursor=9999999999999999999",
        "limit=0",
        "limit=101",
        "extra=1",
      ]) {
        expect(
          (await asPlayer(player.token, `/v1/events/${event.id}/activity?${query}`)).statusCode,
        ).toBe(400);
      }
    });

    it("tells a pending member to wait and refuses everyone else", async () => {
      const event = await newEvent();
      const pending = await newPlayer(event.id, "pending");
      expect(
        (await asPlayer(pending.token, `/v1/events/${event.id}/activity`)).json(),
      ).toMatchObject({
        code: "membership_pending",
      });
      for (const status of ["left", "removed", "banned"]) {
        const player = await newPlayer(event.id, status);
        const answer = await asPlayer(player.token, `/v1/events/${event.id}/activity`);
        expect(answer.statusCode).toBe(403);
        expect(answer.json()).toMatchObject({ code: "not_enrolled" });
      }
      const stranger = await newPlayer(null);
      expect((await asPlayer(stranger.token, `/v1/events/${event.id}/activity`)).statusCode).toBe(
        403,
      );
      expect(
        (await asPlayer(stranger.token, `/v1/events/${randomUUID()}/activity`)).statusCode,
      ).toBe(403);
    });
  });

  describe("PUT /v1/organizers/:organizerId/events/:eventId/focus", () => {
    it("pins and clears, shows the pin in the builder, and audits each change once", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const set = await pin(event.id, quest);
      expect(set.statusCode).toBe(200);
      expect(set.json()).toEqual({ focusQuestId: quest });
      expect(await focusOf(event.id)).toBe(quest);
      const builder = await test.app.inject({
        method: "GET",
        url: `/v1/organizers/${organizer}/events/${event.id}/quests`,
        headers: withSession(cookie),
      });
      expect(builder.json()).toMatchObject({ focusQuestId: quest });
      expect((await pin(event.id, quest)).statusCode).toBe(200);
      expect((await pin(event.id, null)).json()).toEqual({ focusQuestId: null });
      expect(await focusOf(event.id)).toBeNull();
      const audit = await owner<{ before: Row; after: Row }>(
        "SELECT before, after FROM audit_log WHERE event_id = $1 AND action = 'event.focus_set' ORDER BY id",
        [event.id],
      );
      expect(audit).toEqual([
        { before: { focusQuestId: null }, after: { focusQuestId: quest } },
        { before: { focusQuestId: quest }, after: { focusQuestId: null } },
      ]);
    });

    it("lets a hidden quest be pinned", async () => {
      const event = await newEvent();
      const hidden = await newQuest(event, { visible: false });
      expect((await pin(event.id, hidden)).statusCode).toBe(200);
    });

    it("answers not found for another event's quest, an unknown quest, or another organizer's event", async () => {
      const event = await newEvent();
      const other = await newEvent();
      const theirs = await newQuest(other);
      expect((await pin(event.id, theirs)).statusCode).toBe(404);
      expect((await pin(event.id, randomUUID())).statusCode).toBe(404);
      const foreign = await newEvent({ org: otherOrganizer });
      const foreignQuest = await newQuest(foreign);
      expect((await pin(foreign.id, foreignQuest)).statusCode).toBe(404);
      expect((await pin(foreign.id, foreignQuest, otherOrganizer)).statusCode).toBe(404);
      expect(await focusOf(foreign.id)).toBeNull();
    });

    it("refuses an event that has ended", async () => {
      const event = await newEvent({ status: "live", startsIn: "-2 days", endsIn: "-1 day" });
      const quest = await newQuest(event);
      const answer = await pin(event.id, quest);
      expect(answer.statusCode).toBe(409);
      expect(answer.json()).toMatchObject({ code: "event_closed" });
    });

    it("takes exactly a quest id or null", async () => {
      const event = await newEvent();
      for (const payload of [{}, { questId: "nope" }, { questId: null, extra: 1 }]) {
        expect((await pin(event.id, null, organizer, payload)).statusCode).toBe(400);
      }
    });
  });

  describe("the event's configuration for a player (T-117)", () => {
    const TERMS = {
      currency: {
        icon: "gem",
        ar: { one: "جوهرة", many: "جواهر" },
        en: { one: "gem", many: "gems" },
      },
    };

    it("gives a member the event's words even when the event is unlisted, and an ETag", async () => {
      const event = await newEvent();
      await owner("UPDATE event SET access = 'unlisted', config = $2 WHERE id = $1", [
        event.id,
        JSON.stringify({ terms: TERMS }),
      ]);
      const player = await newPlayer(event.id);
      const config = await asPlayer(player.token, `/v1/events/${event.id}/config`);
      expect(config.statusCode).toBe(200);
      expect(config.json<{ terms: { currency: unknown } }>().terms.currency).toStrictEqual(
        TERMS.currency,
      );
      const again = await test.app.inject({
        method: "GET",
        url: `/v1/events/${event.id}/config`,
        headers: {
          authorization: `Bearer ${player.token}`,
          "if-none-match": String(config.headers["etag"]),
        },
      });
      expect(again.statusCode).toBe(304);
      const anyone = await test.app.inject({ method: "GET", url: `/v1/config?event=${event.id}` });
      expect(anyone.statusCode).toBe(404);
    });

    it("answers 404 to a player outside the event, and 401 without a session", async () => {
      const event = await newEvent();
      await owner("UPDATE event SET access = 'private' WHERE id = $1", [event.id]);
      const stranger = await newPlayer(null);
      expect((await asPlayer(stranger.token, `/v1/events/${event.id}/config`)).statusCode).toBe(
        404,
      );
      const member = await newPlayer(event.id);
      expect((await asPlayer(member.token, `/v1/events/${event.id}/config`)).statusCode).toBe(200);
      // The member's reading is cached for them alone: the stranger still gets 404.
      expect((await asPlayer(stranger.token, `/v1/events/${event.id}/config`)).statusCode).toBe(
        404,
      );
      const none = await test.app.inject({ method: "GET", url: `/v1/events/${event.id}/config` });
      expect(none.statusCode).toBe(401);
    });
  });
});
