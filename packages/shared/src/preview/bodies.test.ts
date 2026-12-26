import { describe, expect, it } from "vitest";
import { composeConfig, withLegal } from "#src/config/compose";
import { REGISTRIES } from "#src/config/registry";
import { DEFAULT_TERMS } from "#src/config/terms";
import { NO_EVENT_TEXTS } from "#src/config/texts";
import { parseComposedConfig } from "#src/config/validate";
import { readEventInvitation } from "#src/join/invitation";
import { DEFAULT_LAYOUT } from "#src/layout/layout";
import { memberMapsSchema } from "#src/maps/maps";
import type { OfficialRules } from "#src/results/rules";
import { memberSessionListSchema } from "#src/sessions/sessions";
import { memberSponsorsSchema } from "#src/sponsors/sponsors";
import { previewBodies } from "./bodies";
import { hasScreen, previewRefusalOf } from "./closed";
import { PREVIEW_MISSING, PREVIEW_SCREENS } from "./messages";
import { PREVIEW_STANDINGS, type PreviewStanding } from "./sample";
import type { PreviewShop, PreviewTeam } from "./team";

const NOW = new Date("2026-12-24T09:00:00.000Z");
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const EVENT = uuid(100);
const both = (text: string) => ({ ar: `${text} ع`, en: text });

/** What `GET /v1/config` answers, made with the same code. */
const PLATFORM = JSON.parse(
  JSON.stringify(withLegal(composeConfig(REGISTRIES, {}, undefined), [])),
) as unknown;

const ON = ["ranking", "shop", "maps", "agenda", "flashQuests", "miniGames", "shareQuests"];

const SHOP: PreviewShop = {
  pickupMinutes: 60,
  daysAfter: 2,
  rules: both("One each"),
  spendLowersRank: false,
  reservation: true,
  handoverConfirm: "collect_first",
  desk: { location: both("Gate 1"), pin: null, hours: null },
};

const TEAM: PreviewTeam = {
  config: PLATFORM,
  translations: { ar: {}, en: {} },
  event: {
    id: EVENT,
    joinCode: "LANTERN",
    name: both("Lantern"),
    kind: "physical",
    access: "public",
    venue: both("Hall"),
    venuePin: { lat: 24.7, lng: 46.7 },
    timezone: "Asia/Riyadh",
    startsAt: "2027-01-10T14:00:00.000Z",
    endsAt: "2027-01-12T20:00:00.000Z",
  },
  features: ON.map((key) => ({ key, state: "on" })),
  look: {
    branding: { accent: "lagoon" },
    terms: DEFAULT_TERMS,
    texts: NO_EVENT_TEXTS,
    layout: DEFAULT_LAYOUT,
  },
  categories: [
    {
      id: uuid(1),
      name: both("Start"),
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      completionBonus: 10,
      refresh: "none",
      hidden: false,
      quests: [1, 2, 3, 4].map((n) => ({
        id: uuid(10 + n),
        type: n === 1 ? "enter_code" : "quiz",
        title: both(`Quest ${n}`),
        description: both(`What to do ${n}`),
        points: 50,
        repeatCap: 1,
        opensAt: null,
        closesAt: null,
        visible: true,
        config: {
          code: "SECRET",
          hint: both("SECRET"),
          questions: [{ id: "a", text: both("SECRET"), right: "SECRET" }],
        },
        verification: [],
        place: { lat: 1, lng: 2, radiusM: 50 },
      })),
    },
  ],
  rewards: [
    {
      id: uuid(30),
      kind: "item",
      name: both("Cap"),
      description: both("Wool"),
      price: 120,
      stockLeft: 4,
      perPlayerLimit: 1,
      opensAt: null,
      closesAt: null,
      section: "merch",
      tags: { new: true, limited: false },
      image: uuid(90),
    },
  ],
  shop: SHOP,
  rankPrizes: [{ rankFrom: 1, rankTo: 3, kind: "item", name: { ar: null, en: "Cup" } }],
  streak: { enabled: true, multiDay: true, bonusPoints: 5 },
  sponsors: [
    {
      id: uuid(40),
      nameAr: null,
      nameEn: "Oasis",
      tier: "gold",
      booth: "A1",
      logo: null,
      banner: null,
      tags: [
        { kind: "quest", targetId: uuid(11) },
        { kind: "souvenir", targetId: uuid(12) },
      ],
    },
  ],
  maps: [
    {
      id: uuid(50),
      nameAr: "القاعة",
      nameEn: null,
      position: 0,
      image: null,
      pins: [uuid(11), uuid(99), null].map((questId, index) => ({
        id: uuid(51 + index),
        kind: questId === null ? "amenity" : "quest",
        amenity: questId === null ? "prayer" : null,
        nameAr: null,
        nameEn: null,
        detailsAr: null,
        detailsEn: "By the door",
        x: 100,
        y: 200,
        questId,
      })),
    },
  ],
  sessions: [
    {
      id: uuid(60),
      kind: "talk",
      titleAr: null,
      titleEn: "Opening",
      descriptionAr: null,
      descriptionEn: null,
      placeAr: null,
      placeEn: "Main hall",
      speakers: ["Speaker one"],
      startsAt: "2027-01-11T14:00:00.000Z",
      endsAt: "2027-01-11T15:00:00.000Z",
      access: "registration",
      seats: 20,
      closesAt: null,
      registrationOpen: true,
      walkIns: false,
      reminderMinutes: 15,
      questId: uuid(11),
      points: 0,
      registered: 5,
      attended: 0,
      walkInCount: 0,
      noShows: 0,
    },
  ],
  pictures: {
    [uuid(90)]: { url: "https://media.example/cap.png", expiresAt: "2026-12-24T09:05:00Z" },
  },
};

