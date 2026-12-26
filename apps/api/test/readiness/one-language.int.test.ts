import { randomUUID } from "node:crypto";
import { oneLanguageSchema, type OneLanguage } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;
const NONE: OneLanguage = { total: 0, things: [] };

/** The things of an event whose words stand in one language only (ADR-898), as the checks before the start list them. */
describe.skipIf(TEST_DATABASE_URL === undefined)("texts in one language over HTTP", () => {
  let db: TestDatabase;
  let test: TestApp;
  let organizer = "";
  let staff = "";
  let ownerCookie = "";
  let counter = 0;

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const idOf = async (sql: string, values: unknown[]) =>
    (await owner<{ id: string }>(`${sql} RETURNING id`, values))[0]?.id ?? "";

  /** An event with everything it has from the start written in both languages. */
  const newEvent = async (): Promise<string> => {
    counter += 1;
    const id = await idOf(
      `INSERT INTO event (organizer_id, join_code, name_en, name_ar, status, starts_at, ends_at)
       VALUES ($1, $2, 'Word Fest', 'مهرجان الكلمات', 'draft', now() + interval '1 day', now() + interval '2 days')`,
      [organizer, `ONE${counter}`],
    );
    await owner("INSERT INTO category (event_id, name_en, name_ar) VALUES ($1, 'All', 'الكل')", [
      id,
    ]);
    return id;
  };
  const newQuest = (ev: string, texts: Row, config: unknown = {}, type = "scan_qr") =>
    idOf(
      `INSERT INTO quest (event_id, category_id, type, title_ar, title_en, tip_ar, points, repeat_cap, visible,
                          verification, type_config)
       SELECT $1, id, $2, $3, $4, $5, 10, 1, true, $6, $7 FROM category WHERE event_id = $1 LIMIT 1`,
      [
        ev,
        type,
        texts["ar"] ?? null,
        texts["en"] ?? null,
        texts["tip"] ?? null,
        type === "quiz" ? [] : ["quest_qr"],
        JSON.stringify(config),
      ],
    );
  const read = (ev: string, cookie: string | null = ownerCookie, org = organizer) =>
    test.app.inject({
      method: "GET",
      url: `/v1/organizers/${org}/events/${ev}/one-language`,
      ...(cookie === null ? {} : { headers: withSession(cookie) }),
    });
  const listOf = async (ev: string) => oneLanguageSchema.parse((await read(ev)).json());

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    organizer = await idOf("INSERT INTO organizer (name, slug) VALUES ('one-org', 'one-org')", []);
    staff = await createStaff(db.owner, { email: "owner@one.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [organizer, staff],
    );
    ownerCookie = await signInFully(test, "owner@one.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  it("answers nothing, never cached, while every text is in both", async () => {
    const ev = await newEvent();
    await newQuest(ev, { ar: "المحطة", en: "Station" });
    const answer = await read(ev);
    expect(answer.statusCode).toBe(200);
    expect(answer.headers["cache-control"]).toBe("private, no-store");
    expect(answer.json()).toEqual(NONE);
  });

  it("names what the event has once by its place alone", async () => {
    const ev = await newEvent();
    await owner(
      `UPDATE event SET venue_ar = 'القاعة', desk_location_en = 'Hall B', shop_rules_en = 'One each',
                        rules_ar = 'القواعد', config = config || $2 WHERE id = $1`,
      [
        ev,
        JSON.stringify({
          texts: { ar: { "nav.quests": "Tasks" }, en: { "nav.quests": "Tasks" } },
          layout: { home: [{ block: "banner", content: { title: { ar: "", en: "Hello" } } }] },
        }),
      ],
    );
    expect(await listOf(ev)).toEqual({
      total: 6,
      things: ["details", "layout", "words", "shop", "desk", "rules"].map((place) => ({
        place,
        id: null,
        name: null,
      })),
    });
  });

  it("names a quest once, for any of its texts, and not one that is gone", async () => {
    const ev = await newEvent();
    const tipped = await newQuest(ev, { ar: "المحطة", en: "Station", tip: "قرب الباب" });
    const quiz = await newQuest(
      ev,
      { ar: "اختبار", en: "Quiz" },
      {
        questions: [
          {
            id: "q1",
            text: { ar: "كم؟", en: "How many?" },
            choices: [
              { id: "a", text: { en: "Three" } },
              { id: "b", text: { ar: "أربعة" } },
            ],
            right: "a",
          },
        ],
        passPercent: 50,
        attempts: 1,
      },
      "quiz",
    );
    const gone = await newQuest(ev, { en: "Gone" });
    await owner(
      "UPDATE quest SET deleted_at = now(), deleted_by = $2, visible = false WHERE id = $1",
      [gone, staff],
    );
    const { total, things } = await listOf(ev);
    expect(total).toBe(2);
    expect(things).toEqual(
      expect.arrayContaining([
        { place: "quest", id: tipped, name: { ar: "المحطة", en: "Station" } },
        { place: "quest", id: quiz, name: { ar: "اختبار", en: "Quiz" } },
      ]),
    );
  });

  it("names the things of the other pages, each with its own id and the name it has", async () => {
    const ev = await newEvent();
    const by = [organizer, ev];
    const stage = await idOf("INSERT INTO category (event_id, name_ar) VALUES ($1, 'الساحة')", [
      ev,
    ]);
    const reward = await idOf(
      `INSERT INTO reward (organizer_id, event_id, kind, name_en, price, stock_total)
       VALUES ($1, $2, 'item', 'Cap', 10, 5)`,
      by,
    );
    await owner(
      `INSERT INTO reward (organizer_id, event_id, kind, name_en, price, stock_total, status)
       VALUES ($1, $2, 'item', 'Old cap', 10, 5, 'removed')`,
      by,
    );
    const session = await idOf(
      `INSERT INTO event_session (organizer_id, event_id, kind, title_en, starts_at, ends_at, access, created_by)
       VALUES ($1, $2, 'talk', 'Opening', now() + interval '25 hours', now() + interval '26 hours', 'open', $3)`,
      [...by, staff],
    );
    const map = await idOf(
      `INSERT INTO event_map (organizer_id, event_id, name_ar, name_en, position, created_by)
       VALUES ($1, $2, 'الدور', 'Floor', 1, $3)`,
      [...by, staff],
    );
    const pin = await idOf(
      `INSERT INTO map_pin (organizer_id, event_id, map_id, kind, name_ar, x, y, created_by)
       VALUES ($1, $2, $3, 'section', 'المسرح', 500, 500, $4)`,
      [...by, map, staff],
    );
    const sponsor = await idOf(
      `INSERT INTO sponsor (organizer_id, event_id, name_en, tier, created_by)
       VALUES ($1, $2, 'Desert Co', 'gold', $3)`,
      [...by, staff],
    );
    const goal = await idOf(
      `INSERT INTO community_goal (organizer_id, event_id, title_ar, title_en, measure, target, starts_at, ends_at)
       VALUES ($1, $2, 'أضيئوا البرج', 'Light the tower', 'points', 100, now() + interval '25 hours',
               now() + interval '26 hours')`,
      by,
    );
    await owner(
      `INSERT INTO community_step (event_id, goal_id, threshold, is_goal, reward, moment_ar)
       VALUES ($1, $2, 100, true, 'moment', 'أضاء البرج')`,
      [ev, goal],
    );
    const saved = await test.app.inject({
      method: "POST",
      url: `/v1/organizers/${organizer}/events/${ev}/souvenirs`,
      headers: { ...withSession(ownerCookie), "idempotency-key": randomUUID() },
      payload: { kind: "frame", name: { en: "Lamp" }, visualKey: "frame-01", audience: "joined" },
    });
    expect(saved.statusCode).toBeLessThan(300);
    const question = await idOf(
      `INSERT INTO event_join_field (event_id, kind, label_ar, label_en, required, position, options)
       VALUES ($1, 'custom', 'المقاس', 'Size', false, 0, $2)`,
      [
        ev,
        JSON.stringify([
          { id: "s", ar: "صغير", en: "Small" },
          { id: "l", en: "Large" },
        ]),
      ],
    );
    const { things } = await listOf(ev);
    const souvenir = things.find(({ place }) => place === "souvenir")?.id;
    expect(things).toEqual([
      { place: "stage", id: stage, name: { ar: "الساحة", en: null } },
      { place: "goal", id: goal, name: { ar: "أضيئوا البرج", en: "Light the tower" } },
      { place: "session", id: session, name: { ar: null, en: "Opening" } },
      { place: "pin", id: pin, name: { ar: "المسرح", en: null } },
      { place: "sponsor", id: sponsor, name: { ar: null, en: "Desert Co" } },
      { place: "question", id: question, name: { ar: "المقاس", en: "Size" } },
      { place: "reward", id: reward, name: { ar: null, en: "Cap" } },
      { place: "souvenir", id: souvenir, name: { ar: "Lamp", en: "Lamp" } },
    ]);
  });

  it("writes nothing", async () => {
    const ev = await newEvent();
    const before = await owner("SELECT * FROM event WHERE id = $1", [ev]);
    await read(ev);
    expect(await owner("SELECT * FROM event WHERE id = $1", [ev])).toEqual(before);
    expect(await owner("SELECT id FROM audit_log WHERE event_id = $1", [ev])).toEqual([]);
  });

  it("refuses a stranger, another organizer's team, a bad id and an unknown event", async () => {
    const ev = await newEvent();
    const rival = await idOf(
      "INSERT INTO organizer (name, slug) VALUES ('rival-one', 'rival-one')",
      [],
    );
    const rivalOwner = await createStaff(db.owner, { email: "owner@rival-one.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [rival, rivalOwner],
    );
    const rivalCookie = await signInFully(test, "owner@rival-one.test");
    expect((await read(ev, null)).statusCode).toBe(401);
    for (const [cookie, org, target] of [
      [rivalCookie, rival, ev],
      [rivalCookie, organizer, ev],
      [ownerCookie, rival, ev],
      [ownerCookie, organizer, randomUUID()],
    ] as const) {
      const refused = await read(target, cookie, org);
      expect([refused.statusCode, refused.json().code]).toEqual([404, "not_found"]);
    }
    expect((await read("not-a-uuid")).statusCode).toBe(400);
  });

  it("keeps an editor to the events in their limit", async () => {
    const [inside, outside] = [await newEvent(), await newEvent()];
    const editor = await createStaff(db.owner, { email: "editor@one.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role, event_scope) VALUES ($1, $2, 'editor', $3)",
      [organizer, editor, [inside]],
    );
    const cookie = await signInFully(test, "editor@one.test");
    expect((await read(inside, cookie)).statusCode).toBe(200);
    expect((await read(outside, cookie)).statusCode).toBe(404);
  });
});
