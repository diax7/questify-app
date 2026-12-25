import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  previewBodies,
  previewRefusalOf,
  readBranding,
  readEventLayout,
  readEventTerms,
  readEventTexts,
  type PreviewTeam,
} from "@questify/shared";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { pushFixture, type PushFixture } from "#test/support/push";
import { TEST_DATABASE_URL } from "#test/support/test-db";

const both = (en: string) => ({ en, ar: `${en} ع` });
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
/** The same moment as a team types it, on the clock of the event's city (Riyadh keeps one time all year). */
const onTheClockIn = (hours: number) => inHours(hours + 3).slice(0, 16);
const keys = (value: unknown) => Object.keys(value as object).toSorted();

/** An answer as it travels, with every moment in one spelling: the database writes `+00:00` where JavaScript writes `Z`. */
const travelled = (body: unknown): unknown =>
  JSON.parse(JSON.stringify(body), (_key, value: unknown) =>
    typeof value === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+\+00:00$/.test(value)
      ? new Date(value).toISOString()
      : value,
  );

/** A page without the server's clock, which has gone on since the preview was made. */
const still = (page: unknown): unknown => ({ ...(page as object), serverNow: null });

/** One quest of each kind that carries something of its own, in three categories with every kind of gate. */
const CATEGORIES = [
  {
    category: { name: both("Gate"), completionBonus: 25 },
    quests: [
      { type: "scan_qr", points: 10, verification: ["quest_qr"], placeName: both("Hall 2") },
      { type: "enter_code", points: 20, config: { code: "HIDDEN1", hint: both("HIDDEN2") } },
      {
        type: "quiz",
        points: 5,
        minutes: 3,
        difficulty: "easy",
        tip: both("Read twice"),
        config: {
          questions: ["a", "b"].map((id) => ({
            id,
            text: both("HIDDEN3"),
            choices: [
              { id: "x", text: both("HIDDEN4") },
              { id: "y", text: both("HIDDEN5") },
            ],
            right: "x",
          })),
          timerSeconds: 30,
        },
      },
      {
        type: "vote",
        points: 5,
        config: { options: ["a", "b"].map((id) => ({ id, text: both(`Option ${id}`) })) },
      },
      {
        type: "survey",
        points: 5,
        config: {
          questions: [
            {
              id: "a",
              kind: "choice",
              text: { en: "How was it?" },
              choices: ["x", "y"].map((id) => ({ id, text: both(`Choice ${id}`) })),
            },
            { id: "b", kind: "rating", text: both("Stars"), required: false },
          ],
        },
      },
      {
        type: "share",
        points: 5,
        config: { message: { ar: "تعالوا معنا" }, link: "https://example.com/lantern" },
      },
    ],
  },
  {
    category: { name: both("In order"), orderMode: "in_order" },
    quests: [
      { type: "submission", points: 15, config: { accepts: ["text"] }, opensAt: onTheClockIn(2) },
      { type: "passport", points: 40, config: { needed: 1 }, steps: [{ name: both("Stamp") }] },
      { type: "meet", points: 5, config: { dailyCap: 3 }, repeatCap: 4, placeName: both("Yard") },
    ],
  },
  {
    category: { name: both("After"), opensAt: onTheClockIn(5) },
    quests: [
      { type: "game", points: 30, config: { game: "tap_rush", level: "easy", attempts: 2 } },
      {
        type: "location",
        points: 8,
        verification: ["quest_qr"],
        place: { lat: 24.7, lng: 46.6, radiusM: 60 },
      },
    ],
  },
] as const;