type Body = Record<string, never>;
const bodies = (standing: PreviewStanding, change: Partial<PreviewTeam> = {}) => {
  const answers = previewBodies({ ...TEAM, ...change }, standing, NOW) ?? {};
  return (part: string): Body | undefined => answers[`/v1/events/${EVENT}/${part}`] as Body;
};

/** The screens the phone can be sent to in an event. */
const screensOf = (change: Partial<PreviewTeam>) => {
  const answers = previewBodies({ ...TEAM, ...change }, "first", NOW) ?? {};
  return PREVIEW_SCREENS.filter((screen) => hasScreen(answers, screen));
};

/** The same value with a field nobody asked for beside every object in it, at every depth. */
function withStrangers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withStrangers);
  if (typeof value !== "object" || value === null) return value;
  const known = Object.entries(value).map(([key, inner]) => [key, withStrangers(inner)] as const);
  return { ...Object.fromEntries(known), operatorNote: "SECRET", codes: ["SECRET"] };
}

describe("the player's answers", () => {
  it("are given for everything an event's screens ask for", () => {
    const answers = previewBodies(TEAM, "halfway", NOW);
    expect(Object.keys(answers ?? {}).sort()).toEqual(
      [
        "/v1/config",
        "/v1/translations",
        "/v1/me",
        "/v1/me/events",
        "/v1/public/events/LANTERN",
        ...[
          "config",
          "home",
          "quests",
          "shop",
          "ranking",
          "live",
          "announcements",
          "held-prizes",
          "sponsors",
          "maps",
          "sessions",
          "activity",
          "submissions/mine",
          `images/${uuid(90)}`,
        ].map((part) => `/v1/events/${EVENT}/${part}`),
        ...[12, 13, 14].map((n) => `/v1/quests/${uuid(n)}/quiz`),
      ].sort(),
    );
  });

  it("give a picture's link at the event's own door, and say so when there is none", () => {
    const { url, expiresAt } = TEAM.pictures[uuid(90)] ?? {};
    const part = bodies("first", { pictures: { ...TEAM.pictures, [uuid(91)]: null } });
    expect(part(`images/${uuid(90)}`)).toEqual({ url, expiresAt });
    expect(part(`images/${uuid(91)}`)).toBeNull();
    expect(part(`images/${uuid(92)}`)).toBeUndefined();
  });

  it("have a recap only once the event is over, as on the server", () => {
    const over = PREVIEW_STANDINGS.filter((standing) => bodies(standing)("recap") !== undefined);
    expect(over).toEqual(["after"]);
  });

  it("never hold a secret of the team's, at any depth and at any standing", () => {
    const { config, translations, ...own } = TEAM;
    const team = { config, translations, ...(withStrangers(own) as object) } as PreviewTeam;
    for (const standing of PREVIEW_STANDINGS) {
      const answers = previewBodies(team, standing, NOW);
      expect(answers).toBeDefined();
      expect(JSON.stringify(answers)).not.toContain("SECRET");
    }
  });

  it("are what the shared readers of the app take", () => {
    const part = bodies("halfway");
    expect(memberMapsSchema.safeParse(part("maps")).success).toBe(true);
    expect(memberSessionListSchema.safeParse(part("sessions")).success).toBe(true);
    expect(memberSponsorsSchema.safeParse(part("sponsors")).success).toBe(true);
    expect(parseComposedConfig(part("config")).ok).toBe(true);
  });

  it("cannot be made without the platform's own configuration", () => {
    expect(previewBodies({ ...TEAM, config: null }, "first", NOW)).toBeUndefined();
  });
});

