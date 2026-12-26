import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAYOUT,
  DEFAULT_TERMS,
  NO_EVENT_TEXTS,
  PREVIEW_STANDINGS,
  REGISTRIES,
  composeConfig,
  previewBodies,
  withLegal,
  type PreviewStanding,
  type PreviewTeam,
} from "@questify/shared";
import { createClient } from "#src/api/client.ts";
import { createCookieSession } from "#src/api/cookie-session.ts";
import { createPlayerLoader, type PlayerState } from "#src/auth/player-state.ts";
import { loadEventConfig } from "#src/config/remote.ts";
import { loadTranslations } from "#src/config/translations.ts";
import { fetchActivity } from "#src/event/activity-api.ts";
import { fetchAgenda } from "#src/event/agenda.ts";
import { memberAnnouncementsOf } from "#src/event/announcements.ts";
import { fetchGameSheet } from "#src/event/games.ts";
import { fetchHeldPrizes } from "#src/event/held-prizes.ts";
import { fetchHome, fetchRanking } from "#src/event/home-api.ts";
import { readMyEvents } from "#src/event/launch.ts";
import { fetchMaps } from "#src/event/maps.ts";
import { createImageUrls } from "#src/event/organizer-images.ts";
import { fetchPassport } from "#src/event/passport.ts";
import { fetchQuiz, fetchVote } from "#src/event/plays.ts";
import { fetchLive } from "#src/event/polls.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import { fetchRecap } from "#src/event/recap-api.ts";
import { fetchShop } from "#src/event/shop-api.ts";
import { fetchSponsors } from "#src/event/sponsors.ts";
import { fetchMySubmissions } from "#src/event/submissions.ts";
import { fetchShare, fetchSurvey } from "#src/event/survey-share.ts";
import { fetchWinnings } from "#src/event/what-you-win.ts";
import { previewFetch } from "#src/preview/fetch.ts";
import { createLive } from "#src/preview/live.ts";
import { memoryStorage } from "#src/preview/storage.ts";

const EVENT = "00000000-0000-4000-8000-000000000100";
const QUEST = "00000000-0000-4000-8000-000000000011";
const LOGO = "00000000-0000-4000-8000-000000000090";
const GONE = "00000000-0000-4000-8000-000000000091";
const both = (text: string) => ({ ar: `${text} ع`, en: text });
const always = { opensAt: null, closesAt: null };

const choices = ["a", "b"].map((id) => ({ id, text: both(id) }));
/** The event's quests by their type, each with its own rules. */
const RULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  scan_qr: {},
  quiz: { questions: [{ id: "q", text: both("Which?"), choices, right: "a" }], timerSeconds: 30 },
  passport: { needed: 1 },
  game: { game: "catch", level: "easy", attempts: 2, cooldownMinutes: null },
  submission: { accepts: ["text"] },
  meet: { dailyCap: 3 },
  vote: { options: choices },
  survey: { questions: [{ id: "q", kind: "choice", text: both("How was it?"), choices }] },
  share: { message: both("Come along") },
};
const questId = (type: string): string => {
  const n = Object.keys(RULES).indexOf(type);
  return n === 0 ? QUEST : `00000000-0000-4000-8000-00000000002${n}`;
};