/**
 * The dashboard's live phone draws an event from the team's own answers (`previewBodies`). This holds that mapping to the
 * server's word: for one event, what a player who has just joined is really told is what the preview says at "First visit".
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the preview beside a player's answers", () => {
  let fixture: PushFixture;
  let test: TestApp;
  let owner: string;
  let event: string;
  let player: string;
  let preview: Record<string, unknown>;

  const team = () => `/v1/organizers/${fixture.ids.orgA}/events/${event}`;
  const asOwner = async <T>(
    method: "GET" | "POST" | "PUT" | "PATCH",
    path: string,
    payload?: object,
  ) => {
    const answer = await test.app.inject({
      method,
      url: `${team()}${path}`,
      headers: withSession(owner, method === "GET" ? {} : { "idempotency-key": randomUUID() }),
      ...(payload === undefined ? {} : { payload }),
    });
    expect(answer.statusCode, `${method} ${path}: ${answer.body}`).toBeLessThan(300);
    return answer.json<T>();
  };
  const askedByPlayer = async (path: string) => {
    const headers = { authorization: `Bearer ${player}` };
    const answer = await test.app.inject({ method: "GET", url: path, headers });
    return { status: answer.statusCode, body: answer.json<Record<string, unknown>>() };
  };
  /** The body a player gets, as the app reads it. */
  const asPlayer = async (path: string) => {
    const { status, body } = await askedByPlayer(path);
    expect(status, `${path}: ${JSON.stringify(body)}`).toBe(200);
    return body;
  };

  const addContent = async () => {
    const made: string[] = [];
    for (const { category, quests } of CATEGORIES) {
      const { category: created } = await asOwner<{ category: { id: string } }>(
        "POST",
        "/categories",
        { name: category.name },
      );
      const { name: _name, ...rules } = category;
      await asOwner("PATCH", `/categories/${created.id}`, rules);
      for (const quest of quests) {
        const { quest: added } = await asOwner<{ quest: { id: string } }>("POST", "/quests", {
          categoryId: created.id,
          title: both(`A ${quest.type}`),
          description: both("What to do"),
          ...quest,
        });
        made.push(added.id);
      }
    }
    await asOwner("POST", "/rewards", {
      kind: "item",
      name: both("Cap"),
      description: both("Wool"),
      price: 60,
      stock: 5,
      section: "merch",
      tags: { new: true, limited: false },
    });
    await asOwner("PUT", "/shop", {
      pickupMinutes: 45,
      daysAfter: 2,
      rules: both("One each"),
      desk: { location: both("Gate 1"), pin: { lat: 24.7, lng: 46.6 }, hours: null },
    });
    await asOwner("POST", "/rank-prizes", {
      kind: "item",
      name: { en: "Cup", ar: null },
      rankFrom: 1,
      rankTo: 3,
    });
    await asOwner("PUT", "/rank-prizes", { rankPrizes: true, rules: { en: "One prize each" } });
    const { id: sponsor } = await asOwner<{ id: string }>("POST", "/sponsors", {
      nameEn: "Oasis",
      nameAr: null,
      tier: "gold",
      booth: "A1",
    });
    await asOwner("PUT", "/sponsor-tags", {
      kind: "quest",
      targetId: made[0],
      sponsorId: sponsor,
    });
    const { id: map } = await asOwner<{ id: string }>("POST", "/maps", {
      nameEn: "Hall",
      nameAr: null,
    });
    await asOwner("POST", `/maps/${map}/pins`, { kind: "quest", questId: made[0], x: 10, y: 20 });
    await asOwner("POST", `/maps/${map}/pins`, {
      kind: "amenity",
      amenity: "prayer",
      x: 30,
      y: 40,
    });
    await asOwner("POST", "/sessions", {
      kind: "talk",
      titleEn: "Opening",
      titleAr: null,
      descriptionEn: null,
      descriptionAr: null,
      placeEn: "Stage",
      placeAr: null,
      speakers: ["Speaker one"],
      startsAt: inHours(0.5),
      endsAt: inHours(0.9),
      access: "registration",
      seats: 20,
      questId: made[0],
    });
  };

  /** What the dashboard reads for the phone, address by address. */
  const readTeam = async (): Promise<PreviewTeam> => {
    const { event: view } = await asOwner<{ event: Record<string, unknown> }>("GET", "");
    const { rewards, shop } = await asOwner<Pick<PreviewTeam, "rewards" | "shop">>(
      "GET",
      "/rewards",
    );
    const { prizes, rules: text } = await asOwner<{
      prizes: PreviewTeam["rankPrizes"];
      rules: NonNullable<PreviewTeam["rules"]>["text"];
    }>("GET", "/rank-prizes");
    const who = await test.app.inject({ url: "/v1/staff/me", headers: withSession(owner) });
    const { memberships } = who.json<{ memberships: readonly { organizerName: string }[] }>();
    return {
      config: await asPlayer("/v1/config"),
      translations: await asPlayer("/v1/translations"),
      event: view as unknown as PreviewTeam["event"],
      ...(await asOwner<Pick<PreviewTeam, "features">>("GET", "/features")),
      ...(await asOwner<Pick<PreviewTeam, "categories">>("GET", "/quests")),
      ...(await asOwner<Pick<PreviewTeam, "sponsors">>("GET", "/sponsors")),
      ...(await asOwner<Pick<PreviewTeam, "maps">>("GET", "/maps")),
      ...(await asOwner<Pick<PreviewTeam, "sessions">>("GET", "/sessions")),
      ...(await asOwner<Pick<PreviewTeam, "streak">>("GET", "/streak")),
      rewards,
      shop,
      rankPrizes: prizes,
      rules: { organizer: memberships[0]?.organizerName ?? "", text },
      look: {
        branding: readBranding(view["branding"]),
        terms: readEventTerms(view["terms"]),
        texts: readEventTexts(view["texts"]),
        layout: readEventLayout(view["layout"]),
      },
      pictures: {},
    };
  };

  beforeAll(async () => {
    fixture = await pushFixture();
    // A quest at a place needs the platform's switch, which waits for the stores' privacy answers (ADR-203).
    await fixture.owner(
      `INSERT INTO platform_setting (key, value) VALUES ('features', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [JSON.stringify({ locationQuests: { enabled: true } })],
    );
    test = await startApp(fixture.db);
    const id = await createStaff(fixture.db.owner, { email: "owner@preview.test" });
    // An organizer has one owner, and the fixture's cannot sign in: this one takes the place.
    await fixture.owner(
      "UPDATE organizer_member SET staff_user_id = $2 WHERE organizer_id = $1 AND role = 'owner'",
      [fixture.ids.orgA, id],
    );
    owner = await signInFully(test, "owner@preview.test");
    event = await fixture.newEvent({ phase: "live" });
    // Filled as a draft, as a team does: a running event asks to confirm every change of a rule.
    await fixture.owner("UPDATE event SET status = 'draft' WHERE id = $1", [event]);
    await addContent();
    await fixture.owner("UPDATE event SET status = 'live' WHERE id = $1", [event]);
    const member = await fixture.newPlayer();
    await fixture.join(event, member);
    player = randomBytes(32).toString("base64url");
    await fixture.owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [member, createHash("sha256").update(player).digest()],
    );
    preview = previewBodies(await readTeam(), "first", new Date()) ?? {};
  }, 120_000);
  afterAll(async () => {
    await test.close();
    await fixture.close();
  });

  const said = (part: string) => preview[`/v1/events/${event}/${part}`];

  it.each([
    "config",
    "quests",
    "shop",
    "sponsors",
    "maps",
    "sessions",
    "rules",
    "activity",
    "submissions/mine",
  ])("says the same as the server about the event's %s", async (part) => {
    const real = await asPlayer(`/v1/events/${event}/${part}`);
    expect(travelled(said(part))).toEqual(travelled(real));
  });

  it("says the same about Home, but for what only a real phone and a real bucket can offer", async () => {
    const real = await asPlayer(`/v1/events/${event}/home`);
    expect(travelled(said("home"))).toEqual(
      travelled({
        ...real,
        event: { ...(real["event"] as object), locationPrompt: false },
        photos: false,
        photoWall: false,
      }),
    );
  });

  it("says the same about what there is to win, which the app reads from the public card", async () => {
    const [address = ""] = Object.keys(preview).filter((path) => path.startsWith("/v1/public/"));
    const { event: card } = preview[address] as { event: Record<"prizes" | "rewards", unknown> };
    expect(card).toMatchObject({ prizes: [{ rankFrom: 1, rankTo: 3 }], rewards: [{ price: 60 }] });
    const { event: real } = await asPlayer(address);
    expect(real).toMatchObject(card);
  });

  it("says the same on the page of every quest that asks for more than the list", async () => {
    const pages = Object.keys(preview).filter((path) => path.startsWith("/v1/quests/"));
    const types = pages.map((path) => path.slice(path.lastIndexOf("/") + 1));
    expect(types.toSorted()).toEqual(["game", "passport", "quiz", "share", "survey", "vote"]);
    for (const page of pages) {
      const real = await asPlayer(page);
      expect(travelled(still(preview[page])), page).toEqual(travelled(still(real)));
    }
  });

  it("answers the rest in the server's own shape", async () => {
    for (const part of ["ranking", "live", "held-prizes", "announcements"]) {
      expect(keys(said(part)), part).toEqual(
        expect.arrayContaining(keys(await asPlayer(`/v1/events/${event}/${part}`))),
      );
    }
    const me = await asPlayer("/v1/me");
    expect(keys(me)).toEqual(expect.arrayContaining(["id", "username", "avatar", "legal"]));
  });

  it("holds none of the team's secrets", () => {
    expect(JSON.stringify(preview)).not.toContain("HIDDEN");
  });

  it("has no answer for what the team switched off, and the server's reason for it", async () => {
    for (const door of ["/ranking", "/features/shop", "/features/maps", "/features/agenda"]) {
      await asOwner("PUT", door, { enabled: false });
    }
    const closed = previewBodies(await readTeam(), "first", new Date()) ?? {};
    for (const part of ["ranking", "shop", "maps", "sessions"]) {
      const path = `/v1/events/${event}/${part}`;
      expect(Object.keys(closed), part).not.toContain(path);
      expect(previewRefusalOf(path), part).toEqual(await askedByPlayer(path));
    }
  });
});