describe("the event's configuration on the phone", () => {
  it("is the platform's with the event's switches and the unsaved look over it", () => {
    const part = bodies("first", {
      features: [
        { key: "shop", state: "off" },
        { key: "maps", state: "locked" },
        { key: "ranking", state: "on" },
      ],
      look: { ...TEAM.look, texts: { ar: {}, en: { "nav.rewards": "Souk" } } },
    });
    const read = parseComposedConfig(part("config"));
    const config = read.ok ? read.config : undefined;
    expect(config?.branding.accent).toBe("lagoon");
    expect(config?.texts.en).toEqual({ "nav.rewards": "Souk" });
    expect(config?.features["shop"]?.enabled).toBe(false);
    expect(config?.features["maps"]?.enabled).toBe(false);
    expect(config?.features["ranking"]?.enabled).toBe(true);
  });

  it("closes the screens of the features that are off, and no other", () => {
    const off = { features: [], config: allOff() };
    const part = bodies("first", off);
    for (const closed of ["shop", "held-prizes", "ranking", "maps", "sessions"]) {
      expect(part(closed), closed).toBeUndefined();
    }
    expect(part("home")).toMatchObject({ rankingOn: false, goal: null, shopWindow: null });
    expect(screensOf({})).toEqual(PREVIEW_SCREENS);
    expect(screensOf(off)).toEqual(["home", "quests", "info", "page", "sponsor", "profile"]);
  });

  it("has the server's reason for a read that is closed, and none for one that is not there", () => {
    const event = `/v1/events/${EVENT}`;
    const hidden = { status: 404, body: { code: "ranking_off" } };
    expect(previewRefusalOf(`${event}/ranking`)).toMatchObject(hidden);
    for (const part of ["shop", "maps", "sessions"]) {
      const off = { status: 403, body: { code: "feature_off" } };
      expect(previewRefusalOf(`${event}/${part}`), part).toMatchObject(off);
    }
    for (const path of [`${event}/recap`, `${event}/constructor`, "/v1/me"]) {
      expect(previewRefusalOf(path), path).toBe(PREVIEW_MISSING);
    }
  });
});

/** The platform's configuration with every feature off. */
function allOff(): unknown {
  const read = parseComposedConfig(PLATFORM);
  if (!read.ok) throw new Error("the platform's configuration does not read");
  const { features } = read.config;
  const off = Object.entries(features).map(([key, value]) => [key, { ...value, enabled: false }]);
  return { ...read.config, features: Object.fromEntries(off) as unknown };
}