/** An event as its team's dashboard reads it: one of everything a player can open. */
const TEAM: PreviewTeam = {
  config: JSON.parse(
    JSON.stringify(withLegal(composeConfig(REGISTRIES, {}, undefined), [])),
  ) as unknown,
  translations: { ar: {}, en: {} },
  event: {
    id: EVENT,
    joinCode: "LANTERN",
    name: both("Lantern"),
    kind: "physical",
    access: "public",
    venue: both("Hall"),
    venuePin: null,
    timezone: "Asia/Riyadh",
    startsAt: "2027-01-10T14:00:00.000Z",
    endsAt: "2027-01-12T20:00:00.000Z",
  },
  features: ["ranking", "shop", "maps", "agenda", "miniGames", "shareQuests"].map((key) => ({
    key,
    state: "on",
  })),
  look: {
    branding: { accent: "lagoon", logo: LOGO, banner: GONE },
    terms: DEFAULT_TERMS,
    texts: { ...NO_EVENT_TEXTS, en: { "nav.rewards": "Souk" } },
    layout: DEFAULT_LAYOUT,
  },
  categories: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      name: both("Start"),
      orderMode: "in_order",
      opensAt: null,
      unlockAfter: null,
      completionBonus: 10,
      refresh: "none",
      hidden: false,
      quests: Object.entries(RULES).map(([type, config]) => ({
        id: questId(type),
        type,
        title: both(`Quest ${type}`),
        description: both("What to do"),
        points: 50,
        repeatCap: 1,
        ...always,
        visible: true,
        config,
        ...(type === "passport" ? { steps: [{ id: "step", name: both("Gate") }] } : {}),
        verification: type === "scan_qr" ? ["quest_qr"] : [],
        place: null,
        minutes: 5,
        difficulty: "easy" as const,
      })),
    },
  ],
  rewards: [
    {
      id: "00000000-0000-4000-8000-000000000030",
      kind: "item",
      name: both("Cap"),
      description: both("Wool"),
      price: 120,
      stockLeft: 4,
      perPlayerLimit: 1,
      ...always,
      section: "merch",
      tags: { new: true, limited: false },
      image: null,
    },
  ],
  shop: {
    pickupMinutes: 60,
    daysAfter: 2,
    rules: both("One each"),
    spendLowersRank: false,
    reservation: true,
    handoverConfirm: "collect_first",
    desk: { location: both("Gate 1"), pin: null, hours: null },
  },
  rankPrizes: [{ rankFrom: 1, rankTo: 1, kind: "item", name: both("Cup") }],
  streak: { enabled: true, multiDay: true, bonusPoints: 5 },
  sponsors: [
    {
      id: "00000000-0000-4000-8000-000000000040",
      nameAr: null,
      nameEn: "Oasis",
      tier: "gold",
      booth: "A1",
      logo: null,
      banner: null,
      tags: [{ kind: "quest", targetId: QUEST }],
    },
  ],
  maps: [
    {
      id: "00000000-0000-4000-8000-000000000050",
      nameAr: null,
      nameEn: "Hall",
      position: 0,
      image: null,
      pins: [
        {
          id: "00000000-0000-4000-8000-000000000051",
          kind: "quest",
          amenity: null,
          nameAr: null,
          nameEn: null,
          detailsAr: null,
          detailsEn: null,
          x: 100,
          y: 200,
          questId: QUEST,
        },
      ],
    },
  ],
  sessions: [
    {
      id: "00000000-0000-4000-8000-000000000060",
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
      questId: QUEST,
      points: 0,
      registered: 5,
      attended: 0,
      walkInCount: 0,
      noShows: 0,
    },
  ],
  pictures: {
    [LOGO]: { url: "https://media.questify.test/v1/media/logo", expiresAt: "2126-12-24T09:05:00Z" },
    [GONE]: null,
  },
};

const nothing = () => Promise.resolve();

/** The app's own client and browser session, over the preview's answers: the very calls its screens make. */
function phoneAt(standing: PreviewStanding, team = TEAM) {
  const bodies = previewBodies(team, standing, new Date("2026-12-24T09:00:00.000Z")) ?? {};
  const live = createLive();
  live.hear(bodies);
  const client = createClient({
    baseUrl: "https://questify.test",
    deviceId: () => Promise.resolve("preview"),
    language: () => "ar",
    fetchImpl: previewFetch({
      answers: () => Promise.resolve(bodies),
      next: () => Promise.race<never>([]),
      lookingAgain: () => false,
      headers: live.headers,
    }),
  });
  const session = createCookieSession({ client });
  const kept = memoryStorage();
  const store = {
    getItem: (key: string) => Promise.resolve(kept.getItem(key)),
    setItem: (key: string, value: string) => Promise.resolve(kept.setItem(key, value)),
  };
  return { client, session, store };
}

