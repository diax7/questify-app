import { createHash, randomBytes, randomUUID } from "node:crypto";
import { QUEST_FACT_LIMITS, questFactsSchema, questPlaceAndTimeSchema } from "@questify/shared";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { withRequestContext } from "#src/db/context";
import {
  createStaff,
  freshIp,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;
type Facts = z.infer<typeof questFactsSchema>;
type Quest = Facts & { id: string; place: unknown };
type EventRef = Readonly<{ id: string; code: string; category: string }>;

const FACTS: Facts = {
  placeName: { ar: "القاعة ب", en: "Hall B" },
  minutes: 15,
  difficulty: "medium",
  tip: { ar: "اذهب مبكرًا", en: "Go early" },
};
const NONE: Facts = { placeName: null, minutes: null, difficulty: null, tip: null };
/** The facts as an audit entry and a planned change name them. */
const AUDITED = {
  placeNameAr: "القاعة ب",
  placeNameEn: "Hall B",
  minutes: 15,
  difficulty: "medium",
  tipAr: "اذهب مبكرًا",
  tipEn: "Go early",
};
const UNSET = Object.fromEntries(Object.keys(AUDITED).map((field) => [field, null]));

/** Each way a quest can be locked for a member, with the name the quest list gives it. */
const LOCKS = {
  "the quest before it": "order_locked",
  "its category's start": "category_not_started",
  "the category before it": "category_locked",
  "a community goal": "community_locked",
  "a community goal on its category": "community_locked",
} as const;
type LockedBy = keyof typeof LOCKS;
const LOCK_CASES = Object.entries(LOCKS) as [LockedBy, string][];

const factsOf = (quest: Facts): Facts => ({
  placeName: quest.placeName,
  minutes: quest.minutes,
  difficulty: quest.difficulty,
  tip: quest.tip,
});
/** A text of this many characters in each language. */
const long = (length: number) => ({ ar: "ق".repeat(length), en: "a".repeat(length) });

/** The lists as an app reads them: unknown fields pass, the four facts by the shared schema. */
const list = z.object({
  upNextId: z.string().nullable(),
  categories: z.array(
    z.object({
      quests: z.array(questFactsSchema.extend({ id: z.string(), lock: z.string().nullable() })),
    }),
  ),
});
const publicList = z.object({
  categories: z.array(
    z.object({ quests: z.array(questPlaceAndTimeSchema.extend({ id: z.string() })) }),
  ),
});
const home = z.object({ upNext: questPlaceAndTimeSchema.extend({ questId: z.string() }) });

/**
 * A quest's four facts (migration 0216; ruling R29, FR-221, FR-222; plan docs/plans/2026-12-24-player-server.md section 9): the
 * builder writes them, a planned change, a copy and a template carry them, the lists show them, and a hidden or a locked
 * quest gives none of them away.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("a quest's four facts (0216)", () => {
  let db: TestDatabase;
  let test: TestApp;
  let org = "";
  let cookie = "";
  let counter = 0;

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const one = async (sql: string, values: unknown[] = []) =>
    (await owner<{ id: string }>(sql, values))[0]?.id ?? "";

  const newTeam = async (role: "owner" | "editor", organizer?: string, scope?: string[]) => {
    counter += 1;
    const id =
      organizer ??
      (await one("INSERT INTO organizer (name, slug) VALUES ('Facts', $1) RETURNING id", [
        `facts-${counter}`,
      ]));
    const email = `${role}${counter}@facts.test`;
    const staff = await createStaff(db.owner, { email });
    await owner(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role, event_scope) VALUES ($1, $2, $3, $4)",
      [id, staff, role, scope ?? null],
    );
    return { org: id, staff, cookie: await signInFully(test, email) };
  };

  beforeAll(async () => {
    db = await createTestDatabase();
    // A pin needs the platform's location quests, which are off until a launch check (ADR-203); set before the server reads it.
    await owner(
      `INSERT INTO platform_setting (key, value) VALUES ('features', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [JSON.stringify({ locationQuests: { enabled: true } })],
    );
    test = await startApp(db);
    ({ org, cookie } = await newTeam("owner"));
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const newEvent = async (spec: Row = {}): Promise<EventRef> => {
    counter += 1;
    const code = `FACT${counter}`;
    const id = await one(
      `INSERT INTO event (organizer_id, join_code, name_en, status, access, starts_at, ends_at)
       VALUES ($1, $2, 'Facts Fest', $3, $4, now() + $5::interval, now() + interval '2 days') RETURNING id`,
      [
        spec["org"] ?? org,
        code,
        spec["status"] ?? "live",
        spec["access"] ?? "unlisted",
        spec["status"] === "draft" ? "1 day" : "-1 hour",
      ],
    );
    return { id, code, category: await one("SELECT id FROM category WHERE event_id = $1", [id]) };
  };
  const newCategory = (event: EventRef, fields: Row = {}) =>
    one(
      `INSERT INTO category (event_id, name_en, position, order_mode, opens_at, unlock_after)
       VALUES ($1, 'Later', 1, $2, now() + $3::interval, $4) RETURNING id`,
      [event.id, fields["orderMode"] ?? "any", fields["opensIn"] ?? null, fields["after"] ?? null],
    );
  /** A quest with every fact, straight in the table; each one new comes last in its category. */
  const newQuest = (event: EventRef, category = event.category, fields: Row = {}) =>
    one(
      `INSERT INTO quest (event_id, category_id, type, title_en, description_en, points, visible, type_config, position,
                          place_ar, place_en, minutes, difficulty, tip_ar, tip_en)
       SELECT $1, $2, $10, 'Find it', 'Ask at the gate', 10, $3, $11, count(*), $4, $5, $6, $7, $8, $9
       FROM quest WHERE category_id = $2 RETURNING id`,
      [
        event.id,
        category,
        fields["visible"] ?? true,
        fields["placeAr"] ?? FACTS.placeName?.ar,
        FACTS.placeName?.en,
        FACTS.minutes,
        FACTS.difficulty,
        fields["tipAr"] ?? FACTS.tip?.ar,
        FACTS.tip?.en,
        fields["type"] ?? "enter_code",
        fields["config"] ?? { code: "SECRET" },
      ],
    );
  const newPlayer = async (event: EventRef) => {
    counter += 1;
    const id = await one("INSERT INTO player (username) VALUES ($1) RETURNING id", [
      `facts_player_${counter}`,
    ]);
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [id, createHash("sha256").update(token).digest()],
    );
    await owner(
      "INSERT INTO enrollment (organizer_id, event_id, player_id) SELECT organizer_id, id, $2 FROM event WHERE id = $1",
      [event.id, id],
    );
    return { id, token };
  };
  const complete = (player: string, quest: string) =>
    withRequestContext(db.app, { playerId: player }, () =>
      db.app.query("SELECT * FROM complete_quest($1, 'code', NULL, 'SECRET', $2, NULL)", [
        quest,
        randomUUID(),
      ]),
    );

  const call = (
    method: "GET" | "POST" | "PATCH",
    path: string,
    payload?: object,
    seat: Readonly<{ cookie: string; org: string }> = { cookie, org },
  ): Promise<LightMyRequestResponse> =>
    test.app.inject({
      method,
      url: `/v1/organizers/${seat.org}${path}`,
      headers: withSession(
        seat.cookie,
        method === "GET" ? {} : { "idempotency-key": randomUUID() },
      ),
      ...(payload === undefined ? {} : { payload }),
    });
  const asPlayer = (token: string, path: string) =>
    test.app.inject({
      method: "GET",
      url: `/v1${path}`,
      headers: { authorization: `Bearer ${token}` },
    });
  const asAnyone = (path: string) =>
    test.app.inject({ method: "GET", url: `/v1/public${path}`, remoteAddress: freshIp() });

  const create = async (event: EventRef, body: object): Promise<Quest> => {
    const made = await call("POST", `/events/${event.id}/quests`, {
      categoryId: event.category,
      type: "scan_qr",
      title: { en: "Find the stage" },
      points: 10,
      ...body,
    });
    expect(made.statusCode, made.body).toBe(201);
    return made.json<{ quest: Quest }>().quest;
  };
  const edit = async (event: EventRef, quest: string, body: object): Promise<Facts> => {
    const saved = await call("PATCH", `/events/${event.id}/quests/${quest}`, body);
    expect(saved.statusCode, saved.body).toBe(200);
    return factsOf(saved.json<{ quest: Quest }>().quest);
  };
  /** The facts of each quest as the builder lists them, by title. */
  const builderFacts = async (event: string): Promise<[string, Facts][]> =>
    (await call("GET", `/events/${event}/quests`))
      .json<{ categories: { quests: (Quest & { title: { en: string } })[] }[] }>()
      .categories.flatMap((category) => category.quests)
      .map((quest) => [quest.title.en, factsOf(quest)]);
  const audits = (quest: string, action: string) =>
    owner<{ before: Row | null; after: Row }>(
      "SELECT before, after FROM audit_log WHERE target_id = $1 AND action = $2 ORDER BY id",
      [quest, action],
    );
  /** What each door shows of the event: the members' list by quest, the next quest, and the public list. */
  const listed = async (token: string, event: EventRef) =>
    list
      .parse((await asPlayer(token, `/events/${event.id}/quests`)).json())
      .categories.flatMap((category) => category.quests)
      .map((quest) => ({ id: quest.id, lock: quest.lock, facts: factsOf(quest) }));
  const publicly = async (event: EventRef) =>
    publicList
      .parse((await asAnyone(`/events/${event.code}/quests`)).json())
      .categories.flatMap((category) => category.quests);

  const plan = async (event: string, items: object[]) => {
    const made = await call("POST", `/events/${event}/change-sets`, { items });
    expect(made.statusCode, made.body).toBe(201);
    return made.json<{ changeSet: { id: string } }>().changeSet.id;
  };
  /** A planned change as a release before 0216 saved it: its view of the target lacks the fields that came with it. */
  const asSavedBefore = async (set: string) => {
    // What a planned change says is frozen by a trigger, so the row is rewritten beside it.
    await owner("SET session_replication_role = replica");
    try {
      await owner(
        "UPDATE change_set_item SET before = before - $2::text[] WHERE change_set_id = $1",
        [set, Object.keys(AUDITED)],
      );
    } finally {
      await owner("SET session_replication_role = origin");
    }
  };
  /** A goal of everybody's that starts now and opens this quest or category when it is reached. */
  const lockWithGoal = async (
    event: EventRef,
    target: { kind: "quest" | "category"; id: string },
  ) => {
    const team = { organizerId: org, staffUserId: (await newTeam("editor", org)).staff };
    const goal = {
      title: { en: "Light the tower" },
      measure: "points",
      target: 5,
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      paidTo: "contributors",
      reward: { kind: "unlock", target },
      milestones: [],
    };
    await withRequestContext(db.app, team, () =>
      db.app.query("SELECT save_community_goal($1, NULL, $2, $3)", [
        event.id,
        JSON.stringify(goal),
        randomUUID(),
      ]),
    );
  };
  /** A new quest of the event that is locked this way for everybody who has done nothing yet. */
  const lockedQuest = async (event: EventRef, by: LockedBy): Promise<string> => {
    const first = await newQuest(event);
    switch (by) {
      case "the quest before it":
        await owner("UPDATE category SET order_mode = 'in_order' WHERE id = $1", [event.category]);
        return newQuest(event);
      case "its category's start":
        return newQuest(event, await newCategory(event, { opensIn: "1 hour" }));
      case "the category before it":
        return newQuest(event, await newCategory(event, { after: event.category }));
      case "a community goal":
        await lockWithGoal(event, { kind: "quest", id: first });
        return first;
      default:
        await lockWithGoal(event, { kind: "category", id: event.category });
        return first;
    }
  };
  const asPlayerPost = (token: string, path: string, payload: object) =>
    test.app.inject({
      method: "POST",
      url: `/v1${path}`,
      headers: { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() },
      payload,
    });
  /** What the database keeps of a quest's texts when this player reports it. */
  const reported = async (token: string, quest: string) => {
    const sent = await asPlayerPost(token, "/reports", {
      kind: "quest",
      targetId: quest,
      reason: "offensive",
    });
    expect(sent.statusCode, sent.body).toBe(201);
    const [row] = await owner<{ snapshot: { text: { ar?: string; en?: string } } }>(
      "SELECT snapshot FROM content_report WHERE target_id = $1",
      [quest],
    );
    return row?.snapshot.text;
  };

  /** The texts of the reports in the player's own data export, and the whole file as words. */
  const exported = async (token: string) => {
    const file = await asPlayerPost(token, "/me/data-export", {});
    expect(file.statusCode, file.body).toBe(200);
    const data = file.json<{ reportsMade: { snapshot: { text: unknown } }[] }>();
    return {
      texts: data.reportsMade.map((made) => made.snapshot.text),
      words: JSON.stringify(data),
    };
  };

  describe("in the quest builder", () => {
    it("takes them with a new quest, answers and lists them beside its pin, and records them", async () => {
      const event = await newEvent({ status: "draft" });
      const pin = { lat: 24.7136, lng: 46.6753, radiusM: 50 };
      const quest = await create(event, { type: "location", place: pin, ...FACTS });
      expect(quest).toMatchObject({ place: pin, ...FACTS });
      const bare = await create(event, { title: { en: "Bare" } });
      expect(factsOf(bare)).toEqual(NONE);
      expect(await builderFacts(event.id)).toEqual([
        ["Find the stage", FACTS],
        ["Bare", NONE],
      ]);
      expect((await audits(quest.id, "quest.create"))[0]?.after).toMatchObject(AUDITED);
      expect((await audits(bare.id, "quest.create"))[0]?.after).toMatchObject(UNSET);
    });

    it("keeps what an edit leaves out, trims a text, and clears with null or two blanks", async () => {
      const event = await newEvent({ status: "draft" });
      const { id } = await create(event, FACTS);
      expect(await edit(event, id, { points: 20 })).toEqual(FACTS);
      expect(await edit(event, id, { placeName: { en: "  Gate 3 " }, minutes: 40 })).toEqual({
        ...FACTS,
        placeName: { ar: null, en: "Gate 3" },
        minutes: 40,
      });
      expect(await edit(event, id, { tip: { ar: " ", en: "" }, difficulty: null })).toEqual({
        placeName: { ar: null, en: "Gate 3" },
        minutes: 40,
        difficulty: null,
        tip: null,
      });
      expect(await edit(event, id, { placeName: null, minutes: null })).toEqual(NONE);
      // Each entry holds what changed and nothing else; an edit that changes nothing leaves none.
      expect(await edit(event, id, { placeName: null, tip: null })).toEqual(NONE);
      expect(await audits(id, "quest.update")).toEqual([
        { before: { points: 10 }, after: { points: 20 } },
        {
          before: { placeNameAr: "القاعة ب", placeNameEn: "Hall B", minutes: 15 },
          after: { placeNameAr: null, placeNameEn: "Gate 3", minutes: 40 },
        },
        {
          before: { difficulty: "medium", tipAr: "اذهب مبكرًا", tipEn: "Go early" },
          after: { difficulty: null, tipAr: null, tipEn: null },
        },
        {
          before: { placeNameEn: "Gate 3", minutes: 40 },
          after: { placeNameEn: null, minutes: null },
        },
      ]);
    });

    it("takes the longest place and tip and the most minutes, and refuses one more of each", async () => {
      const event = await newEvent({ status: "draft" });
      const { placeName: place, tip, minutes } = QUEST_FACT_LIMITS;
      const most = {
        placeName: long(place),
        minutes: minutes.max,
        difficulty: "hard" as const,
        tip: long(tip),
      };
      const { id } = await create(event, most);
      expect(await builderFacts(event.id)).toEqual([["Find the stage", most]]);
      expect(await edit(event, id, { minutes: minutes.min })).toEqual({
        ...most,
        minutes: minutes.min,
      });
      for (const wrong of [
        { placeName: long(place + 1) },
        { tip: long(tip + 1) },
        { minutes: minutes.max + 1 },
        { minutes: minutes.min - 1 },
        { minutes: 2.5 },
        { minutes: "15" },
        { difficulty: "brutal" },
        { difficulty: "" },
        { placeName: "Hall B" },
        { tip: { en: "Go early", fr: "Tôt" } },
      ]) {
        const refused = await call("PATCH", `/events/${event.id}/quests/${id}`, wrong);
        expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([
          400,
          "invalid_request",
        ]);
      }
      expect(await builderFacts(event.id)).toEqual([
        ["Find the stage", { ...most, minutes: minutes.min }],
      ]);
    });

    it("holds the same limits in the table, whoever writes", async () => {
      const event = await newEvent({ status: "draft" });
      const { id } = await create(event, FACTS);
      for (const [column, value] of [
        ["place_ar", ""],
        ["place_en", "a".repeat(61)],
        ["minutes", 0],
        ["minutes", 241],
        ["difficulty", "brutal"],
        ["tip_ar", ""],
        ["tip_en", "a".repeat(201)],
      ] as const) {
        const refusal = await owner(`UPDATE quest SET ${column} = $2 WHERE id = $1`, [
          id,
          value,
        ]).then(
          () => "allowed",
          (error: { code?: string }) => error.code,
        );
        expect(refusal, `${column} ${String(value).slice(0, 8)}`).toBe("23514");
      }
    });

    it("lets nobody but the event's own team write them", async () => {
      const event = await newEvent({ status: "draft" });
      const elsewhere = await newEvent({ status: "draft" });
      const { id } = await create(event, FACTS);
      const path = `/events/${event.id}/quests`;
      const change = { placeName: { en: "Mine now" }, tip: null };
      const stranger = await newTeam("owner");
      const limited = await newTeam("editor", org, [elsewhere.id]);
      const answers = [
        // Another organizer's owner, under their own address and under this organizer's.
        await call("PATCH", `${path}/${id}`, change, stranger),
        await call("PATCH", `${path}/${id}`, change, { cookie: stranger.cookie, org }),
        await call("GET", path, undefined, { cookie: stranger.cookie, org }),
        // An editor of this organizer who has another event only.
        await call("PATCH", `${path}/${id}`, change, limited),
      ];
      expect(answers.map((answer) => answer.statusCode)).toEqual([404, 404, 404, 404]);
      // A page without a session, and a player with theirs: neither is a staff seat.
      const { token } = await newPlayer(event);
      for (const extra of [{}, { authorization: `Bearer ${token}` }]) {
        const refused = await test.app.inject({
          method: "PATCH",
          url: `/v1/organizers/${org}${path}/${id}`,
          headers: withSession("", extra),
          payload: change,
        });
        expect(refused.statusCode).toBe(401);
      }
      expect(await builderFacts(event.id)).toEqual([["Find the stage", FACTS]]);
    });
  });

  describe("in a planned change", () => {
    type Item = {
      id: string;
      state: string;
      diff: { before: Row | null; after: Row } | null;
    };
    const itemsOf = async (event: string, set: string) =>
      (await call("GET", `/events/${event}/change-sets/${set}`)).json<{
        changeSet: { items: Item[] };
      }>().changeSet.items;
    it("shows them before and after, and sets them when it is applied", async () => {
      const event = await newEvent({ status: "draft" });
      const plain = await create(event, {});
      const set = await plan(event.id, [
        {
          op: "add",
          target: "quest",
          body: {
            categoryId: event.category,
            type: "scan_qr",
            title: { en: "Added" },
            points: 5,
            ...FACTS,
          },
        },
        { op: "edit", target: "quest", targetId: plain.id, body: { minutes: 30, tip: FACTS.tip } },
      ]);
      const items = await itemsOf(event.id, set);
      expect(items.map((item) => item.state)).toEqual(["ready", "ready"]);
      expect(items[0]?.diff?.after).toMatchObject(AUDITED);
      expect(items[1]?.diff).toEqual({
        before: { minutes: null, tipAr: null, tipEn: null },
        after: { minutes: 30, tipAr: "اذهب مبكرًا", tipEn: "Go early" },
      });
      const applied = await call("POST", `/events/${event.id}/change-sets/${set}/apply`, {
        itemIds: items.map((item) => item.id),
      });
      expect(applied.statusCode, applied.body).toBe(200);
      expect(await builderFacts(event.id)).toEqual([
        ["Find the stage", { ...NONE, minutes: 30, tip: FACTS.tip }],
        ["Added", FACTS],
      ]);
    });

    it("stays ready through the release that adds a fact, and is stale once somebody sets one", async () => {
      const event = await newEvent({ status: "draft" });
      const { id } = await create(event, {});
      const set = await plan(event.id, [
        { op: "edit", target: "quest", targetId: id, body: { points: 25 } },
      ]);
      await asSavedBefore(set);
      const [saved] = await owner<{ before: Row }>(
        "SELECT before FROM change_set_item WHERE change_set_id = $1",
        [set],
      );
      expect(Object.keys(saved?.before ?? {}).filter((field) => field in AUDITED)).toEqual([]);
      const [ready] = await itemsOf(event.id, set);
      expect([ready?.state, ready?.diff]).toEqual([
        "ready",
        { before: { points: 10 }, after: { points: 25 } },
      ]);
      await edit(event, id, { difficulty: "easy" });
      expect((await itemsOf(event.id, set)).map((item) => item.state)).toEqual(["stale"]);
    });
  });

  describe("in a copy and a template", () => {
    it("goes with the event when it is duplicated", async () => {
      const event = await newEvent({ status: "draft" });
      await create(event, FACTS);
      await create(event, { title: { en: "Bare" } });
      const made = await call("POST", `/events/${event.id}/duplicate`, {
        name: { en: "A copy" },
        startsAt: "2031-11-01T09:00",
        endsAt: "2031-11-01T17:00",
      });
      expect(made.statusCode, made.body).toBe(201);
      expect(await builderFacts(made.json<{ event: { id: string } }>().event.id)).toEqual([
        ["Find the stage", FACTS],
        ["Bare", NONE],
      ]);
    });

    it("comes with a template's quest, and a quest without them has none", async () => {
      const quest = {
        type: "scan_qr",
        titleAr: "المسرح",
        titleEn: "The stage",
        descriptionAr: "ابحث عن المسرح.",
        descriptionEn: "Find the stage.",
        points: 10,
        repeatCap: 1,
        typeConfig: {},
      };
      await owner(
        `INSERT INTO event_template (key, position, name_ar, name_en, description_ar, description_en, body)
         VALUES ('facts', 97, 'قالب', 'Facts', 'وصف', 'Text', $1::jsonb)`,
        [
          JSON.stringify({
            config: { features: {}, accent: "sky", layoutPreset: "classic" },
            categories: [
              {
                nameAr: "البداية",
                nameEn: "Start",
                orderMode: "any",
                completionBonus: 0,
                quests: [
                  { ...quest, ...AUDITED },
                  { ...quest, titleEn: "Bare" },
                ],
              },
            ],
            rewards: [],
          }),
        ],
      );
      const made = await call("POST", "/events", {
        name: { en: "From a template" },
        timezone: "Asia/Riyadh",
        startsAt: "2031-11-01T09:00",
        endsAt: "2031-11-01T17:00",
        template: "facts",
      });
      expect(made.statusCode, made.body).toBe(201);
      expect(await builderFacts(made.json<{ event: { id: string } }>().event.id)).toEqual([
        ["The stage", FACTS],
        ["Bare", NONE],
      ]);
    });
  });

  describe("for players and visitors", () => {
    it("stand in the members' list, and place and minutes on Home's next quest and in the public list", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { token } = await newPlayer(event);
      expect(await listed(token, event)).toEqual([{ id: quest, lock: null, facts: FACTS }]);
      const { placeName, minutes } = FACTS;
      const next = await asPlayer(token, `/events/${event.id}/home`);
      expect(home.parse(next.json()).upNext).toEqual({ questId: quest, placeName, minutes });
      expect(await publicly(event)).toEqual([{ id: quest, placeName, minutes }]);
      // Those two places show the place and the minutes, never the tip.
      const open = await asAnyone(`/events/${event.code}/quests`);
      for (const body of [next.body, open.body]) {
        expect(body).not.toContain("Go early");
        expect(body).not.toContain("medium");
      }
    });

    it("are not given for a quest its order still locks, until the one before it is done", async () => {
      const event = await newEvent();
      await owner("UPDATE category SET order_mode = 'in_order' WHERE id = $1", [event.category]);
      const first = await newQuest(event);
      const second = await newQuest(event);
      const player = await newPlayer(event);
      expect(await listed(player.token, event)).toEqual([
        { id: first, lock: null, facts: FACTS },
        { id: second, lock: "order_locked", facts: NONE },
      ]);
      const { placeName, minutes } = FACTS;
      const asJoining = [
        { id: first, placeName, minutes },
        { id: second, placeName: null, minutes: null },
      ];
      expect(await publicly(event)).toEqual(asJoining);
      await complete(player.id, first);
      expect((await listed(player.token, event))[1]).toEqual({
        id: second,
        lock: null,
        facts: FACTS,
      });
      // The public list has no player: somebody who joins now still has the first one before them.
      expect(await publicly(event)).toEqual(asJoining);
    });

    it("are not given while the category has not started or waits for another one", async () => {
      const event = await newEvent();
      const open = await newQuest(event);
      const soon = await newQuest(event, await newCategory(event, { opensIn: "1 hour" }));
      const after = await newQuest(event, await newCategory(event, { after: event.category }));
      const player = await newPlayer(event);
      const byId = async () =>
        Object.fromEntries(
          (await listed(player.token, event)).map(({ id, lock, facts }) => [id, [lock, facts]]),
        );
      expect(await byId()).toEqual({
        [open]: [null, FACTS],
        [soon]: ["category_not_started", NONE],
        [after]: ["category_locked", NONE],
      });
      const { placeName, minutes } = FACTS;
      const seen = Object.fromEntries((await publicly(event)).map(({ id, ...rest }) => [id, rest]));
      expect(seen).toEqual({
        [open]: { placeName, minutes },
        [soon]: { placeName: null, minutes: null },
        [after]: { placeName: null, minutes: null },
      });
      await complete(player.id, open);
      expect((await byId())[after]).toEqual([null, FACTS]);
    });

    it.each(["a community goal", "a community goal on its category"] as const)(
      "are not given while the quest waits for %s",
      async (by) => {
        const event = await newEvent();
        const quest = await lockedQuest(event, by);
        const { token } = await newPlayer(event);
        expect(await listed(token, event)).toEqual([
          { id: quest, lock: "community_locked", facts: NONE },
        ]);
        expect(await publicly(event)).toEqual([]);
      },
    );

    it("are not in the public list for a category that opens after a hidden one, which some have found", async () => {
      const event = await newEvent();
      const secret = await newCategory(event);
      await owner("UPDATE category SET hidden = true WHERE id = $1", [secret]);
      await newQuest(event, secret);
      const after = await newQuest(event, await newCategory(event, { after: secret }));
      const newcomer = await newPlayer(event);
      const finder = await newPlayer(event);
      await owner(
        `INSERT INTO category_reveal (organizer_id, event_id, enrollment_id, category_id)
         SELECT organizer_id, event_id, id, $2 FROM enrollment WHERE event_id = $1 AND player_id = $3`,
        [event.id, secret, finder.id],
      );
      const lockOf = async (token: string) =>
        (await listed(token, event)).find((quest) => quest.id === after);
      expect(await lockOf(newcomer.token)).toEqual({ id: after, lock: null, facts: FACTS });
      expect(await lockOf(finder.token)).toEqual({
        id: after,
        lock: "category_locked",
        facts: NONE,
      });
      // The public list cannot know which of the two is asking, so it gives neither the facts.
      expect(await publicly(event)).toEqual([{ id: after, placeName: null, minutes: null }]);
    });

    it("say nothing of a hidden quest, and nothing to a visitor of a private event", async () => {
      const event = await newEvent();
      const shown = await newQuest(event);
      await newQuest(event, event.category, { visible: false, placeAr: "مخبأ", tipAr: "سر" });
      const { token } = await newPlayer(event);
      const bodies = [
        await asPlayer(token, `/events/${event.id}/quests`),
        await asPlayer(token, `/events/${event.id}/home`),
        await asAnyone(`/events/${event.code}/quests`),
      ].map((answer) => answer.body);
      for (const body of bodies) {
        expect(body).toContain(shown);
        expect(body).not.toContain("مخبأ");
        expect(body).not.toContain("سر");
      }
      const closed = await newEvent({ access: "private" });
      await newQuest(closed);
      const refused = await asAnyone(`/events/${closed.code}/quests`);
      expect(refused.statusCode).toBe(403);
      expect(refused.body).not.toContain("Hall B");
      const outsider = await newPlayer(await newEvent());
      const kept = await asPlayer(outsider.token, `/events/${closed.id}/quests`);
      expect([kept.statusCode, kept.json<{ code: string }>().code]).toEqual([403, "not_enrolled"]);
    });
  });

  describe("in a report", () => {
    const WHOLE = { ar: "القاعة ب\nاذهب مبكرًا", en: "Ask at the gate\nHall B\nGo early" };

    it("follow the description, so the console reads the words the player reported", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { token } = await newPlayer(event);
      expect(await reported(token, quest)).toEqual(WHOLE);
      expect((await exported(token)).texts).toEqual([WHOLE]);
    });

    it.each(["the quest before it", "the category before it"] as const)(
      "are kept once the reporter is past %s",
      async (by) => {
        const event = await newEvent();
        const quest = await lockedQuest(event, by);
        const player = await newPlayer(event);
        const first = await one("SELECT id FROM quest WHERE event_id = $1 AND id <> $2", [
          event.id,
          quest,
        ]);
        await complete(player.id, first);
        expect(await reported(player.token, quest)).toEqual(WHOLE);
        expect((await exported(player.token)).texts).toEqual([WHOLE]);
      },
    );

    it.each(LOCK_CASES)(
      "are left out, also of the reporter's own data export, while the quest is locked by %s",
      async (by, lock) => {
        const event = await newEvent();
        const quest = await lockedQuest(event, by);
        const { token } = await newPlayer(event);
        expect((await listed(token, event)).find((shown) => shown.id === quest)).toEqual({
          id: quest,
          lock,
          facts: NONE,
        });
        const read = { en: "Ask at the gate" };
        expect(await reported(token, quest)).toEqual(read);
        const { texts, words } = await exported(token);
        expect(texts).toEqual([read]);
        for (const secret of ["القاعة ب", "Hall B", "اذهب مبكرًا", "Go early"]) {
          expect(words).not.toContain(secret);
        }
      },
    );

    it("cannot be had of a quest whose type is switched off, which no list shows", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, event.category, {
        type: "share",
        config: { message: { en: "Come" } },
      });
      await owner("UPDATE event SET config = jsonb_set(config, '{features}', $2) WHERE id = $1", [
        event.id,
        { shareQuests: false },
      ]);
      const { token } = await newPlayer(event);
      expect(await listed(token, event)).toEqual([]);
      const sent = await asPlayerPost(token, "/reports", {
        kind: "quest",
        targetId: quest,
        reason: "offensive",
      });
      expect(sent.statusCode, sent.body).toBe(404);
      expect((await exported(token)).texts).toEqual([]);
    });

    it("are whole in Questify's console, which reads the quest as it is now", async () => {
      const event = await newEvent();
      const quest = await lockedQuest(event, "its category's start");
      await reported((await newPlayer(event)).token, quest);
      const admin = await one(
        "INSERT INTO staff_user (email, password_hash, platform_role) VALUES ('console@facts.test', 'h', 'admin') RETURNING id",
      );
      const { rows } = await withRequestContext(db.app, { isAdmin: true, staffUserId: admin }, () =>
        db.app.query<{ r: { current: Row; reports: { snapshot: Row }[] } }>(
          "SELECT console_report('quest', $1, $2) AS r",
          [quest, randomUUID()],
        ),
      );
      expect(rows[0]?.r.current["text"]).toEqual(WHOLE);
      expect(rows[0]?.r.reports[0]?.snapshot["text"]).toEqual({ en: "Ask at the gate" });
    });

    it("stay whole beside the longest description, inside what a report may hold", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const [place, tip] = ["🏛".repeat(60), "🌴".repeat(200)];
      await owner(
        `UPDATE quest SET description_ar = $2, description_en = $2, place_ar = $3, place_en = $3, tip_ar = $4, tip_en = $4
         WHERE id = $1`,
        [quest, "🎪".repeat(2000), place, tip],
      );
      const text = await reported((await newPlayer(event)).token, quest);
      for (const words of [text?.ar, text?.en]) {
        expect(words?.endsWith(`\n${place}\n${tip}`)).toBe(true);
        expect(words?.startsWith("🎪".repeat(100))).toBe(true);
      }
    });
  });
});
