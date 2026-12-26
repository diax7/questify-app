import { createHash, randomBytes, randomUUID } from "node:crypto";
import { QUEST_TYPE_SWITCHES, eventInvitationSchema } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import { freshIp, startApp, type TestApp } from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Named = { ar: string; en: string };
type Card = {
  organizer: { name: string };
  prizes: { rankFrom: number; rankTo: number; kind: string; name: Named }[];
  rewards: { id: string; name: Named; price: number; section: string | null; image: boolean }[];
  hasRules: boolean;
  quests: { count: number; points: number; kinds: string[] } | null;
  sponsors: { id: string; name: Named; tier: string; logo: boolean }[];
  branding: { accent: string | null; banner: string | null; logo: boolean };
  currency: { icon: string };
};
type Spec = {
  organizer?: string;
  access?: "public" | "unlisted" | "private";
  status?: string;
  methods?: string[];
  config?: object;
  starts?: string;
  ends?: string;
};

/**
 * The public card and the public picture door (migrations 0211 and 0245; ADR-854 points 5 and 6): what anyone with an event's code
 * reads in one lookup, what a private event keeps to itself, which rewards and pictures are shown, and the one 404.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the public card and its pictures (0211)", () => {
  let db: TestDatabase;
  let media: MediaFixture;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let staff = "";
  let counter = 0;

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const one = async (sql: string, values: unknown[] = []) =>
    (await owner<{ id: string }>(sql, values))[0]?.id ?? "";

  beforeAll(async () => {
    [db, media] = await Promise.all([createTestDatabase(), startMediaFixture()]);
    test = await startApp(db, false, {}, { storage: media.store });
    ids = await seedTwoTenants(db.owner);
    staff = await one(
      "INSERT INTO staff_user (email, password_hash) VALUES ('card@team.test', 'unused') RETURNING id",
    );
  });
  afterAll(async () => {
    await test.close();
    await media.close();
    await db.close();
  });

  const newEvent = async (spec: Spec = {}) => {
    counter += 1;
    const code = `PC${String(counter).padStart(4, "0")}`;
    const id = await one(
      `INSERT INTO event (organizer_id, join_code, name_en, status, access, join_methods, config, desk_location_en,
                          starts_at, ends_at)
       VALUES ($1, $2, 'Card Fest', $3, $4, $5, $6, 'Hall B', now() + $7::interval, now() + $8::interval) RETURNING id`,
      [
        spec.organizer ?? ids.orgA,
        code,
        spec.status ?? "live",
        spec.access ?? "public",
        spec.methods ?? ["code", "qr", "link"],
        JSON.stringify(spec.config ?? {}),
        spec.starts ?? "-1 hour",
        spec.ends ?? "1 day",
      ],
    );
    return { id, code };
  };
  /** An image row of an event; the bytes of a stored one are its key, so a test sees which picture came back. */
  const newImage = async (event: string, purpose: string, state = "stored") => {
    const id = randomUUID();
    const [row] = await owner<{ org: string }>(
      "SELECT organizer_id AS org FROM event WHERE id = $1",
      [event],
    );
    const png = purpose === "logo";
    const key = `o/${row?.org}/e/${event}/${purpose}/${id}.${png ? "png" : "jpg"}`;
    const photo = purpose === "submission";
    await owner(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, state, bytes, width, height, stored_at,
                                 uploaded_by_staff, uploaded_by_player, request_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $8, CASE WHEN $7 = 'stored' THEN now() END, $9, $10, $11)`,
      [
        id,
        row?.org,
        event,
        purpose,
        png ? "png" : "jpeg",
        key,
        state,
        state === "stored" ? 100 : null,
        photo ? null : staff,
        photo ? ids.playerA : null,
        id,
      ],
    );
    if (state === "stored") {
      await media.store.put(key, Buffer.from(key));
    }
    return { id, key };
  };
  const brand = (event: string, branding: unknown) =>
    owner("UPDATE event SET config = jsonb_set(config, '{branding}', $2::jsonb) WHERE id = $1", [
      event,
      JSON.stringify(branding),
    ]);
  const newReward = (event: string, name: string, fields: Row = {}) => {
    const values = {
      event_id: event,
      kind: "item",
      name_en: name,
      price: 10,
      stock_total: 5,
      ...fields,
    };
    const columns = Object.keys(values);
    return one(
      `INSERT INTO reward (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})
       RETURNING id`,
      Object.values(values),
    );
  };
  const newCategory = (event: string, fields: Row = {}) => {
    const values = { event_id: event, name_en: "Quests", ...fields };
    const columns = Object.keys(values);
    return one(
      `INSERT INTO category (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})
       RETURNING id`,
      Object.values(values),
    );
  };
  const newQuest = (event: string, category: string, fields: Row = {}) => {
    const values = {
      event_id: event,
      category_id: category,
      type: "scan_qr",
      title_en: "Q",
      points: 10,
      ...fields,
    };
    const columns = Object.keys(values);
    return one(
      `INSERT INTO quest (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})
       RETURNING id`,
      Object.values(values),
    );
  };
  const newSponsor = (event: string, name: string, tier: string, logo: string | null = null) =>
    one(
      `INSERT INTO sponsor (organizer_id, event_id, name_en, tier, created_by, logo)
       SELECT e.organizer_id, e.id, $2, $3, $4, $5 FROM event e WHERE e.id = $1 RETURNING id`,
      [event, name, tier, staff, logo],
    );
  /** A community goal whose one step opens `target`; `reach` opens it. */
  const lock = async (
    event: string,
    target: { quest?: string; category?: string; reward?: string },
  ) => {
    const goal = await one(
      `INSERT INTO community_goal (organizer_id, event_id, title_en, measure, target, starts_at, ends_at)
       SELECT e.organizer_id, e.id, 'Together', 'points', 100, now(), now() + interval '1 hour' FROM event e
       WHERE e.id = $1 RETURNING id`,
      [event],
    );
    return one(
      `INSERT INTO community_step (event_id, goal_id, threshold, reward, unlock_quest_id, unlock_category_id, unlock_reward_id)
       VALUES ($1, $2, 100, 'unlock', $3, $4, $5) RETURNING id`,
      [event, goal, target.quest ?? null, target.category ?? null, target.reward ?? null],
    );
  };
  const reach = (event: string, step: string) =>
    owner(
      "INSERT INTO community_reach (step_id, event_id, reached_at, progress) VALUES ($1, $2, now(), 100)",
      [step, event],
    );

  const get = (path: string, ip = freshIp()) =>
    test.app.inject({
      method: "GET",
      url: `/v1/public/events/${path}`,
      headers: { "x-forwarded-for": ip },
    });
  const cardOf = async (code: string): Promise<Card> => {
    const reply = await get(code);
    expect(reply.statusCode, reply.body).toBe(200);
    const { event } = reply.json<{ event: Card }>();
    // the shape the event page and the join screen read
    expect(eventInvitationSchema.safeParse(event).success).toBe(true);
    return event;
  };
  const publicQuests = async (code: string) => {
    const { categories } = (await get(`${code}/quests`)).json<{
      categories: { quests: { id: string; type: string }[] }[];
    }>();
    return categories.flatMap((category) => category.quests);
  };
  const listedQuests = async (code: string) => (await publicQuests(code)).map(({ id }) => id);
  const pictureOf = async (code: string, kind: string) => {
    const reply = await get(`${code}/images/${kind}`);
    return reply.statusCode === 200 ? reply.body : reply.statusCode;
  };

  describe("the card", () => {
    it("says in one lookup who runs the event, what there is to win and play, its sponsors and its look", async () => {
      const event = await newEvent({ config: { features: { ranking: true } } });
      const logo = await newImage(event.id, "logo");
      const banner = await newImage(event.id, "banner");
      const picture = await newImage(event.id, "picture");
      const sponsorLogo = await newImage(event.id, "logo");
      await brand(event.id, { accent: "lagoon", logo: logo.id, banner: banner.id });
      await owner(
        `INSERT INTO rank_prize (event_id, rank_from, rank_to, kind, name_ar, name_en)
         VALUES ($1, 2, 3, 'experience', NULL, 'Tour'), ($1, 1, 1, 'item', 'سماعات', 'Headphones')`,
        [event.id],
      );
      const mug = await newReward(event.id, "Mug", {
        name_ar: "كوب",
        section: "merch",
        image: picture.id,
      });
      const pin = await newReward(event.id, "Pin", { position: 1, price: 25 });
      const quests = await newCategory(event.id);
      await newQuest(event.id, quests, { points: 30, position: 0 });
      await newQuest(event.id, quests, {
        type: "quiz",
        position: 1,
        points: 5,
        type_config: JSON.stringify({
          questions: [1, 2, 3].map((n) => ({
            id: `q${n}`,
            text: { en: "?" },
            answers: [
              { id: "a", text: { en: "A" } },
              { id: "b", text: { en: "B" } },
            ],
            correct: "a",
          })),
          timerSeconds: 20,
        }),
      });
      const bronze = await newSponsor(event.id, "Bronze Co", "bronze");
      const gold = await newSponsor(event.id, "Gold Co", "gold", sponsorLogo.id);
      const card = await cardOf(event.code);
      expect(card).toMatchObject({
        joinCode: event.code,
        organizer: { name: "Najd Events" },
        prizes: [
          { rankFrom: 1, rankTo: 1, kind: "item", name: { ar: "سماعات", en: "Headphones" } },
          { rankFrom: 2, rankTo: 3, kind: "experience", name: { ar: "Tour", en: "Tour" } },
        ],
        rewards: [
          { id: mug, name: { ar: "كوب", en: "Mug" }, price: 10, section: "merch", image: true },
          { id: pin, name: { ar: "Pin", en: "Pin" }, price: 25, section: null, image: false },
        ],
        hasRules: true,
        quests: { count: 2, points: 45, kinds: ["scan_qr", "quiz"] },
        sponsors: [
          { id: gold, name: { ar: "Gold Co", en: "Gold Co" }, tier: "gold", logo: true },
          { id: bronze, name: { ar: "Bronze Co", en: "Bronze Co" }, tier: "bronze", logo: false },
        ],
        branding: { accent: "lagoon", logo: true },
        currency: { icon: "coin" },
      });
      // a mark that is not the banner's id, and no image id anywhere on the card
      expect(card.branding.banner).toMatch(/^[0-9a-f]{12}$/);
      const text = JSON.stringify(card);
      for (const { id } of [logo, banner, picture, sponsorLogo]) {
        expect(text).not.toContain(id);
        expect(text).not.toContain(id.replaceAll("-", "").slice(0, 12));
      }
      const next = await newImage(event.id, "banner");
      await brand(event.id, { banner: next.id });
      const later = await cardOf(event.code);
      expect(later.branding).toMatchObject({ accent: null, logo: false });
      expect(later.branding.banner).toMatch(/^[0-9a-f]{12}$/);
      expect(later.branding.banner).not.toBe(card.branding.banner);
    });

    it("is empty, not missing, for an event with nothing in it yet", async () => {
      const { code } = await newEvent({ status: "scheduled", starts: "1 day", ends: "2 days" });
      expect(await cardOf(code)).toMatchObject({
        organizer: { name: "Najd Events" },
        prizes: [],
        rewards: [],
        hasRules: false,
        quests: { count: 0, points: 0, kinds: [] },
        sponsors: [],
        branding: { accent: null, banner: null, logo: false },
        currency: { icon: "coin" },
      });
    });

    it("names the event's coin, and the usual one for a coin that is not on the list", async () => {
      for (const [saved, icon] of [
        [{ icon: "crownCoin" }, "crownCoin"],
        [{ icon: "ruby" }, "coin"],
        [7, "coin"],
      ] as const) {
        const { code } = await newEvent({ config: { terms: { currency: saved } } });
        expect((await cardOf(code)).currency, JSON.stringify(saved)).toEqual({ icon });
      }
    });

    it("keeps a private event's quests and rewards for its members, and shows the rest of the invitation", async () => {
      const event = await newEvent({
        access: "private",
        config: { terms: { currency: { icon: "leaf" } } },
      });
      await newQuest(event.id, await newCategory(event.id));
      const reward = await newReward(event.id, "Mug", {
        image: (await newImage(event.id, "picture")).id,
      });
      const sponsor = await newSponsor(
        event.id,
        "Gold Co",
        "gold",
        (await newImage(event.id, "logo")).id,
      );
      const banner = await newImage(event.id, "banner");
      await brand(event.id, { banner: banner.id });
      const card = await cardOf(event.code);
      expect(card).toMatchObject({
        quests: null,
        rewards: [],
        sponsors: [{ id: sponsor, logo: true }],
        currency: { icon: "leaf" },
      });
      expect(JSON.stringify(card)).not.toContain(reward);
      expect(await pictureOf(event.code, `prize-${reward}`)).toBe(404);
      expect(await pictureOf(event.code, "banner")).toBe(banner.key);
      expect((await get(`${event.code}/quests`)).statusCode).toBe(403);
    });

    it("answers nothing for a draft, an archived or suspended event, a paused organizer and a wrong code", async () => {
      const paused = await one(
        `INSERT INTO organizer (name, slug, status, suspended_at, suspension_reason)
         VALUES ('Paused', 'paused-card', 'paused', now(), 'checking a report') RETURNING id`,
      );
      const hidden = [
        await newEvent({ status: "draft" }),
        await newEvent({ status: "archived", starts: "-3 days", ends: "-2 days" }),
        await newEvent({ organizer: paused }),
        await newEvent(),
      ];
      await owner(
        "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
        [hidden[3]?.id],
      );
      for (const event of hidden) {
        await brand(event.id, { banner: (await newImage(event.id, "banner")).id });
        expect((await get(event.code)).statusCode, event.code).toBe(404);
        expect(await pictureOf(event.code, "banner"), event.code).toBe(404);
      }
      const { rows } = await db.app.query<{ card: unknown; known: boolean }>(
        `SELECT public_event_card(c) AS card, p.known FROM unnest($1::text[]) AS c,
                LATERAL public_event_picture(c, 'banner', NULL, false) AS p`,
        [[...hidden.map((event) => event.code), "NOPE99"]],
      );
      expect(rows).toEqual(Array.from({ length: 5 }, () => ({ card: null, known: false })));
    });

    it("lists the first six rewards anyone could still take, by each rule, and serves their pictures alone", async () => {
      const event = await newEvent();
      const picture = await newImage(event.id, "picture");
      const image = picture.id;
      const add = (name: string, position: number, fields: Row = {}) =>
        newReward(event.id, name, { position, image, ...fields });
      const field = await one(
        `INSERT INTO event_join_field (organizer_id, event_id, kind, label_en, required, position)
         SELECT organizer_id, id, 'full_name', NULL, false, 0 FROM event WHERE id = $1 RETURNING id`,
        [event.id],
      );
      const hidden = {
        removed: await add("Removed", 0, { status: "removed" }),
        held: await add("Held", 0, { held_at: new Date() }),
        soldOut: await add("Sold out", 0, { stock_total: 3, units_out: 3 }),
        noStock: await add("No codes yet", 0, { kind: "digital", stock_total: 0 }),
        closed: await add("Closed", 0, { closes_at: new Date(Date.now() - 60_000) }),
        tagged: await add("For some", 0, { audience_kind: "tag", audience_values: ["vip"] }),
        answered: await add("For an answer", 0, {
          audience_kind: "answer",
          audience_field_id: field,
          audience_values: ["a"],
        }),
        shut: await add("Behind a goal", 0),
      };
      const step = await lock(event.id, { reward: hidden.shut });
      const shown: string[] = [];
      for (let position = 1; position <= 7; position += 1) {
        shown.push(
          await add(
            `R${position}`,
            position,
            position === 2 ? { opens_at: new Date(Date.now() + 3_600_000) } : {},
          ),
        );
      }
      const listed = async () => (await cardOf(event.code)).rewards.map((reward) => reward.id);
      expect(await listed()).toEqual(shown.slice(0, 6));
      for (const [name, id] of Object.entries({ ...hidden, seventh: shown[6] })) {
        expect([name, await pictureOf(event.code, `prize-${id}`)]).toEqual([name, 404]);
      }
      expect(await pictureOf(event.code, `prize-${shown[0]}`)).toBe(picture.key);
      await reach(event.id, step);
      expect(await listed()).toEqual([hidden.shut, ...shown.slice(0, 5)]);
      // the shop's own states: switched off by the event, switched off by Questify, and closed after the event
      await owner(`UPDATE event SET config = '{"features": {"shop": false}}' WHERE id = $1`, [
        event.id,
      ]);
      expect(await listed()).toEqual([]);
      await owner("UPDATE event SET config = '{}' WHERE id = $1", [event.id]);
      expect(await listed()).toHaveLength(6);
      const after = await newEvent({ status: "ended", starts: "-9 days", ends: "-8 days" });
      await newReward(after.id, "Late");
      expect((await cardOf(after.code)).rewards).toEqual([]);
      await owner("UPDATE event SET shop_days_after = 20 WHERE id = $1", [after.id]);
      expect((await cardOf(after.code)).rewards).toHaveLength(1);
    });

    it("takes a setting that names no picture of its own as no picture, and never fails on it", async () => {
      const event = await newEvent();
      const other = await newEvent();
      const reserved = await newImage(event.id, "logo", "reserved");
      const photo = await newImage(event.id, "submission");
      const foreign = await newImage(other.id, "logo");
      const banner = await newImage(event.id, "banner");
      const damaged = [
        { logo: foreign.id, banner: foreign.id },
        { logo: reserved.id, banner: photo.id },
        { logo: banner.id },
        { logo: randomUUID(), banner: "not-an-id" },
        { logo: 7, banner: { id: banner.id }, accent: ["sky"] },
        { logo: `${banner.id}'; --` },
        [banner.id],
        "banner",
        null,
      ];
      for (const branding of damaged) {
        await brand(event.id, branding);
        const found = (await cardOf(event.code)).branding;
        expect([branding, found]).toEqual([branding, { accent: null, banner: null, logo: false }]);
        expect(await pictureOf(event.code, "logo")).toBe(404);
        expect(await pictureOf(event.code, "banner")).toBe(404);
      }
      const reward = await newReward(event.id, "Photo prize");
      await owner("UPDATE reward SET image = $2 WHERE id = $1", [reward, photo.id]);
      const sponsor = await newSponsor(event.id, "Photo Co", "gold", photo.id);
      expect(await cardOf(event.code)).toMatchObject({
        rewards: [{ id: reward, image: false }],
        sponsors: [{ id: sponsor, logo: false }],
      });
      expect(await pictureOf(event.code, `prize-${reward}`)).toBe(404);
      expect(await pictureOf(event.code, `sponsor-${sponsor}`)).toBe(404);
    });
  });

  describe("the public quests", () => {
    it("counts exactly what the public list shows, and leaves out what it leaves out", async () => {
      const event = await newEvent();
      const open = await newCategory(event.id);
      const seen = [
        await newQuest(event.id, open, { points: 10 }),
        await newQuest(event.id, open, { points: 20, position: 1 }),
      ];
      await newQuest(event.id, open, { visible: false });
      await newQuest(event.id, open, { visible: false, flash: true });
      await newQuest(event.id, await newCategory(event.id, { hidden: true }));
      await newQuest(
        event.id,
        await newCategory(event.id, { audience_kind: "tag", audience_values: ["vip"] }),
      );
      const shutQuest = await newQuest(event.id, open, { points: 100, position: 2 });
      const shutCategory = await newCategory(event.id, { position: 1 });
      const inside = await newQuest(event.id, shutCategory, { points: 200 });
      const questStep = await lock(event.id, { quest: shutQuest });
      const categoryStep = await lock(event.id, { category: shutCategory });
      const both = async () => [await listedQuests(event.code), (await cardOf(event.code)).quests];
      const kinds = ["scan_qr"];
      expect(await both()).toEqual([seen, { count: 2, points: 30, kinds }]);
      // the locks read once are the locks of the three official functions
      const locks = () =>
        owner(
          `SELECT q.id FROM quest q WHERE q.event_id = $1
             AND (quest_community_lock(q) IS NOT NULL)
               <> (q.id = ANY (event_community_shut(q.event_id)) OR q.category_id = ANY (event_community_shut(q.event_id)))
           UNION ALL
           SELECT r.id FROM reward r WHERE r.event_id = $1
             AND (reward_community_lock(r) IS NOT NULL) <> (r.id = ANY (event_community_shut(r.event_id)))`,
          [event.id],
        );
      await newReward(event.id, "Free");
      await lock(event.id, { reward: await newReward(event.id, "Behind a goal") });
      expect(await locks()).toEqual([]);
      await reach(event.id, questStep);
      expect(await both()).toEqual([[...seen, shutQuest], { count: 3, points: 130, kinds }]);
      await reach(event.id, categoryStep);
      expect(await both()).toEqual([
        [...seen, shutQuest, inside],
        { count: 4, points: 330, kinds },
      ]);
      expect(await locks()).toEqual([]);
    });

    const config = {
      share: { message: { en: "Come along" } },
      meet: { dailyCap: 5 },
      game: { game: "slide_puzzle", level: "easy", attempts: 3, cooldownMinutes: null },
    } as const;

    it("names each kind of quest once, in the order a player meets them", async () => {
      const event = await newEvent();
      const later = await newCategory(event.id, { position: 1 });
      const first = await newCategory(event.id);
      const add = (category: string, type: "scan_qr" | keyof typeof config, position: number) =>
        newQuest(event.id, category, {
          type,
          position,
          type_config: JSON.stringify(type === "scan_qr" ? {} : config[type]),
        });
      await add(later, "share", 0);
      await add(later, "scan_qr", 1);
      await add(first, "scan_qr", 3);
      await add(first, "game", 2);
      await add(first, "meet", 1);
      await add(first, "game", 4);
      await newQuest(event.id, await newCategory(event.id, { hidden: true }), {
        type: "location",
        place_lat: 24.7,
        place_lng: 46.7,
        place_radius_m: 50,
      });
      const listed = (await publicQuests(event.code)).map(({ type }) => type);
      expect(listed).toEqual(["meet", "game", "scan_qr", "game", "share", "scan_qr"]);
      expect((await cardOf(event.code)).quests).toMatchObject({
        count: 6,
        kinds: ["meet", "game", "scan_qr", "share"],
      });
    });

    it("leaves a switched-off type out of an unlisted event too, whoever switched it off", async () => {
      expect(Object.keys(QUEST_TYPE_SWITCHES).toSorted()).toEqual(["game", "meet", "share"]);
      for (const access of ["public", "unlisted"] as const) {
        for (const [type, feature] of Object.entries(QUEST_TYPE_SWITCHES)) {
          const event = await newEvent({ access });
          const category = await newCategory(event.id);
          const kept = await newQuest(event.id, category);
          const typed = await newQuest(event.id, category, {
            type,
            position: 1,
            type_config: JSON.stringify(config[type as keyof typeof config]),
          });
          const both = async () => {
            const quests = (await cardOf(event.code)).quests;
            return [await listedQuests(event.code), quests?.count, quests?.kinds];
          };
          const all = [[kept, typed], 2, ["scan_qr", type]];
          const less = [[kept], 1, ["scan_qr"]];
          expect([access, type, await both()]).toEqual([access, type, all]);
          await owner(
            "UPDATE event SET config = jsonb_build_object('features', jsonb_build_object($2::text, false)) WHERE id = $1",
            [event.id, feature],
          );
          expect([access, type, await both()]).toEqual([access, type, less]);
          await owner("UPDATE event SET config = '{}' WHERE id = $1", [event.id]);
          await owner(
            `INSERT INTO organizer_feature_override (organizer_id, feature, enabled, set_by)
             SELECT organizer_id, $2, false, (SELECT id FROM staff_user LIMIT 1) FROM event WHERE id = $1`,
            [event.id, feature],
          );
          expect([access, type, await both()]).toEqual([access, type, less]);
          await owner("DELETE FROM organizer_feature_override WHERE feature = $1", [feature]);
        }
      }
    });
  });

  describe("the public list", () => {
    it("names the card's pictures, the banner by its mark, and never an image's id", async () => {
      const listed = { methods: ["public_list"] };
      const [branded, plain, broken, emblem] = [
        await newEvent(listed),
        await newEvent(listed),
        await newEvent({ ...listed, config: { branding: { banner: "no-id", logo: "no-id" } } }),
        await newEvent(listed),
      ];
      const [banner, logo, alone] = [
        await newImage(branded.id, "banner"),
        await newImage(branded.id, "logo"),
        await newImage(emblem.id, "logo"),
      ];
      await brand(branded.id, { banner: banner.id, logo: logo.id });
      await brand(emblem.id, { logo: alone.id });
      const reply = await test.app.inject({
        method: "GET",
        url: "/v1/public/events?limit=100",
        headers: { "x-forwarded-for": freshIp() },
      });
      const { events } = reply.json<{ events: { id: string; branding: unknown }[] }>();
      const brandingOf = (id: string) => events.find((event) => event.id === id)?.branding;
      const mark = (await cardOf(branded.code)).branding.banner;
      expect(mark).toMatch(/^[0-9a-f]{12}$/);
      expect(brandingOf(branded.id)).toEqual({ banner: mark, logo: true });
      expect(brandingOf(emblem.id)).toEqual({ banner: null, logo: true });
      for (const { id } of [plain, broken]) {
        expect(brandingOf(id)).toEqual({ banner: null, logo: false });
      }
      for (const { id } of [banner, logo, alone]) {
        expect(reply.body).not.toContain(id);
      }
    });
  });

  const newPlayer = () =>
    one("INSERT INTO player (username) VALUES ($1) RETURNING id", [
      `card_player_${(counter += 1)}`,
    ]);
  const enrol = (event: string, player: string, status: string) =>
    owner(
      `INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via, status)
       SELECT organizer_id, id, $2, 'code', $3 FROM event WHERE id = $1`,
      [event, player, status],
    );
  /** A signed-in member of each event; the answer reads what their list says of each banner now. */
  const memberOf = async (members: readonly (readonly [event: string, status: string])[]) => {
    const token = randomBytes(32).toString("base64url");
    const player = await newPlayer();
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [player, createHash("sha256").update(token).digest()],
    );
    for (const [event, status] of members) {
      await enrol(event, player, status);
    }
    return async () => {
      const reply = await test.app.inject({
        method: "GET",
        url: "/v1/me/events",
        headers: { authorization: `Bearer ${token}` },
      });
      const { events } = reply.json<{
        events: { id: string; branding: { banner: string | null } }[];
      }>();
      return new Map(events.map(({ id, branding }) => [id, branding.banner]));
    };
  };
  /** The events the banner door itself names to a seat. */
  const namedTo = (seat: RequestContext) =>
    withRequestContext(db.app, seat, async () => {
      const { rows } = await db.app.query<{ event_id: string }>(
        "SELECT event_id FROM own_event_banners()",
      );
      return rows.map((row) => row.event_id);
    });
  const newBranded = async (spec: Spec = {}) => {
    const event = await newEvent(spec);
    await brand(event.id, { banner: (await newImage(event.id, "banner")).id });
    return event;
  };

  describe("a player's own events", () => {
    it("carry the card's mark, a private event's and one that waits for the team included", async () => {
      const [open, hidden, plain] = [
        await newBranded(),
        await newBranded({ access: "private" }),
        await newEvent(),
      ];
      const banners = await memberOf([
        [open.id, "active"],
        [hidden.id, "pending"],
        [plain.id, "active"],
      ]);
      const seen = await banners();
      const marks = [open, hidden, plain].map(async ({ id, code }) => {
        const { banner } = (await cardOf(code)).branding;
        return [id, banner] as const;
      });
      expect(seen).toEqual(new Map(await Promise.all(marks)));
      expect(seen.get(open.id)).toMatch(/^[0-9a-f]{12}$/);
      expect(seen.get(hidden.id)).toMatch(/^[0-9a-f]{12}$/);
      expect(seen.get(plain.id)).toBeNull();
    });

    it("name no banner that the event's code does not show", async () => {
      const over = await newBranded({ status: "archived", starts: "-3 days", ends: "-2 days" });
      const stopped = await newBranded();
      // Nobody joins a suspended event, so its member was there before.
      const banners = await memberOf([
        [over.id, "active"],
        [stopped.id, "active"],
      ]);
      const before = await banners();
      expect(before.get(over.id)).toBeNull();
      expect(before.get(stopped.id)).toMatch(/^[0-9a-f]{12}$/);
      await owner(
        "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
        [stopped.id],
      );
      expect(await banners()).toEqual(
        new Map([
          [over.id, null],
          [stopped.id, null],
        ]),
      );
    });

    it("are the caller's alone: another player's are not named, and none without a player", async () => {
      const { id } = await newBranded();
      const [member, stranger] = [await newPlayer(), await newPlayer()];
      await enrol(id, member, "active");
      expect(await namedTo({ playerId: member })).toEqual([id]);
      expect(await namedTo({ playerId: stranger })).toEqual([]);
      expect(await namedTo({ organizerId: ids.orgA, staffUserId: staff })).toEqual([]);
    });
  });

  /** Every counted attempt in the database, the wrong join codes among them. */
  const throttled = () => owner("SELECT count(*)::int AS rows FROM auth_throttle");

  describe("the picture door", () => {
    it("sends each picture the card names, and answers one 404 for everything else, with no row written", async () => {
      const event = await newEvent({ access: "unlisted" });
      const other = await newEvent();
      const logo = await newImage(event.id, "logo");
      const banner = await newImage(event.id, "banner");
      const picture = await newImage(event.id, "picture");
      const mark = await newImage(event.id, "logo");
      const theirs = await newImage(other.id, "picture");
      const theirLogo = await newImage(other.id, "logo");
      await brand(event.id, { logo: logo.id, banner: banner.id });
      const reward = await newReward(event.id, "Mug", { image: picture.id });
      const sponsor = await newSponsor(event.id, "Gold Co", "gold", mark.id);
      const theirReward = await newReward(other.id, "Theirs", { image: theirs.id });
      const theirSponsor = await newSponsor(other.id, "Theirs", "gold", theirLogo.id);
      const door = freshIp();
      const from = (path: string) => get(path, door);
      const before = await throttled();
      const served = await Promise.all(
        ["logo", "banner", `prize-${reward}`, `sponsor-${sponsor}`].map((kind) =>
          from(`${event.code.toLowerCase()}/images/${kind}`),
        ),
      );
      expect(served.map((reply) => [reply.body, reply.headers["content-type"]])).toEqual([
        [logo.key, "image/png"],
        [banner.key, "image/jpeg"],
        [picture.key, "image/jpeg"],
        [mark.key, "image/png"],
      ]);
      expect(served[0]?.headers["cache-control"]).toBe("public, max-age=300");
      const refusals = await Promise.all(
        [
          `${event.code}/images/prize-${theirReward}`,
          `${event.code}/images/sponsor-${theirSponsor}`,
          `${event.code}/images/prize-${sponsor}`,
          `${event.code}/images/sponsor-${reward}`,
          `${event.code}/images/prize-${picture.id}`,
          `${event.code}/images/${banner.id}`,
          `${other.code}/images/banner`,
          "NOPE99/images/banner",
          "NOPE99/images/icon",
        ].map(from),
      );
      const bodies = refusals.map((reply) => reply.body.replace(/"requestId":"[^"]*"/, ""));
      expect(new Set(bodies).size).toBe(1);
      expect(refusals.map((reply) => reply.statusCode)).toEqual(refusals.map(() => 404));
      expect(new Set(refusals.map((reply) => reply.headers["cache-control"]))).toEqual(
        new Set(["no-store"]),
      );
      expect(await throttled()).toEqual(before);
    });

    it("gives a banner's and a prize's copy for ?size=, and the picture of one from before", async () => {
      const event = await newEvent({ access: "unlisted" });
      const banner = await newImage(event.id, "banner");
      const old = await newImage(event.id, "picture");
      await brand(event.id, { banner: banner.id });
      const prize = `prize-${await newReward(event.id, "Mug", { image: old.id })}`;
      const small = banner.key.replace("/banner/", "/bannersmall/");
      await media.store.put(small, Buffer.from(small));
      expect(await pictureOf(event.code, "banner?size=small")).toBe(small);
      expect(await pictureOf(event.code, "banner")).toBe(banner.key);
      expect(await pictureOf(event.code, `${prize}?size=small`)).toBe(old.key);
      expect(await pictureOf(event.code, "banner?size=600")).toBe(404);
      expect(await pictureOf(event.code, "banner?size=medium")).toBe(banner.key);
      const medium = banner.key.replace("/banner/", "/bannermedium/");
      await media.store.put(medium, Buffer.from(medium));
      expect(await pictureOf(event.code, "banner?size=medium")).toBe(medium);
      expect(await pictureOf(event.code, `${prize}?size=medium`)).toBe(old.key);
      const hidden = await newEvent({ access: "private" });
      const kept = await newReward(hidden.id, "Mug", {
        image: (await newImage(hidden.id, "picture")).id,
      });
      expect(await pictureOf(hidden.code, `prize-${kept}?size=small`)).toBe(404);
    });

    it("answers the 404 for a picture whose bytes are gone, and on a server without a media store", async () => {
      const event = await newEvent();
      const banner = await newImage(event.id, "banner");
      await brand(event.id, { banner: banner.id });
      await media.store.deleteMany([banner.key]);
      expect(await pictureOf(event.code, "banner")).toBe(404);
      const off = await startApp(db);
      const reply = await off.app.inject({
        method: "GET",
        url: `/v1/public/events/${event.code}/images/banner`,
      });
      await off.close();
      expect(reply.statusCode).toBe(404);
    });

    it("knows which events the public list shows now, and with that alone hides every other one", async () => {
      const list = ["code", "public_list"];
      const events = {
        listed: await newEvent({ methods: list }),
        soon: await newEvent({
          methods: list,
          status: "scheduled",
          starts: "1 day",
          ends: "2 days",
        }),
        ended: await newEvent({
          methods: list,
          status: "ended",
          starts: "-3 days",
          ends: "-1 day",
        }),
        byCodeOnly: await newEvent(),
        unlisted: await newEvent({ access: "unlisted" }),
        private: await newEvent({ access: "private" }),
      };
      const ask = async (code: string, listedOnly: boolean) =>
        (
          await db.app.query<{ known: boolean; listed: boolean }>(
            "SELECT known, listed FROM public_event_picture($1, 'banner', NULL, $2)",
            [code, listedOnly],
          )
        ).rows[0];
      const publicList = (
        await db.app.query<{ join_code: string }>("SELECT join_code FROM public_events(NULL, 100)")
      ).rows.map((row) => row.join_code);
      for (const [name, event] of Object.entries(events)) {
        const listed = name === "listed" || name === "soon";
        expect([name, publicList.includes(event.code)]).toEqual([name, listed]);
        expect([name, await ask(event.code, false)]).toEqual([name, { known: true, listed }]);
        expect([name, await ask(event.code, true)]).toEqual([name, { known: listed, listed }]);
      }
      expect(await ask("NOPE99", true)).toEqual({ known: false, listed: false });
    });
  });

  describe("the logo on a stamp another player sees (0253)", () => {
    it("is sent to anybody by its own id once the public event is over; every other id gets the one 404", async () => {
      const over: Spec = { status: "ended", starts: "-3 days", ends: "-1 day" };
      const branded = async (spec: Spec) => {
        const event = await newEvent(spec);
        const logo = await newImage(event.id, "logo");
        const banner = await newImage(event.id, "banner");
        await brand(event.id, { logo: logo.id, banner: banner.id });
        return { ...event, logo, banner };
      };
      const ended = await branded(over);
      const ip = freshIp();
      const from = (id: string) =>
        test.app.inject({
          method: "GET",
          url: `/v1/public/logos/${id}`,
          headers: { "x-forwarded-for": ip },
        });
      const before = await throttled();
      const seen = await from(ended.logo.id);
      expect([seen.statusCode, seen.body, seen.headers["content-type"]]).toEqual([
        200,
        ended.logo.key,
        "image/png",
      ]);
      expect(seen.headers["cache-control"]).toBe("public, max-age=300");
      const refusals = await Promise.all(
        [
          ended.banner.id,
          ended.id,
          (await newImage(ended.id, "logo")).id,
          (await branded({})).logo.id,
          (await branded({ ...over, access: "unlisted" })).logo.id,
          (await branded({ ...over, access: "private" })).logo.id,
          (await branded({ ...over, status: "archived" })).logo.id,
          randomUUID(),
          ended.code,
        ].map(from),
      );
      expect(refusals.map((reply) => reply.statusCode)).toEqual(refusals.map(() => 404));
      const bodies = refusals.map((reply) => reply.body.replace(/"requestId":"[^"]*"/, ""));
      expect(new Set(bodies).size).toBe(1);
      expect(await throttled()).toEqual(before);
    });
  });
});