describe("Home on the phone", () => {
  it("stands where the organizer looks from", () => {
    expect(bodies("before")("home")).toMatchObject({
      event: { statusNow: "scheduled", startsAt: TEAM.event.startsAt },
      standing: { status: "active", score: 0, questsDone: 0, questsTotal: 4 },
      upNext: null,
      finale: null,
    });
    expect(bodies("halfway")("home")).toMatchObject({
      event: { statusNow: "live" },
      standing: { score: 100, balance: 100, questsDone: 2 },
      upNext: { questId: uuid(13), quizMaxPoints: 50, submission: null },
      goal: { rewardId: uuid(30), left: 20, image: uuid(90) },
      shopWindow: { state: "open" },
      streak: { days: 2, playedToday: true, bonusPoints: 5 },
    });
    expect(bodies("done")("home")).toMatchObject({
      standing: { score: 210, questsDone: 4 },
      upNext: null,
      goal: null,
    });
  });

  it("counts from the moment it shows: an event of next month ends in days, not in weeks", () => {
    const { startsAt, endsAt } = TEAM.event;
    const timeAt = (standing: PreviewStanding) => {
      const live = previewBodies(TEAM, standing, NOW)?.[`/v1/events/${EVENT}/live`];
      return (live as Readonly<{ serverNow: string }>).serverNow;
    };
    expect(timeAt("before")).toBe(NOW.toISOString());
    expect(timeAt("first")).toBe(startsAt);
    expect(Date.parse(timeAt("halfway"))).toBe((Date.parse(startsAt) + Date.parse(endsAt)) / 2);
    expect(timeAt("after")).toBe(endsAt);
  });

  it("gives the list of quests the same times as Home", () => {
    for (const standing of ["before", "halfway", "after"] as const) {
      const part = bodies(standing);
      const { event } = part("home") as unknown as { event: Record<string, unknown> };
      const { statusNow, timezone, startsAt, endsAt } = event;
      expect(part("quests")).toMatchObject({
        event: { statusNow, timezone, rehearsal: false, startsAt, endsAt },
      });
      expect([startsAt, endsAt]).not.toContain(undefined);
    }
  });

  it("says of the next prize what its shop would say: nothing, or why it cannot be reserved yet", () => {
    const [cap] = TEAM.rewards;
    if (cap === undefined) throw new Error("the event has no prize");
    const goal = (change: Partial<PreviewShop> = {}, opensAt: string | null = null) =>
      (
        bodies("halfway", { shop: { ...SHOP, ...change }, rewards: [{ ...cap, opensAt }] })(
          "home",
        ) as unknown as { goal: object }
      ).goal;
    const later = "2027-01-12T10:00:00.000Z";
    const over = [{ opensAt: "2026-12-01T09:00:00Z", closesAt: "2026-12-01T10:00:00Z" }];
    expect(goal()).toMatchObject({ shut: null, opensAt: null });
    expect(goal({}, later)).toMatchObject({ shut: "not_yet", opensAt: later });
    expect(goal({ reservation: false })).toMatchObject({ shut: "at_desk" });
    expect(goal({ desk: { ...SHOP.desk, hours: over } })).toMatchObject({ shut: "desk_finished" });
    expect(bodies("before")("home")).toMatchObject({ goal: { shut: "shop_closed" } });
  });

  it("calls out the same place as the ranking once the event is over", () => {
    const home = bodies("after")("home") as unknown as { finale: { place: number | null } };
    const ranking = bodies("after")("ranking") as unknown as { me: { rank: number } };
    expect(home.finale.place).toBe(ranking.me.rank <= 3 ? ranking.me.rank : null);
  });

  it("shows no streak on an event of one day, or while its team keeps it off", () => {
    const streak = { enabled: true, multiDay: false, bonusPoints: null };
    expect(bodies("halfway", { streak })("home")).toMatchObject({ streak: null });
    expect(
      bodies("halfway", { streak: { ...streak, enabled: false, multiDay: true } })("home"),
    ).toMatchObject({ streak: null });
    expect(bodies("halfway", { streak: null })("home")).toMatchObject({ streak: null });
  });
});

