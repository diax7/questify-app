import { createHash, randomBytes, randomUUID } from "node:crypto";
import { encodeCursor } from "@questify/shared";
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

/**
 * Manual awards over HTTP (T-207): the operator's find, form and award; the dashboard's award, a player's record,
 * removal, the report, the caps and bulk awards, with every refusal's answer.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("manual awards over HTTP", () => {
  let db: TestDatabase;
  let test: TestApp;
  let organizer = "";
  let ownerCookie = "";
  let editorCookie = "";
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    organizer =
      (
        await db.owner.query<{ id: string }>(
          "INSERT INTO organizer (name, slug) VALUES ('award-org', 'award-org') RETURNING id",
        )
      ).rows[0]?.id ?? "";
    for (const [email, role] of [
      ["owner@award.test", "owner"],
      ["editor@award.test", "editor"],
    ] as const) {
      const id = await createStaff(db.owner, { email });
      await db.owner.query(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, $3)",
        [organizer, id, role],
      );
    }
    ownerCookie = await signInFully(test, "owner@award.test");
    editorCookie = await signInFully(test, "editor@award.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;

  const newEvent = async (): Promise<string> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at, award_cap_each, award_cap_day)
       VALUES ($1, $2, 'Award Fest', 'live', now() - interval '1 hour', now() + interval '1 day', 100, 150)
       RETURNING id`,
      [organizer, `AWDH${counter}`],
    );
    return event?.id ?? "";
  };

  const newQuest = async (event: string, points = 30) =>
    (
      await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points)
         SELECT $1, id, 'scan_qr', 'Treasure', $2 FROM category WHERE event_id = $1 LIMIT 1 RETURNING id`,
        [event, points],
      )
    )[0]?.id ?? "";

  /** A signed-in player, enrolled when an event is given. */
  const newPlayer = async (event?: string, phone?: string) => {
    counter += 1;
    const username = `Award_${counter}`;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [username],
    );
    const id = player?.id ?? "";
    if (phone !== undefined) {
      await owner("INSERT INTO player_contact (player_id, phone_e164) VALUES ($1, $2)", [
        id,
        phone,
      ]);
    }
    const token = randomBytes(32).toString("base64url");
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [id, createHash("sha256").update(token).digest()],
    );
    let enrollment = "";
    if (event !== undefined) {
      const [enrolled] = await owner<{ id: string }>(
        "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
        [organizer, event, id],
      );
      enrollment = enrolled?.id ?? "";
    }
    return { id, token, username, enrollment };
  };

  const newOperator = async (event: string, abilities = ["award"]) => {
    const person = await newPlayer(event);
    await owner(
      "INSERT INTO staff_assignment (organizer_id, event_id, player_id, abilities, can_play) VALUES ($1, $2, $3, $4, true)",
      [organizer, event, person.id, abilities],
    );
    return person;
  };

  const app = (
    method: "GET" | "POST",
    path: string,
    token: string,
    payload?: object,
    key = randomUUID(),
  ) =>
    test.app.inject({
      method,
      url: path,
      headers: { authorization: `Bearer ${token}`, "idempotency-key": key },
      ...(payload === undefined ? {} : { payload }),
    });

  const dashboard = (
    method: "GET" | "PUT" | "POST",
    path: string,
    payload?: object,
    cookie = ownerCookie,
    key = randomUUID(),
  ) =>
    test.app.inject({
      method,
      url: `/v1/organizers/${organizer}${path}`,
      headers: withSession(cookie, { "idempotency-key": key }),
      ...(payload === undefined ? {} : { payload }),
    });

  describe("operator mode", () => {
    it("finds a member by username or phone and says when there is none", async () => {
      const event = await newEvent();
      const operator = await newOperator(event);
      const sara = await newPlayer(event, "+966500000301");
      const find = (query: string) =>
        app("POST", `/v1/operator/events/${event}/find-player`, operator.token, { query });
      expect((await find(`@${sara.username.toLowerCase()}`)).json()).toEqual({
        player: {
          enrollmentId: sara.enrollment,
          username: sara.username,
          avatar: expect.any(String),
          active: true,
          fullName: null,
        },
      });
      expect((await find("0500000301")).json<{ player: Row }>().player["enrollmentId"]).toBe(
        sara.enrollment,
      );
      expect((await find("nobody_at_all")).json()).toEqual({ player: null });
      expect((await find(`  ${sara.username}  `)).json()).toMatchObject({
        player: { enrollmentId: sara.enrollment },
      });
      const inside = `${sara.username.slice(0, 3)}@${sara.username.slice(3)}`;
      expect((await find(inside)).json()).toEqual({ player: null });
    });

    it("keeps one record of each search by phone number, without the number", async () => {
      const event = await newEvent();
      const operator = await newOperator(event);
      const sara = await newPlayer(event, "+966500000312");
      const find = (query: string) =>
        app("POST", `/v1/operator/events/${event}/find-player`, operator.token, { query });
      for (const query of ["0500000312", sara.username, "0500000313", "nobody_at_all"]) {
        expect((await find(query)).statusCode).toBe(200);
      }
      const rows = await owner<{ after: Row; request_id: string | null }>(
        "SELECT * FROM audit_log WHERE event_id = $1 AND action = 'operator.player_search' ORDER BY id",
        [event],
      );
      expect(rows.map((row) => row.after)).toEqual(
        [true, false].map((found) => ({ player: operator.id, door: "award", by: "phone", found })),
      );
      expect(rows.every((row) => row.request_id !== null)).toBe(true);
      expect(JSON.stringify(rows)).not.toMatch(/50000031[23]/);
    });

    it("names whoever a phone number finds by the rule of a scan, and records each search", async () => {
      const event = await newEvent();
      const operator = await newOperator(event);
      const off = await newOperator(event, ["scan_quests"]);
      const sara = await newPlayer(event, "+966500000321");
      await owner(
        `WITH field AS (
           INSERT INTO event_join_field (organizer_id, event_id, kind, position) VALUES ($1, $2, 'full_name', 0)
           RETURNING id)
         INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value)
         SELECT $3, id, $1, $2, 'Sara Ahmed' FROM field`,
        [organizer, event, sara.enrollment],
      );
      const find = (person: typeof operator) =>
        app("POST", `/v1/operator/events/${event}/find-player`, person.token, {
          query: "0500000321",
        });
      const name = async () => {
        const { player } = (await find(operator)).json<{ player: Row | null }>();
        return player === null ? "nobody" : player["fullName"];
      };
      // The event shows usernames only.
      expect(await name()).toBeNull();
      await owner("UPDATE event SET name_display = 'both', name_audience = 'staff' WHERE id = $1", [
        event,
      ]);
      for (const [standing, said] of [
        ["active", "Sara Ahmed"],
        ["pending", "Sara Ahmed"],
        ["banned", null],
        ["left", null],
        ["declined", null],
        ["removed", "nobody"],
      ] as const) {
        await owner("UPDATE enrollment SET status = $2 WHERE id = $1", [sara.enrollment, standing]);
        expect(await name(), standing).toBe(said);
      }
      await owner("UPDATE enrollment SET status = 'active' WHERE id = $1", [sara.enrollment]);
      const refused = await find(off);
      expect([refused.statusCode, refused.json<Row>()["code"]]).toEqual([403, "ability_off"]);
      const records = await owner<{ after: Row }>(
        "SELECT after FROM audit_log WHERE event_id = $1 AND action = 'operator.player_search' ORDER BY id",
        [event],
      );
      expect(records.map(({ after }) => [after["player"], after["found"]])).toEqual(
        [true, true, true, true, true, true, false].map((found) => [operator.id, found]),
      );
      expect(JSON.stringify(records)).not.toMatch(/500000321|Sara/);
    });

    it("limits finds to 30 in 10 minutes", async () => {
      const event = await newEvent();
      const operator = await newOperator(event);
      for (let index = 0; index < 30; index += 1) {
        await app("POST", `/v1/operator/events/${event}/find-player`, operator.token, {
          query: "x_y",
        });
      }
      const refused = await app(
        "POST",
        `/v1/operator/events/${event}/find-player`,
        operator.token,
        {
          query: "x_y",
        },
      );
      expect(refused.statusCode).toBe(429);
      expect(refused.headers["retry-after"]).toBeDefined();
    });

    it("answers the form, awards points and replays a retry", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, 30);
      const operator = await newOperator(event);
      const sara = await newPlayer(event);
      const form = await app("GET", `/v1/operator/events/${event}/award`, operator.token);
      expect(form.json()).toEqual({
        capEach: 100,
        capDay: 150,
        leftToday: 150,
        live: true,
        quests: [{ id: quest, title: { ar: null, en: "Treasure" }, points: 30, type: "scan_qr" }],
      });
      const key = randomUUID();
      const body = { eventId: event, enrollmentId: sara.enrollment, points: 60, reason: "Torn QR" };
      const first = await app("POST", "/v1/operator/award", operator.token, body, key);
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({ points: 60, replayed: false });
      expect((await app("POST", "/v1/operator/award", operator.token, body, key)).statusCode).toBe(
        200,
      );
      const viaQuest = await app("POST", "/v1/operator/award", operator.token, {
        eventId: event,
        enrollmentId: sara.enrollment,
        questId: quest,
        reason: "Scanner broke",
      });
      expect(viaQuest.json()).toEqual({ points: 30, replayed: false });
    });

    it("answers every refusal", async () => {
      const event = await newEvent();
      const operator = await newOperator(event);
      const off = await newOperator(event, ["scan_quests"]);
      const sara = await newPlayer(event);
      const award = (token: string, body: Row) =>
        app("POST", "/v1/operator/award", token, {
          eventId: event,
          enrollmentId: sara.enrollment,
          ...body,
        });
      const overEach = await award(operator.token, { points: 101, reason: "x" });
      expect(overEach.statusCode).toBe(409);
      expect(overEach.json()).toMatchObject({
        code: "over_cap",
        details: { cap: "each", limit: 100, left: 150 },
      });
      await award(operator.token, { points: 100, reason: "x" });
      expect((await award(operator.token, { points: 60, reason: "x" })).json()).toMatchObject({
        code: "over_cap",
        details: { cap: "day", limit: 150, left: 50 },
      });
      const empty = await award(operator.token, { points: 5, reason: "  " });
      expect([empty.statusCode, empty.json<Row>()["code"]]).toEqual([400, "reason_required"]);
      expect((await award(off.token, { points: 5, reason: "x" })).json()).toMatchObject({
        code: "ability_off",
      });
      const self = await app("POST", "/v1/operator/award", operator.token, {
        eventId: event,
        enrollmentId: operator.enrollment,
        points: 5,
        reason: "x",
      });
      expect([self.statusCode, self.json<Row>()["code"]]).toEqual([403, "self_award"]);
      const stranger = await newPlayer();
      expect((await award(stranger.token, { points: 5, reason: "x" })).json()).toMatchObject({
        code: "not_operator",
      });
      const both = await award(operator.token, { points: 5, questId: randomUUID(), reason: "x" });
      expect(both.statusCode).toBe(400);
    });
  });

  describe("the dashboard", () => {
    it("awards, lists the record, removes once and reports", async () => {
      const event = await newEvent();
      const sara = await newPlayer(event);
      const awarded = await dashboard(
        "POST",
        `/events/${event}/players/${sara.enrollment}/awards`,
        {
          points: 500,
          reason: "Keynote winner",
        },
      );
      expect(awarded.statusCode).toBe(201);
      const { entryId } = awarded.json<{ entryId: string }>();
      const record = await dashboard("GET", `/events/${event}/players/${sara.enrollment}/entries`);
      expect(record.json<{ entries: Row[] }>().entries[0]).toMatchObject({
        id: entryId,
        kind: "award",
        scoreDelta: 500,
        reason: "Keynote winner",
        by: { operator: null, staff: "owner@award.test" },
        removable: true,
      });
      const removed = await dashboard(
        "POST",
        `/events/${event}/entries/${entryId}/remove`,
        { reason: "Wrong player" },
        editorCookie,
      );
      expect(removed.json()).toMatchObject({
        scoreDelta: -500,
        balanceDelta: -500,
        replayed: false,
      });
      const again = await dashboard("POST", `/events/${event}/entries/${entryId}/remove`, {
        reason: "x",
      });
      expect([again.statusCode, again.json<Row>()["code"]]).toEqual([409, "already_removed"]);
      const report = await dashboard("GET", `/events/${event}/awards`);
      expect(report.json<Row>()).toMatchObject({
        caps: { each: 100, day: 150 },
        awards: [
          {
            kind: "removal",
            points: 500,
            reason: "Wrong player",
            player: { username: sara.username },
          },
          { kind: "award", points: 500, removed: true },
        ],
        nextCursor: null,
      });
    });

    it("caps an editor's award and refuses what cannot be removed", async () => {
      const event = await newEvent();
      const sara = await newPlayer(event);
      const over = await dashboard(
        "POST",
        `/events/${event}/players/${sara.enrollment}/awards`,
        { points: 101, reason: "x" },
        editorCookie,
      );
      expect(over.json()).toMatchObject({ code: "over_cap", details: { cap: "each" } });
      const unknown = await dashboard("POST", `/events/${event}/entries/999999999/remove`, {
        reason: "x",
      });
      expect(unknown.statusCode).toBe(404);
      for (const entry of ["abc", "12x", "x12", "012"]) {
        const bad = await dashboard("POST", `/events/${event}/entries/${entry}/remove`, {
          reason: "x",
        });
        expect(bad.statusCode).toBe(400);
      }
    });

    it("pages the report with a cursor", async () => {
      const event = await newEvent();
      const sara = await newPlayer(event);
      for (let index = 0; index < 4; index += 1) {
        await dashboard("POST", `/events/${event}/players/${sara.enrollment}/awards`, {
          points: 1,
          reason: "x",
        });
      }
      const first = (await dashboard("GET", `/events/${event}/awards?limit=3`)).json<{
        awards: Row[];
        nextCursor: string;
      }>();
      expect(first.awards).toHaveLength(3);
      const second = (
        await dashboard(
          "GET",
          `/events/${event}/awards?limit=3&cursor=${encodeURIComponent(first.nextCursor)}`,
        )
      ).json<{ awards: Row[]; nextCursor: string | null }>();
      expect(second).toMatchObject({ nextCursor: null });
      expect(second.awards).toHaveLength(1);
      expect(second.awards[0]?.["id"]).not.toBe(first.awards[2]?.["id"]);
      expect((await dashboard("GET", `/events/${event}/awards?cursor=junk`)).statusCode).toBe(400);
      const cursor = (id: string) =>
        dashboard(
          "GET",
          `/events/${event}/awards?cursor=${encodeURIComponent(encodeCursor({ id }))}`,
        );
      expect((await cursor("123456789012")).statusCode).toBe(200);
      for (const id of ["12x", "x12", "012"]) {
        expect((await cursor(id)).statusCode).toBe(400);
      }
    });

    it("lets the owner set the caps and refuses an editor or a bad pair", async () => {
      const event = await newEvent();
      const saved = await dashboard("PUT", `/events/${event}/award-caps`, { each: 50, day: 400 });
      expect(saved.json()).toEqual({ each: 50, day: 400 });
      const equal = await dashboard("PUT", `/events/${event}/award-caps`, { each: 60, day: 60 });
      expect(equal.json()).toEqual({ each: 60, day: 60 });
      const editor = await dashboard(
        "PUT",
        `/events/${event}/award-caps`,
        { each: 1, day: 1 },
        editorCookie,
      );
      expect([editor.statusCode, editor.json<Row>()["code"]]).toEqual([403, "owner_only"]);
      expect(
        (await dashboard("PUT", `/events/${event}/award-caps`, { each: 50, day: 40 })).statusCode,
      ).toBe(400);
    });

    it("previews and awards a list, and a quest's completers", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, 10);
      const sara = await newPlayer(event, "+966500000302");
      const omar = await newPlayer(event);
      const banned = await newPlayer(event);
      await owner("UPDATE enrollment SET status = 'banned' WHERE id = $1", [banned.enrollment]);
      const preview = await dashboard("POST", `/events/${event}/bulk-awards/preview`, {
        lines: `0500000302\n@${omar.username}, ${banned.username}\n\nghost_user`,
      });
      expect(preview.json()).toEqual({
        matched: expect.arrayContaining([
          { enrollmentId: sara.enrollment, username: sara.username },
          { enrollmentId: omar.enrollment, username: omar.username },
        ]),
        inactive: [banned.username],
        notFound: ["ghost_user"],
        count: 2,
      });
      const done = await dashboard(
        "POST",
        `/events/${event}/bulk-awards`,
        {
          enrollmentIds: [sara.enrollment, omar.enrollment, banned.enrollment],
          points: 50,
          reason: "Code failed",
        },
        editorCookie,
      );
      expect(done.statusCode).toBe(201);
      expect(done.json()).toMatchObject({ awarded: 2, skipped: 1, replayed: false });

      await dashboard("POST", `/events/${event}/players/${sara.enrollment}/awards`, {
        questId: quest,
        reason: "x",
      });
      const count = await dashboard("POST", `/events/${event}/bulk-awards/preview`, {
        questId: quest,
      });
      expect(count.json()).toEqual({ count: 1 });
      const byQuest = await dashboard("POST", `/events/${event}/bulk-awards`, {
        questId: quest,
        points: 5,
        reason: "Bonus",
      });
      expect(byQuest.json()).toMatchObject({ awarded: 1, skipped: 0 });
    });

    it("previews and awards a session's attendees, and refuses two targets or a stranger's session (T-505b)", async () => {
      const event = await newEvent();
      const sara = await newPlayer(event);
      const [session] = await owner<{ id: string }>(
        `INSERT INTO event_session (organizer_id, event_id, kind, title_en, starts_at, ends_at, access, created_by)
         SELECT organizer_id, id, 'talk', 'Keynote', now(), now() + interval '1 hour', 'open', $2
         FROM event WHERE id = $1 RETURNING id`,
        [event, randomUUID()],
      );
      await owner(
        `INSERT INTO session_attendance (organizer_id, event_id, session_id, enrollment_id, player_id, operator_id, walk_in)
         SELECT n.organizer_id, n.event_id, $2, n.id, n.player_id, n.player_id, false FROM enrollment n WHERE n.id = $1`,
        [sara.enrollment, session?.id],
      );
      const preview = await dashboard("POST", `/events/${event}/bulk-awards/preview`, {
        sessionId: session?.id,
      });
      expect(preview.json()).toEqual({ count: 1, earlier: 0 });
      const done = await dashboard("POST", `/events/${event}/bulk-awards`, {
        sessionId: session?.id,
        points: 5,
        reason: "Thanks for coming",
      });
      expect([done.statusCode, done.json<Row>()["awarded"]]).toEqual([201, 1]);
      const both = await dashboard("POST", `/events/${event}/bulk-awards`, {
        sessionId: session?.id,
        questId: randomUUID(),
        points: 5,
        reason: "x",
      });
      expect(both.statusCode).toBe(400);
      const stranger = await dashboard("POST", `/events/${event}/bulk-awards/preview`, {
        sessionId: randomUUID(),
      });
      expect(stranger.statusCode).toBe(404);
    });

    it("refuses a list over 2000 lines and an editor's bulk over the per-award cap", async () => {
      const event = await newEvent();
      const lines = Array.from({ length: 2001 }, (_, index) => `user_${index}`).join("\n");
      const tooLong = await dashboard("POST", `/events/${event}/bulk-awards/preview`, { lines });
      expect([tooLong.statusCode, tooLong.json<Row>()["code"]]).toEqual([400, "too_many_lines"]);
      const sara = await newPlayer(event);
      const over = await dashboard(
        "POST",
        `/events/${event}/bulk-awards`,
        { enrollmentIds: [sara.enrollment], points: 101, reason: "x" },
        editorCookie,
      );
      expect(over.json()).toMatchObject({ code: "over_cap" });
    });
  });
});
