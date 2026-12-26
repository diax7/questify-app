import { MAP_AMENITIES, MAP_PIN_KINDS, QUEST_TYPES, SESSION_KINDS } from "@questify/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REWARD_KINDS, SECTIONS } from "#src/rewards/builder";
import { startApp, type TestApp } from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";
import { emailedPlayer, staffCaller, type Caller } from "#test/expedition/client";
import { clockAt } from "#test/expedition/clock";
import { PAGES, textGaps, type Page, type Reader } from "#test/expedition/pages";
import { seedWorld, type World } from "#test/expedition/world";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";

const ORIGIN = "https://demo.lantern.test";
/** Every migration, then the whole world. It takes well under a minute alone, and longer beside the other suites. */
const SEED_TIMEOUT = 240_000;
const READERS = Object.keys(PAGES) as Reader[];

type Row = Readonly<Record<string, unknown>>;
type Rows<Key extends string> = Readonly<Record<Key, readonly Row[]>>;

const column = (rows: readonly Row[], key: string): unknown[] => rows.map((row) => row[key]);
/** The different values of a column, in order. */
const kinds = (rows: readonly Row[], key: string): unknown[] =>
  [...new Set(column(rows, key))].toSorted();

it("finds a text that is missing a language or counts in Eastern digits", () => {
  const answer = {
    name: { ar: "", en: "Souk" },
    maps: [{ nameAr: "٣ فوانيس", nameEn: "3 lanterns" }],
  };
  expect(textGaps(answer)).toHaveLength(2);
  expect(textGaps({ name: { ar: "سوق", en: "Souk" }, note: { ar: null, en: "" } })).toEqual([]);
});