describe("what there is to win, before the event starts", () => {
  const winnings = (change: Partial<PreviewTeam> = {}) => {
    const answers = previewBodies({ ...TEAM, ...change }, "before", NOW) ?? {};
    const card = answers["/v1/public/events/LANTERN"] as { event: unknown };
    const { prizes, rewards } = readEventInvitation(card.event);
    return { prizes, rewards };
  };
  const [cap] = TEAM.rewards;
  if (cap === undefined) throw new Error("the event has a reward");
  const listed = { id: uuid(30), name: cap.name, price: 120, section: "merch", image: false };

  it("is on the event's public card as the app reads it, a name in one language standing for both", () => {
    expect(winnings()).toEqual({
      prizes: [{ rankFrom: 1, rankTo: 3, kind: "item", name: { ar: "Cup", en: "Cup" } }],
      rewards: [listed],
    });
  });

  it("names the first six rewards that anyone could take", () => {
    const rewards = Array.from({ length: 9 }, (_, index) => ({
      ...cap,
      id: uuid(200 + index),
      stockLeft: index === 1 ? 0 : 4,
      closesAt: index === 2 ? "2026-12-23T09:00:00.000Z" : null,
    }));
    expect(winnings({ rewards }).rewards.map(({ id }) => id)).toEqual(
      [0, 3, 4, 5, 6, 7].map((index) => uuid(200 + index)),
    );
  });

  it("names no reward of a private event, nor of a shop that is off", () => {
    const event = { ...TEAM.event, access: "private" };
    const features = [{ key: "shop", state: "off" }];
    for (const change of [{ event }, { features }, { shop: null }])
      expect(winnings(change).rewards).toEqual([]);
  });
});

describe("the event's official rules on the phone", () => {
  type Rules = Readonly<{ rules: OfficialRules }>;
  const OWN = both("Be kind");
  const rules = (change: Partial<PreviewTeam>) =>
    bodies("first", change)("rules") as unknown as Rules | undefined;

  it("say who runs the event, what each place wins and what the team wrote itself", () => {
    const { block, text } = rules({ rules: { organizer: "Oasis Nights", text: OWN } })?.rules ?? {};
    expect(text).toEqual(OWN);
    expect(block?.en.join(" ")).toContain("Oasis Nights");
    expect(block?.ar.join(" ")).toContain("Oasis Nights");
    expect(block?.en.join(" ")).toContain("Cup");
  });

  it("are the team's own words alone where the ranking gives no prizes", () => {
    const own = { rankPrizes: [], rules: { organizer: "Oasis Nights", text: OWN } };
    expect(rules(own)?.rules).toEqual({ block: null, text: OWN });
  });

  it("are not there without a prize or a word, nor before it is known who runs the event", () => {
    const none = { organizer: "Oasis Nights", text: { ar: null, en: null } };
    expect(rules({ rankPrizes: [], rules: none })).toBeUndefined();
    expect(rules({})).toBeUndefined();
  });
});