describe.each(PREVIEW_STANDINGS)("the app in a preview, %s", (standing) => {
  const { client, session, store } = phoneAt(standing);

  it("reads every screen of the event", async () => {
    const answers = await Promise.all([
      fetchHome(session, EVENT),
      fetchQuests(session, EVENT),
      fetchRanking(session, EVENT),
      fetchRanking(session, EVENT, "today"),
      fetchShop(session, EVENT),
      fetchHeldPrizes(session, EVENT),
      fetchMaps(session, EVENT),
      fetchAgenda(session, EVENT),
      fetchSponsors(session, EVENT),
      fetchLive(session, EVENT, null),
    ]);
    expect(answers.map(({ kind }) => kind)).toEqual([
      "home",
      "quests",
      "ranking",
      "ranking",
      "shop",
      "held",
      "maps",
      "agenda",
      "sponsors",
      "state",
    ]);
  });

  it("reads the page of every quest that asks for more than the list says", async () => {
    expect(await fetchVote(session, questId("vote"))).toMatchObject({ options: [{}, {}] });
    expect(await fetchSurvey(session, questId("survey"))).toMatchObject({ questions: [{}] });
    expect(await fetchQuiz(session, questId("quiz"))).toMatchObject({ total: 1, current: null });
    expect(await fetchPassport(session, questId("passport"))).toMatchObject({ needed: 1 });
    expect(await fetchGameSheet(session, questId("game"))).toMatchObject({ game: "catch" });
    expect(await fetchShare(session, questId("share"))).toMatchObject({ link: null });
    expect(await fetchMySubmissions(session, EVENT)).toMatchObject({ submissions: [] });
  });

  it("reads the player's own points and, once the event is over, its recap", async () => {
    // "Gone" would send the player out of the event.
    expect((await fetchActivity(session, EVENT, null)).kind).toBe("page");
    if (standing === "after") expect((await fetchRecap(session, EVENT)).kind).toBe("recap");
  });

  it("finds the event in the player's list, and its announcements", async () => {
    const mine = await session.request({ method: "GET", path: "/v1/me/events" });
    expect(readMyEvents(mine.kind === "ok" ? mine.body : null)?.map(({ id }) => id)).toEqual([
      EVENT,
    ]);
    const path = `/v1/events/${EVENT}/announcements`;
    const news = await session.request({ method: "GET", path });
    expect(memberAnnouncementsOf(news.kind === "ok" ? news.body : null)).toHaveLength(
      standing === "before" ? 0 : 1,
    );
  });

  it("knows what there is to win, the ranking's prizes and the shop's rewards", async () => {
    const { prizes, rewards } = (await fetchWinnings(session, "LANTERN")) ?? {};
    expect([prizes, rewards].map((list) => list?.map(({ name }) => name.en))).toEqual([
      ["Cup"],
      ["Cap"],
    ]);
  });

  it("takes the event's look, words and switches", async () => {
    const show = vi.fn();
    await loadEventConfig({ client: session, store }, EVENT, show);
    expect(show).toHaveBeenLastCalledWith(
      expect.objectContaining({
        branding: expect.objectContaining({ accent: "lagoon" }),
        // One language is enough: a name in English is the Arabic players' too.
        texts: { ar: { "nav.rewards": "Souk" }, en: { "nav.rewards": "Souk" } },
      }),
    );
    expect(await loadTranslations({ client, store })).toBeDefined();
  });

  it("shows the organizer's own pictures, and its own art where one cannot be had", async () => {
    const pictures = createImageUrls((request) => session.request(request));
    expect(await pictures.read(EVENT, LOGO)).toMatchObject({
      url: "https://media.questify.test/v1/media/logo",
    });
    expect(await pictures.read(EVENT, GONE)).toBeNull();
  });

  it("is signed in as the sample player, who is asked for nothing", async () => {
    let shown: PlayerState | undefined;
    const loader = createPlayerLoader(session, (state) => (shown = state), {
      clear: nothing,
      claim: nothing,
    });
    await loader.reload();
    expect(shown).toMatchObject({
      status: "signed_in",
      me: { username: "noor", legal: { toAccept: [] }, marketing: { asked: true } },
    });
  });

  it("cannot act: whatever a person presses, nothing happens", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) {
      const path = `/v1/quests/${QUEST}/complete`;
      expect(await session.request({ method, path, body: {} })).toMatchObject({
        kind: "error",
        status: 409,
        code: "preview_only",
        message: { ar: "هذه معاينة فقط", en: "This is only a preview" },
      });
    }
  });
});

describe("the time in a preview", () => {
  it("is the event's own hour, which the app counts with instead of the browser's clock", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T09:00:00.000Z") });
    const read = await fetchLive(phoneAt("first").session, EVENT, null);
    vi.useRealTimers();
    expect(read).toMatchObject({ kind: "state", serverNow: TEAM.event.startsAt });
  });
});

describe("the app in a preview of an event whose features are off", () => {
  // The features' own answers, as the dashboard reads them; the platform has them on.
  const off = ["ranking", "shop", "maps", "agenda"].map((key) => ({ key, state: "off" as const }));
  const { session } = phoneAt("halfway", { ...TEAM, features: off });

  it("reads that they are closed; an event that is gone would send the player out of it", async () => {
    expect(await fetchRanking(session, EVENT)).toEqual({ kind: "off" });
    expect(await fetchShop(session, EVENT)).toEqual({ kind: "network", refused: true });
    expect(await fetchMaps(session, EVENT)).toEqual({ kind: "network" });
    expect(await fetchAgenda(session, EVENT)).toEqual({ kind: "network" });
    expect((await fetchHome(session, EVENT)).kind).toBe("home");
  });
});