/**
 * The demo world of the local preview (`scripts/preview-expedition.mjs`): one seed, then the pages the apps open, read
 * through the API by the people on the preview's guide page.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the demo world", () => {
  let db: TestDatabase;
  let media: MediaFixture;
  let test: TestApp;
  let world: World;
  let people: Readonly<Record<Reader, Caller>>;
  let ids: Readonly<Record<string, string>>;

  beforeAll(async () => {
    [db, media] = await Promise.all([createTestDatabase(), startMediaFixture()]);
    world = await seedWorld(db, media.store);
    test = await startApp(db, false, { dashboardOrigin: ORIGIN }, { storage: media.store });
    people = {
      noura: await emailedPlayer(test, "noura@lantern.test"),
      fahad: await emailedPlayer(test, "operator@lantern.test"),
      owner: await staffCaller(test, "owner@lantern.test", ORIGIN),
      admin: await staffCaller(test, "admin@lantern.test", ORIGIN),
    };
    const { trail, events } = world;
    ids = {
      najd: trail.orgId,
      trail: trail.eventId,
      stars: events.past.stars.eventId,
      oldTown: events.coming.oldTown.eventId,
      tune: trail.quests.tune,
      survey: trail.quests.survey,
      nouraId: (await people.noura<{ id: string }>("GET", "/v1/me")).id,
    };
  }, SEED_TIMEOUT);

  afterAll(async () => {
    await test.close();
    await media.close();
    await db.close();
  });

  const address = (url: string) =>
    url.replaceAll(/:([a-z]\w*)/gi, (_, key: string) => {
      const id = ids[key];
      if (id === undefined) throw new Error(`No id is kept for :${key}`);
      return id;
    });

  const read = <T>(reader: Reader, url: string): Promise<T> =>
    people[reader]<T>("GET", address(url));
  const TEAM = "/v1/organizers/:najd/events/:trail";

  describe.each(READERS)("the pages %s opens", (reader) => {
    it.each<Page>(PAGES[reader])("$url", async ({ url, read: lists }) => {
      const answer = await read<unknown>(reader, url);
      expect(lists(answer).map((list) => list.length)).not.toContain(0);
      expect(textGaps(answer)).toEqual([]);
    });
  });

  it("puts Noura in the middle of the event", async () => {
    expect(await read("noura", "/v1/me")).toMatchObject({
      username: "Noura",
      questify: { level: 4 },
      dailyStreak: { days: 4, today: true },
      marketing: { asked: true },
      help: { unread: 1 },
      notifications: { unread: 5 },
    });
    // The person met once counts, though more can be met.
    expect(await read("noura", "/v1/events/:trail/home")).toMatchObject({
      standing: { score: 205, balance: 140, pendingPoints: 30, questsDone: 6 },
    });
    expect(await read("noura", "/v1/events/:trail/ranking")).toMatchObject({
      total: 26,
      me: { rank: 7, score: 205 },
    });
    const { events } = await read<Rows<"events">>("noura", "/v1/me/events");
    expect(column(events, "joinCode")).toEqual([
      "CREW26",
      "RIDDLES",
      "LANTERN",
      "STARS",
      "CORAL",
      "CLOUDS",
    ]);
  });

  it("leaves something waiting for her on every page", async () => {
    const { items } = await read<Rows<"items">>("noura", "/v1/me/notifications");
    expect(items).toHaveLength(8);
    const shop = await read<Rows<"redemptions">>("noura", "/v1/events/:trail/shop");
    expect(column(shop.redemptions, "status")).toEqual(["reserved", "handed_over"]);
    const sent = await read<Rows<"submissions">>("noura", "/v1/events/:trail/submissions/mine");
    expect(sent.submissions).toMatchObject([
      { status: "rejected", reason: expect.stringContaining("falcon") },
      { status: "pending", reason: null },
    ]);
    const { tickets } = await read<Rows<"tickets">>("noura", "/v1/events/:trail/tickets/mine");
    expect(tickets).toMatchObject([
      { status: "open", reply: null },
      { status: "closed", outcome: "answered", unread: true },
    ]);
    const { sessions } = await read<Rows<"sessions">>("noura", "/v1/events/:trail/sessions");
    expect(sessions.filter(({ registered }) => registered)).toHaveLength(1);
    const { achievements } = await read<Rows<"achievements">>("noura", "/v1/me/achievements");
    expect(kinds(achievements, "tier")).toEqual(["bronze", null, "silver"]);
    const { blocks } = await read<Rows<"blocks">>("noura", "/v1/me/blocks");
    expect(column(blocks, "username")).toEqual(["Majed", "Meshal08"]);
  });

  it("ranks a clear leader, ties and a middle, in another order today", async () => {
    const whole = await read<Rows<"rows">>("noura", "/v1/events/:trail/ranking");
    const today = await read<Rows<"rows">>("noura", "/v1/events/:trail/ranking?scope=today");
    const scores = column(whole.rows, "score");
    expect(scores).toHaveLength(10);
    expect(scores[0]).toBeGreaterThan(Number(scores[1]));
    expect(new Set(scores).size).toBeLessThan(scores.length);
    expect(column(today.rows, "username")).not.toEqual(column(whole.rows, "username"));
  });

  it("shows every kind of quest, prize, session and pin in the live event", async () => {
    const { categories } = await read<Rows<"categories">>("owner", `${TEAM}/quests`);
    const quests = categories.flatMap((category) => category["quests"] as Row[]);
    expect(column(categories, "hidden")).toEqual([false, false, false, true]);
    expect(quests).toHaveLength(15);
    expect(kinds(quests, "type")).toEqual(Object.keys(QUEST_TYPES).toSorted());
    const { rewards } = await read<Rows<"rewards">>("owner", `${TEAM}/rewards`);
    expect(rewards).toHaveLength(9);
    expect(kinds(rewards, "kind")).toEqual(REWARD_KINDS.toSorted());
    expect(kinds(rewards, "section")).toEqual(SECTIONS.toSorted());
    expect(column(rewards, "stockLeft")).toContain(0);
    const { sessions } = await read<Rows<"sessions">>("owner", `${TEAM}/sessions`);
    expect(sessions).toHaveLength(14);
    expect(kinds(sessions, "kind")).toEqual(SESSION_KINDS.toSorted());
    const { maps } = await read<Rows<"maps">>("owner", `${TEAM}/maps`);
    const pins = maps.flatMap((map) => map["pins"] as Row[]);
    expect(maps).toHaveLength(2);
    expect(kinds(pins, "kind")).toEqual(MAP_PIN_KINDS.toSorted());
    expect(kinds(pins, "amenity")).toEqual(expect.arrayContaining(MAP_AMENITIES.toSorted()));
  });

  it("wears the pictures its team uploaded, and shows the players' photos", async () => {
    expect(await read("noura", "/v1/events/:trail/config")).toMatchObject({
      branding: { logo: expect.any(String), banner: expect.any(String) },
    });
    const { rewards } = await read<Rows<"rewards">>("noura", "/v1/events/:trail/shop");
    expect(column(rewards, "image")).not.toContain(null);
    const { maps } = await read<Rows<"maps">>("noura", "/v1/events/:trail/maps");
    expect(column(maps, "image")).toEqual([expect.objectContaining({ width: 1600 }), null]);
    const { photos } = await read<Rows<"photos">>("noura", "/v1/events/:trail/photo-wall");
    expect(photos).toHaveLength(5);
  });

  it("gives the organizer's team its work", async () => {
    const { submissions } = await read<Rows<"submissions">>("owner", `${TEAM}/submissions`);
    expect(column(submissions, "status")).toEqual(Array(9).fill("pending"));
    expect(await read("owner", `${TEAM}/tickets`)).toMatchObject({ counts: { open: 3 } });
    const { flags } = await read<Rows<"flags">>("owner", `${TEAM}/flags`);
    expect(column(flags, "status")).toEqual(Array(4).fill("open"));
    expect(kinds(flags, "kind")).toHaveLength(4);
    const { awards } = await read<Rows<"awards">>("owner", `${TEAM}/awards`);
    expect(awards).toHaveLength(2);
    const { changeSets } = await read<Rows<"changeSets">>("owner", `${TEAM}/change-sets`);
    expect(column(changeSets, "status")).toEqual(Array(3).fill("open"));
    const { devices } = await read<Rows<"devices">>("owner", `${TEAM}/devices`);
    expect(kinds(devices, "kind")).toEqual(["kiosk", "screen", "station"]);
    expect(await read("owner", `${TEAM}/finale`)).toMatchObject({
      enabled: true,
      finale: { started: false, goal: { status: "running" } },
    });
    const said = await read<Rows<"announcements">>("owner", `${TEAM}/announcements`);
    expect(column(said.announcements, "status")).toEqual(Array(3).fill("sent"));
    const next = await read<Rows<"announcements">>("owner", `${TEAM}/announcements?pending=true`);
    expect(column(next.announcements, "status")).toEqual(["scheduled"]);
    const { events } = await read<Rows<"events">>("owner", "/v1/organizers/:najd/events");
    expect(events.map(({ joinCode, statusNow }) => `${joinCode} ${statusNow}`)).toEqual([
      "ROSES draft",
      "KITES draft",
      "OLDTOWN scheduled",
      "CREW26 scheduled",
      "LANTERN live",
      "STARS ended",
    ]);
  });

  it("gives the Questify admin theirs", async () => {
    expect(await read("admin", "/v1/admin/overview")).toMatchObject({
      queues: { activation: { count: 2 }, features: { count: 1 }, invitations: { count: 2 } },
    });
    expect(await read("admin", "/v1/admin/reports")).toMatchObject({ total: 3 });
    expect(await read("admin", "/v1/admin/flags")).toMatchObject({ total: 6 });
    expect(await read("admin", "/v1/admin/tickets")).toMatchObject({
      counts: { openDirect: 3, openEscalated: 1 },
    });
    expect(await read("admin", "/v1/admin/numbers")).toMatchObject({
      organizers: { active: 3 },
      events: { draft: 4, scheduled: 5, live: 1, ended: 3 },
      staff: { accounts: 7, admins: 2 },
    });
    const { campaigns } = await read<Rows<"campaigns">>("admin", "/v1/admin/invitation-campaigns");
    expect(kinds(campaigns, "state")).toEqual(["refused", "requested"]);
  });

  it("has two weeks of daily content ahead, and today's word and challenge for Noura", async () => {
    const { date } = clockAt(new Date());
    const url = `/v1/admin/daily?from=${date(0)}&to=${date(13)}`;
    const { status } = await read<{ status: { word: Record<"ar" | "en", Row> } }>("admin", url);
    expect(status.word.ar["coveredDays"]).toBeGreaterThanOrEqual(14);
    expect(status.word.en["coveredDays"]).toBeGreaterThanOrEqual(14);
    expect(await read("noura", "/v1/me/daily")).toMatchObject({
      word: { play: null, languages: ["ar", "en"] },
      challenge: { finished: null },
    });
  });

  it("closes the ended market with its results", async () => {
    expect(await read("noura", "/v1/events/:stars/results")).toMatchObject({ revealed: true });
    expect(await read("noura", "/v1/events/:stars/recap")).toMatchObject({
      rank: { state: "final", value: 8 },
    });
  });

  it("knows only made-up addresses, and nobody's phone number", async () => {
    const { rows } = await db.owner.query<{ address: string }>(
      `SELECT address FROM (
         SELECT email AS address FROM player_contact UNION SELECT phone_e164 FROM player_contact
         UNION SELECT email FROM staff_user UNION SELECT email FROM organizer_invite
         UNION SELECT email FROM operator_invite UNION SELECT email FROM support_contact
         UNION SELECT phone FROM support_contact UNION SELECT whatsapp FROM support_contact) known
       WHERE address NOT LIKE '%@lantern.test'`,
    );
    expect(rows).toEqual([]);
  });

  it("lets a new guest in, who had not joined before", async () => {
    const maha = await emailedPlayer(test, "player@lantern.test");
    expect(await maha("GET", "/v1/me/events")).toEqual({ events: [] });
    const home = address("/v1/events/:trail/home");
    await expect(maha("GET", home)).rejects.toThrow("answered 403");
    type Card = Readonly<{ card: { version: string } }>;
    const { card } = await maha<Card>("GET", "/v1/public/events/LANTERN");
    await maha("POST", "/v1/join", {
      joinCode: "LANTERN",
      cardVersion: card.version,
      via: "code",
    });
    expect(await maha("GET", home)).toMatchObject({ standing: { score: 0, questsDone: 0 } });
  });
});