describe("the ranking on the phone", () => {
  type Row = Readonly<{ rank: number; username: string; score?: number; isMe: boolean }>;
  const ranking = (standing: PreviewStanding, change: Partial<PreviewTeam> = {}) =>
    bodies(standing, change)("ranking") as unknown as {
      rows: readonly Row[];
      me: Row | null;
      total: number;
      scores: boolean;
    };

  it("is empty before the event, and the player joins it with their first points", () => {
    expect(ranking("before")).toMatchObject({ rows: [], me: null, total: 0 });
    expect(ranking("first").me).toBeNull();
    expect(ranking("first").rows).toHaveLength(8);
    expect(ranking("done").me?.rank).toBe(1);
  });

  it("runs from the most points to the fewest, each place once", () => {
    const { rows } = ranking("halfway");
    expect(rows.map(({ rank }) => rank)).toEqual(rows.map((_, index) => index + 1));
    const scores = rows.map(({ score }) => score ?? 0);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("sends no score at all to an event that shows places only", () => {
    const looks = {
      ...DEFAULT_LAYOUT.looks,
      ranking: { layout: "podium", scores: "rank_only" },
    } as const;
    const { rows, me, scores } = ranking("halfway", {
      look: { ...TEAM.look, layout: { ...DEFAULT_LAYOUT, looks } },
    });
    expect(scores).toBe(false);
    expect([...rows, me].every((row) => row !== null && !("score" in row))).toBe(true);
  });

  it("has numbers on it before the event has a quest", () => {
    expect(ranking("first", { categories: [] }).rows[0]?.score).toBeGreaterThan(0);
  });
});

/** The shop's answer with a change to what its team set. */
const shopOf = (standing: PreviewStanding, change: Partial<PreviewShop>) => {
  const part = bodies(standing, { shop: { ...SHOP, ...change } });
  const { shop } = part("shop") as unknown as {
    shop: { state: string; closesAt: string; desk: { state: string } };
  };
  return { ...shop, home: part("home") };
};

/** The shop at the event's first moment, 14:00 UTC, with the desk open between two hours of that day. */
const deskOpen = (from: number, to: number) =>
  shopOf("first", {
    desk: {
      ...SHOP.desk,
      hours: [
        { opensAt: `2027-01-10T${from}:00:00.000Z`, closesAt: `2027-01-10T${to}:00:00.000Z` },
      ],
    },
  });

describe("the shop on the phone", () => {
  it("opens with the event and closes the given days after it", () => {
    expect(shopOf("before", {}).state).toBe("not_open");
    expect(shopOf("first", {})).toMatchObject({
      state: "open",
      closesAt: "2027-01-14T20:00:00.000Z",
    });
    expect(shopOf("after", {}).state).toBe("open");
    expect(shopOf("after", { daysAfter: 0 }).state).toBe("closed");
  });

  it("follows the desk's hours", () => {
    expect(deskOpen(13, 18).desk.state).toBe("open");
    expect(deskOpen(13, 18).home).toMatchObject({
      shopWindow: { deskEndsAt: "2027-01-10T18:00:00.000Z" },
    });
    expect(deskOpen(16, 18).desk.state).toBe("closed");
    expect(deskOpen(10, 12).desk.state).toBe("finished");
  });
});

describe("the sponsors, maps and agenda on the phone", () => {
  it("name each thing in both languages and leave out what a player cannot see", () => {
    const part = bodies("first");
    expect(part("sponsors")).toMatchObject({
      sponsors: [{ name: { ar: "Oasis", en: "Oasis" }, booth: "A1" }],
      tags: [{ kind: "quest", targetId: uuid(11), sponsorId: uuid(40) }],
    });
    // The pin on a quest that is not in the list is gone; the prayer room stays.
    expect(part("maps")).toMatchObject({
      maps: [
        {
          name: { ar: "القاعة", en: "القاعة" },
          pins: [
            { kind: "quest", name: both("Quest 1"), quest: { id: uuid(11), state: "open" } },
            { kind: "amenity", name: null, quest: null },
          ],
        },
      ],
    });
    expect(part("sessions")).toMatchObject({
      sessions: [
        { status: "available", seatsLeft: 15, registered: false, quest: { id: uuid(11) } },
      ],
    });
  });

  it("closes a session that has begun, and fills one with no seat left", () => {
    const [session] = TEAM.sessions;
    const status = (standing: PreviewStanding, change: object) =>
      bodies(standing, { sessions: session === undefined ? [] : [{ ...session, ...change }] })(
        "sessions",
      ) as unknown as { sessions: readonly { status: string }[] };
    expect(status("first", { registered: 20 }).sessions[0]?.status).toBe("full");
    expect(status("first", { registrationOpen: false }).sessions[0]?.status).toBe("closed");
    expect(status("after", {}).sessions[0]?.status).toBe("closed");
    expect(status("first", { access: "open" }).sessions[0]?.status).toBe("open");
  });
});
