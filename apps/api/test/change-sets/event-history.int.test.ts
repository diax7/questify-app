import { randomUUID } from "node:crypto";
import { encodeCursor, eventHistorySchema } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  createTestDatabase,
  seedTwoTenants,
  TEST_DATABASE_URL,
  type TestDatabase,
} from "#test/support/test-db";

const HOUR = 3_600_000;
const later = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

describe.skipIf(TEST_DATABASE_URL === undefined)("event history (FR-1029, FR-1030)", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let draft: string;
  let base: string;
  let owner: string;
  let editor: string;
  let staffId: string;
  let admin: string;
  let supportId: string;
  let questId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    ids = await seedTwoTenants(db.owner);
    const created = await db.owner.query<{ id: string }>(
      "INSERT INTO event (organizer_id, join_code, name_en) VALUES ($1,'LIGHT','Lantern Fest') RETURNING id",
      [ids.orgA],
    );
    draft = created.rows[0]?.id ?? "";
    base = `/v1/organizers/${ids.orgA}/events/${draft}`;
    const quest = await db.owner.query<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_ar, title_en, points, type_config)
       SELECT event_id,id,'enter_code','الفانوس','Lantern',20,'{"code":"BEACON"}'
       FROM category WHERE event_id=$1 RETURNING id`,
      [draft],
    );
    questId = quest.rows[0]?.id ?? "";
    const ownerId = await createStaff(db.owner, { email: "owner@history.test" });
    staffId = await createStaff(db.owner, { email: "editor@history.test" });
    supportId = await createStaff(db.owner, { email: "admin@history.test", admin: true });
    await db.owner.query(
      `INSERT INTO organizer_member (organizer_id,staff_user_id,role,event_scope) VALUES
       ($1,$2,'owner',NULL), ($1,$3,'editor',ARRAY[$4::uuid])`,
      [ids.orgA, ownerId, staffId, draft],
    );
    owner = await signInFully(test, "owner@history.test");
    editor = await signInFully(test, "editor@history.test");
    admin = await signInFully(test, "admin@history.test");
  });
  afterAll(async () => {
    await test?.close();
    await db?.close();
  });

  const get = (cookie: string, url = `${base}/history`) =>
    test.app.inject({ method: "GET", url, headers: withSession(cookie) });
  /** The other event's address: it is live, so everything can be added to it. */
  const live = () => `/v1/organizers/${ids.orgA}/events/${ids.eventA}`;
  const sendTo = async (
    method: "POST" | "PUT" | "DELETE",
    target: string,
    payload: object = {},
  ) => {
    const response = await test.app.inject({
      method,
      url: live() + target,
      headers: withSession(owner, { "idempotency-key": randomUUID() }),
      payload,
    });
    expect(response.statusCode, `${method} ${target}: ${response.body}`).toBeLessThan(300);
    return response.body === "" ? {} : response.json<{ id: string; pins: { id: string }[] }>();
  };
  const linesOf = async (cookie = owner) => {
    const answer = await get(cookie, live() + "/history");
    expect(answer.statusCode, answer.body).toBe(200);
    return eventHistorySchema.parse(answer.json()).entries;
  };
  /** The only row this event has in the table. */
  const onlyOne = async (table: string) =>
    (
      await db.owner.query<{ id: string }>(`SELECT id FROM ${table} WHERE event_id = $1`, [
        ids.eventA,
      ])
    ).rows[0]?.id;
  /** Its newest lines as "action | Arabic name | English name". */
  const told = async (count: number, cookie = owner) =>
    (await linesOf(cookie))
      .slice(0, count)
      .map(({ action, name }) => [action, name.ar, name.en].join(" | "));
  const edit = (cookie: string, points: number) =>
    test.app.inject({
      method: "PATCH",
      url: `${base}/quests/${questId}`,
      headers: withSession(cookie, { "idempotency-key": randomUUID() }),
      payload: { points },
    });

  it("shows a committed edit twice with the team identity, title and points only", async () => {
    const changed = await edit(editor, 45);
    expect(changed.statusCode, changed.body).toBe(200);
    const saved = await get(owner);
    expect(saved.statusCode, saved.body).toBe(200);
    const page = eventHistorySchema.parse(saved.json());
    expect(page.entries[0]).toMatchObject({
      actor: "staff",
      email: "editor@history.test",
      action: "quest.update",
      name: { ar: "الفانوس", en: "Lantern" },
      changes: [{ field: "points", before: 20, after: 45 }],
    });
    expect(saved.body).not.toContain(staffId);
    expect(saved.body).not.toContain("BEACON");
    expect((await get(editor)).json()).toEqual(page);
  });

  it("requires an event in scope and exposes no change endpoint", async () => {
    const path = `/v1/organizers/${ids.orgA}/events/`;
    // A public event is visible to a visitor via the public card, but this editor manages only the draft.
    for (const suffix of ["", "/history", "/change-sets", "/quests"]) {
      expect((await get(editor, path + ids.eventA + suffix)).statusCode, suffix).toBe(404);
    }
    expect((await get(editor, base + "/history")).statusCode).toBe(200);
    expect((await get(owner, path + ids.eventA + "/history")).statusCode).toBe(200);
    expect((await get(owner, path + ids.eventB + "/history")).statusCode).toBe(404);
    expect(
      (await get(owner, `/v1/organizers/${ids.orgB}/events/${ids.eventB}/history`)).statusCode,
    ).toBe(404);
    expect((await test.app.inject({ method: "GET", url: base + "/history" })).statusCode).toBe(401);
    for (const method of ["DELETE", "PATCH"] as const) {
      expect(
        (await test.app.inject({ method, url: base + "/history", headers: withSession(owner) }))
          .statusCode,
      ).toBe(404);
    }
  });

  it("shows only the support edit, hides support access and withholds team addresses from the grant", async () => {
    const grant = await test.app.inject({
      method: "POST",
      url: `/v1/admin/events/${draft}/support`,
      headers: withSession(admin, { "idempotency-key": randomUUID() }),
      payload: { kind: "edit", reason: "Help with the event setup and quest price" },
    });
    expect(grant.statusCode, grant.body).toBe(201);
    const changed = await edit(admin, 60);
    expect(changed.statusCode, changed.body).toBe(200);
    const result = await get(owner);
    const page = eventHistorySchema.parse(result.json());
    expect(page.entries[0]).toMatchObject({
      actor: "support",
      email: null,
      changes: [{ field: "points", after: 60 }],
    });
    expect(result.body).not.toContain(supportId);
    expect(result.body).not.toMatch(/admin@history|support\.opened|quest price/);
    const observed = await get(admin);
    expect(observed.statusCode).toBe(200);
    expect(observed.body).not.toContain("@history.test");
  });

  const change = async (method: "POST" | "PATCH" | "DELETE", target: string, payload?: object) => {
    const response = await test.app.inject({
      method,
      url: base + "/quests" + target,
      headers: withSession(editor, { "idempotency-key": randomUUID() }),
      ...(payload ? { payload } : {}),
    });
    expect(response.statusCode, response.body).toBeLessThan(300);
    return response;
  };

  it("keeps historical titles through independent translations, a rename and a deletion", async () => {
    const category = await db.owner.query<{ id: string }>(
      "SELECT id FROM category WHERE event_id=$1 LIMIT 1",
      [draft],
    );
    const made = await change("POST", "", {
      categoryId: category.rows[0]?.id,
      type: "scan_qr",
      points: 65,
      title: { ar: "الصقر", en: "Falcon" },
    });
    const id = made.json<{ quest: { id: string } }>().quest.id;
    await change("PATCH", "/" + id, { points: 70 });
    await change("PATCH", "/" + id, { title: { ar: "الصقر", en: "Owl" } });
    await change("PATCH", "/" + id, { points: 80 });
    await change("PATCH", "/" + id, { title: { ar: "البومة", en: "Owl" } });
    await change("DELETE", "/" + id);
    const rows = eventHistorySchema.parse((await get(owner)).json()).entries;
    const subject = rows.filter((row) => row.reference === id.slice(0, 8));
    expect(subject.map((row) => row.name)).toEqual([
      { en: "Owl", ar: "البومة" },
      { en: "Owl", ar: "البومة" },
      { en: "Owl", ar: "الصقر" },
      { en: "Owl", ar: "الصقر" },
      { en: "Falcon", ar: "الصقر" },
      { en: "Falcon", ar: "الصقر" },
    ]);
    expect(subject[4]?.changes).toEqual([{ field: "points", before: 65, after: 70 }]);
  });

  it("keeps labels for legacy point edits with only a later deletion as evidence", async () => {
    const id = randomUUID();
    await db.owner.query(
      `INSERT INTO audit_log(actor_type,actor_id,organizer_id,event_id,action,target_type,target_id,before,after)
       VALUES ('staff',$1,$2,$3,'quest.update','quest',$4,'{"points":10}','{"points":20}'),
       ('staff',$1,$2,$3,'quest.delete','quest',$4,'{"title":{"ar":null,"en":"Old map"},"points":20}',NULL)`,
      [staffId, ids.orgA, draft, id],
    );
    const items = eventHistorySchema.parse((await get(owner)).json()).entries.slice(0, 2);
    expect(items.map((row) => row.name.en)).toEqual(["Old map", "Old map"]);
  });

  describe("what a line is about", () => {
    it("names the map, also for its pins, and tells a new one from an edited one", async () => {
      const map = { nameAr: "خريطة الوادي", nameEn: "Wadi map" };
      const { id } = (await sendTo("POST", "/maps", map)) as { id: string };
      const pin = { kind: "amenity", amenity: "prayer", x: 100, y: 200 };
      const { pins } = (await sendTo("POST", `/maps/${id}/pins`, pin)) as {
        pins: { id: string }[];
      };
      await sendTo("PUT", `/maps/${id}/pins/${pins[0]?.id}`, { ...pin, x: 300 });
      await sendTo("DELETE", `/maps/${id}/pins/${pins[0]?.id}`);
      await sendTo("PUT", `/maps/${id}`, { ...map, nameAr: null });
      const steps = ["map.save", "map.pin_delete", "map.pin_save", "map.pin_create", "map.create"];
      expect(await told(5)).toEqual(steps.map((action) => `${action} |  | Wadi map`));
      // A map that is gone left its name with its deletion; the lines before it, also about its pins, keep it too.
      await sendTo("DELETE", `/maps/${id}`);
      const all = ["map.delete", ...steps];
      expect(await told(6)).toEqual(all.map((action) => `${action} |  | Wadi map`));
    });

    it("tells a sent announcement from a scheduled one, each with its title", async () => {
      const words = { bodyAr: "عند البوابة", bodyEn: "At the gate", sendAt: null };
      await sendTo("POST", "/announcements", {
        ...words,
        titleAr: "الموكب",
        titleEn: "The parade",
      });
      await sendTo("POST", "/announcements", {
        ...words,
        titleAr: "الختام",
        titleEn: "Closing night",
        sendAt: later(5),
      });
      expect(await told(2)).toEqual([
        "announcement.schedule | الختام | Closing night",
        "announcement.send | الموكب | The parade",
      ]);
    });

    it("names sessions, sponsors, community goals and souvenirs, also once they are deleted", async () => {
      await sendTo("POST", "/sessions", {
        kind: "talk",
        titleAr: "حديث",
        titleEn: "Lantern talk",
        startsAt: later(2),
        endsAt: later(3),
        access: "open",
      });
      await sendTo("POST", "/sponsors", { nameAr: "الواحة", nameEn: "Oasis", tier: "gold" });
      await sendTo("POST", "/community-goals", {
        title: { ar: "أضيئوا الفوانيس", en: "Light the lanterns" },
        measure: "completions",
        target: 50,
        startsAt: later(1),
        endsAt: later(9),
        paidTo: "contributors",
        reward: { kind: "points", points: 25 },
        milestones: [],
      });
      await sendTo("POST", "/souvenirs", {
        kind: "frame",
        name: { ar: "إطار السوق", en: "Souk frame" },
        visualKey: "frame-08",
        audience: "joined",
      });
      const named = [
        "souvenir.create | إطار السوق | Souk frame",
        "community.goal_create | أضيئوا الفوانيس | Light the lanterns",
        "sponsor.create | الواحة | Oasis",
        "session.create | حديث | Lantern talk",
      ];
      expect(await told(4)).toEqual(named);
      expect((await get(owner, live() + "/history")).body).not.toContain("frame-08");

      // Questify's support reads the same lines; the souvenirs' own list is not theirs, so that one has no name.
      const grant = await test.app.inject({
        method: "POST",
        url: `/v1/admin/events/${ids.eventA}/support`,
        headers: withSession(admin, { "idempotency-key": randomUUID() }),
        payload: { kind: "view", reason: "A look at what the team changed today" },
      });
      expect(grant.statusCode, grant.body).toBe(201);
      expect(await told(4, admin)).toEqual(["souvenir.create |  | ", ...named.slice(1)]);

      for (const [path, table] of [
        ["sessions", "event_session"],
        ["sponsors", "sponsor"],
        ["community-goals", "community_goal"],
        ["souvenirs", "souvenir_rule"],
      ] as const) {
        await sendTo("DELETE", `/${path}/${await onlyOne(table)}`);
      }
      const gone = [
        "souvenir.delete | إطار السوق | Souk frame",
        "community.goal_delete | أضيئوا الفوانيس | Light the lanterns",
        "sponsor.delete | الواحة | Oasis",
        "session.delete | حديث | Lantern talk",
      ];
      expect(await told(8)).toEqual([...gone, ...named]);
      const nameless = ["souvenir.delete |  | ", ...gone.slice(1)];
      expect(await told(8, admin)).toEqual([
        ...nameless,
        "souvenir.create |  | ",
        ...named.slice(1),
      ]);
    });
  });

  it("pages by descending id, excludes non-projected details and rejects malformed cursors", async () => {
    await db.owner.query(
      `INSERT INTO audit_log(actor_type,actor_id,organizer_id,event_id,action,target_type,target_id,before,after)
       SELECT 'staff',$1,$2,$3,'quest.update','quest',$4,'{"points":1,"config":"old"}',
       jsonb_build_object('points',n,'config','private metadata') FROM generate_series(2,31) n`,
      [staffId, ids.orgA, draft, questId],
    );
    const first = await get(owner);
    expect(first.body).not.toContain("private metadata");
    const page = eventHistorySchema.parse(first.json());
    expect(page.entries).toHaveLength(25);
    expect(page.nextCursor).not.toBeNull();
    const next = eventHistorySchema.parse(
      (await get(owner, base + "/history?cursor=" + page.nextCursor)).json(),
    );
    expect(next.nextCursor).toBeNull();
    expect(next.entries.length).toBeGreaterThanOrEqual(5);
    const all = [...page.entries, ...next.entries].map((entry) => BigInt(entry.id));
    expect(all.every((id, index) => index === 0 || id < (all[index - 1] ?? 0n))).toBe(true);
    for (const cursor of ["bad", encodeCursor({ id: "9000000000000000000000" })]) {
      expect((await get(owner, base + "/history?cursor=" + cursor)).statusCode).toBe(400);
    }
  });
});
