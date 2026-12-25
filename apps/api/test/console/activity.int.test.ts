import { randomUUID } from "node:crypto";
import { adminLogSchema, type AdminLog } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSupport } from "#src/console/doors";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Entry = Readonly<{
  action: string;
  actor?: string;
  actorType?: "admin" | "staff" | "system";
  organizer?: string | null;
  event?: string | null;
  type?: string;
  target?: string | null;
  before?: unknown;
  after?: unknown;
  at?: string;
}>;

/**
 * The Admin log over HTTP (ruling R5, C-08, migration 0220): what Questify's people did, newest first, with its
 * filters and pages. It names admins, so each page read is audited; it never shows the values of a change, a word of
 * the word lists or a reason typed about a player.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("console admin log over HTTP", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let mona = "";
  let nasser = "";
  let cookie = "";

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    ids = await seedTwoTenants(db.owner);
    mona = await createStaff(db.owner, { email: "mona@questify.test", admin: true });
    nasser = await createStaff(db.owner, { email: "nasser@questify.test", admin: true });
    cookie = await signInFully(test, "mona@questify.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const wrote = async (entry: Entry): Promise<string> => {
    const { rows } = await db.owner.query<{ id: string }>(
      `INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                              request_id, at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, gen_random_uuid(), coalesce($10, now())) RETURNING id::text`,
      [
        entry.actorType ?? "admin",
        entry.actorType === "system" ? null : (entry.actor ?? mona),
        entry.organizer ?? null,
        entry.event ?? null,
        entry.action,
        entry.type ?? "organizer",
        entry.target ?? null,
        entry.before === undefined ? null : JSON.stringify(entry.before),
        entry.after === undefined ? null : JSON.stringify(entry.after),
        entry.at ?? null,
      ],
    );
    return rows[0]?.id ?? "";
  };
  const get = (query = "") =>
    test.app.inject({
      method: "GET",
      url: `/v1/admin/activity${query}`,
      headers: withSession(cookie),
    });
  const log = async (query = ""): Promise<AdminLog> => {
    const answer = await get(query);
    expect(answer.statusCode, answer.body).toBe(200);
    return answer.json() as AdminLog;
  };
  const idsOf = async (query: string) => (await log(query)).entries.map((entry) => entry.id);
  const newest = async (query = "") => (await log(query)).entries[0];
  /** What the log shows as the target of an entry about `target`. */
  const shownAs = async (type: string, target: string) => {
    await wrote({ action: "username_word.add", type, target });
    return (await newest())?.target;
  };
  /** The entries the reads of the log left, newest first. */
  const reads = async () =>
    (
      await db.owner.query<{ actor_id: string; organizer_id: string | null; after: unknown }>(
        "SELECT actor_id, organizer_id, after FROM audit_log WHERE action = 'console.activity_read' ORDER BY id DESC",
      )
    ).rows;

  it("answers who, what, on which thing, where and why, and never the values of the change", async () => {
    const id = await wrote({
      action: "event.suspend",
      organizer: ids.orgA,
      event: ids.eventA,
      type: "event",
      target: ids.eventA,
      before: { hidden: "the value before" },
      after: { reason: "The venue closed early", hidden: "the value after" },
    });
    const answer = await get();
    const page = answer.json() as AdminLog;
    expect(page.entries[0]).toEqual({
      id,
      at: expect.stringMatching(/Z$/),
      admin: { id: mona, name: "mona@questify.test" },
      action: "event.suspend",
      target: { type: "event", id: ids.eventA },
      organizer: { id: ids.orgA, name: "Najd Events" },
      event: { id: ids.eventA, name: { ar: null, en: "Tech Fest" } },
      reason: "The venue closed early",
      support: false,
    });
    expect(adminLogSchema.parse(page)).toEqual(page);
    expect(answer.headers["cache-control"]).toContain("no-store");
    expect(answer.body).not.toContain("the value");
    const { rows } = await db.owner.query<{ request_id: string }>(
      "SELECT request_id FROM audit_log WHERE id = $1",
      [id],
    );
    expect(answer.body).not.toContain(rows[0]?.request_id);
  });

  it("holds the work of admins alone, a change made through a support grant included", async () => {
    await wrote({ action: "event.update", actorType: "staff", organizer: ids.orgA });
    await wrote({ action: "event.lifecycle", actorType: "system", organizer: ids.orgA });
    const before = await newest();
    expect(before?.action).not.toMatch(/^event\.(update|lifecycle)$/);
    // A change an admin makes inside the event is stored as staff; the insert's trigger stamps it with the live grant.
    await openSupport(
      test.pool,
      { id: nasser },
      {
        eventId: ids.eventA,
        kind: "edit",
        reason: "The team asked for help",
        requestId: randomUUID(),
      },
    );
    await wrote({
      action: "event.names.update",
      actorType: "staff",
      actor: nasser,
      organizer: ids.orgA,
      event: ids.eventA,
    });
    const [edit, opened] = (await log()).entries;
    expect(edit).toMatchObject({
      action: "event.names.update",
      admin: { id: nasser, name: "nasser@questify.test" },
      support: true,
      reason: null,
    });
    expect(opened).toMatchObject({
      action: "support.opened",
      support: false,
      reason: "The team asked for help",
    });
  });

  it("leaves out what only says an admin looked, except the opening of a player's contact", async () => {
    const views = [
      "console.organizers_read",
      "console.activity_read",
      "console.players_search",
      "marketing.consent_read",
      "support.viewed",
    ];
    const looked: string[] = [];
    for (const action of views) {
      looked.push(await wrote({ action }));
    }
    const contact = await wrote({ action: "console.player_contact_read", type: "player" });
    const answered = await wrote({
      action: "console.ticket_answered",
      type: "ticket",
      target: "7",
    });
    const shown = await idsOf("?limit=100");
    expect(shown.slice(0, 2)).toEqual([answered, contact]);
    expect(shown.filter((id) => looked.includes(id))).toEqual([]);
    expect(await idsOf("?limit=100&views=0")).toEqual(shown);
    expect(await idsOf("?limit=100&views=1")).toEqual(expect.arrayContaining(looked));
    // Naming a view asks for it.
    expect((await newest("?action=marketing.consent_read"))?.action).toBe("marketing.consent_read");
  });

  it("filters by admin, organizer, event, action and whole days in Riyadh", async () => {
    const theirs = await wrote({ action: "organizer.reactivate", actor: nasser });
    const inB = await wrote({ action: "event.limit", organizer: ids.orgB, event: ids.eventB });
    const wholeB = await wrote({ action: "organizer.suspend", organizer: ids.orgB });
    expect(await newest(`?adminId=${nasser}`)).toMatchObject({ id: theirs });
    expect(await idsOf(`?organizerId=${ids.orgB}`)).toEqual([wholeB, inB]);
    expect(await idsOf(`?eventId=${ids.eventB}`)).toEqual([inB]);
    expect(await idsOf(`?action=event.limit&organizerId=${ids.orgB}`)).toEqual([inB]);
    expect(await idsOf(`?organizerId=${ids.orgB}&adminId=${nasser}`)).toEqual([]);

    // 10 March in Riyadh runs from 21:00 UTC on the 9th to 21:00 UTC on the 10th.
    const org = { action: "organizer.suspend", organizer: ids.orgB } as const;
    await wrote({ ...org, at: "2026-03-09T20:59:59Z" });
    const first = await wrote({ ...org, at: "2026-03-09T21:00:00Z" });
    const last = await wrote({ ...org, at: "2026-03-10T20:59:59Z" });
    await wrote({ ...org, at: "2026-03-10T21:00:00Z" });
    expect(await idsOf(`?from=2026-03-10&to=2026-03-10`)).toEqual([last, first]);
    expect(await idsOf(`?to=2026-03-09`)).toHaveLength(1);
    expect(await idsOf(`?from=2026-03-11&to=2026-03-11`)).toHaveLength(1);
  });

  it("pages by the last entry's id, without a repeat or a gap", async () => {
    for (let i = 0; i < 6; i += 1) {
      await wrote({ action: "legal.publish", type: "legal_document", target: "terms" });
    }
    const all = await idsOf("?limit=100");
    const seen: string[] = [];
    let cursor: string | null = "";
    for (let page = 0; cursor !== null && page < 100; page += 1) {
      const next: AdminLog = await log(`?limit=4${cursor === "" ? "" : `&cursor=${cursor}`}`);
      expect(next.entries.length).toBeLessThanOrEqual(4);
      seen.push(...next.entries.map((entry) => entry.id));
      cursor = next.next;
    }
    expect(seen).toEqual(all);
    // A page that ends exactly at the last entry says so.
    expect((await log(`?limit=${all.length}`)).next).toBeNull();
    expect((await log(`?limit=${all.length - 1}`)).next).toBe(all.at(-2));
    expect((await log()).entries).toHaveLength(Math.min(25, all.length));
  });

  it("shows no word of the word lists, and the ids that are keys of our own", async () => {
    expect(await shownAs("username_word", "ugly")).toEqual({ type: "username_word", id: null });
    expect(await shownAs("full_name_allow", "منى")).toEqual({ type: "full_name_allow", id: null });
    expect(await shownAs("legal_document", "terms")).toEqual({
      type: "legal_document",
      id: "terms",
    });
    expect(await shownAs("daily_word", "42")).toEqual({ type: "daily_word", id: "42" });
  });

  it("shows no reason that was typed about a player", async () => {
    const player = { type: "player", target: ids.playerA } as const;
    await wrote({ action: "player.ban", ...player, after: { reason: "Sara Khalid shouted" } });
    expect(await newest()).toMatchObject({ action: "player.ban", reason: null });
    expect((await get()).body).not.toContain("Sara Khalid");
    await wrote({ action: "content.unpublish", type: "quest", after: { reasonCode: "spam" } });
    expect(await newest()).toMatchObject({ action: "content.unpublish", reason: "spam" });
    await wrote({ action: "staff.session.end_all", type: "staff_user", after: { reason: "Lost" } });
    expect(await newest()).toMatchObject({ action: "staff.session.end_all", reason: "Lost" });
  });

  it("writes one entry for each page read, with the filters and nothing that was shown", async () => {
    const before = (await reads()).length;
    await log(`?organizerId=${ids.orgA}&from=2026-03-10&limit=5`);
    const after = await reads();
    expect(after).toHaveLength(before + 1);
    // The organizer is a filter, not what the entry is about: it must not appear in that organizer's own history.
    expect(after[0]).toEqual({
      actor_id: mona,
      organizer_id: null,
      after: { organizerId: ids.orgA, from: "2026-03-10", limit: 5 },
    });
  });

  it("refuses a filter it does not know or cannot read", async () => {
    for (const query of [
      "?adminId=mona",
      "?action=DROP%20TABLE",
      "?action=event",
      "?from=2026-02-30",
      "?from=2026-03-11&to=2026-03-10",
      "?from=0000-01-01",
      "?to=1999-12-31",
      "?views=yes",
      "?cursor=-1",
      "?cursor=99999999999999999999",
      "?limit=0",
      "?limit=101",
      "?email=mona@questify.test",
    ]) {
      expect((await get(query)).statusCode, query).toBe(400);
    }
  });
});
