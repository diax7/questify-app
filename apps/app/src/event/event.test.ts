import { describe, expect, it } from "vitest";
import { configKeyOf } from "#src/config/remote.ts";
import { countdown, nextBoundary, spanText } from "#src/event/countdown.ts";
import { homeAnswer, rankingAnswer, readHome, readWin } from "#src/event/home-api.ts";
import {
  RECENT_KEY,
  chooseLaunchEvent,
  forget,
  markOpened,
  parseRecent,
  readMyEvents,
  type KeyValueStore,
  type MyEvent,
} from "#src/event/launch.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("spanText", () => {
  it.each([
    [1, "يوم", "1 day"],
    [2, "يومين", "2 days"],
    [3, "3 أيام", "3 days"],
    [10, "10 أيام", "10 days"],
    [11, "11 يومًا", "11 days"],
    [99, "99 يومًا", "99 days"],
    [100, "100 يوم", "100 days"],
    [103, "103 أيام", "103 days"],
    [111, "111 يومًا", "111 days"],
  ])("writes %i days in both languages", (n, ar, en) => {
    expect(spanText(n * DAY, "ar")).toBe(ar);
    expect(spanText(n * DAY, "en")).toBe(en);
  });

  it("takes the largest whole unit, rounded down", () => {
    expect(spanText(DAY - 1, "ar")).toBe("23 ساعة");
    expect(spanText(2 * HOUR + 59 * MINUTE, "ar")).toBe("ساعتين");
    expect(spanText(HOUR, "en")).toBe("1 hour");
    expect(spanText(5 * MINUTE + 59_000, "ar")).toBe("5 دقائق");
    expect(spanText(MINUTE, "ar")).toBe("دقيقة");
    expect(spanText(2 * MINUTE, "ar")).toBe("دقيقتين");
    expect(spanText(42 * MINUTE, "en")).toBe("42 minutes");
  });

  it("has no words for under a minute", () => {
    expect(spanText(59_999, "ar")).toBeNull();
    expect(spanText(0, "en")).toBeNull();
  });
});

const NOW = Date.parse("2026-11-01T12:00:00Z");
const at = (ms: number) => new Date(NOW + ms).toISOString();

describe("countdown", () => {
  it("counts to the start while scheduled and to the end while live", () => {
    const times = { startsAt: at(2 * DAY), endsAt: at(3 * DAY) };
    expect(countdown({ ...times, statusNow: "scheduled" }, NOW, "ar")).toEqual({
      kind: "starts",
      span: "يومين",
    });
    expect(countdown({ ...times, statusNow: "live" }, NOW, "en")).toEqual({
      kind: "ends",
      span: "3 days",
    });
  });

  it("says ended after the end, and nothing for a draft", () => {
    expect(countdown({ statusNow: "ended", startsAt: null, endsAt: null }, NOW, "ar")).toEqual({
      kind: "ended",
    });
    expect(countdown({ statusNow: "archived", startsAt: null, endsAt: null }, NOW, "ar")).toEqual({
      kind: "ended",
    });
    expect(countdown({ statusNow: "draft", startsAt: null, endsAt: null }, NOW, "ar")).toBeNull();
  });

  it("keeps the server's status when the phone's clock is past the boundary", () => {
    expect(
      countdown({ statusNow: "scheduled", startsAt: at(-MINUTE), endsAt: at(DAY) }, NOW, "en"),
    ).toEqual({ kind: "starts", span: null });
  });
});

describe("nextBoundary", () => {
  it("asks again a second after the start while scheduled and after the end while live", () => {
    const times = { startsAt: at(10 * MINUTE), endsAt: at(HOUR) };
    expect(nextBoundary({ ...times, statusNow: "scheduled" }, NOW)).toBe(10 * MINUTE + 1000);
    expect(nextBoundary({ ...times, statusNow: "live" }, NOW)).toBe(HOUR + 1000);
  });

  it("asks soon for a boundary already passed, at most a day ahead, and never after the end", () => {
    expect(nextBoundary({ statusNow: "live", startsAt: at(-DAY), endsAt: at(-1) }, NOW)).toBe(
      30_000,
    );
    expect(nextBoundary({ statusNow: "live", startsAt: null, endsAt: at(30 * DAY) }, NOW)).toBe(
      DAY,
    );
    expect(
      nextBoundary({ statusNow: "ended", startsAt: at(-DAY), endsAt: at(-1) }, NOW),
    ).toBeNull();
    expect(nextBoundary({ statusNow: "draft", startsAt: null, endsAt: null }, NOW)).toBeNull();
  });
});

const event = (id: string, fields: Partial<MyEvent> = {}): MyEvent => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow: "live",
  status: "active",
  ...fields,
});

describe("chooseLaunchEvent", () => {
  it("opens the live event opened most recently on this phone", () => {
    const events = [event("a"), event("b"), event("c")];
    expect(chooseLaunchEvent(events, { a: 10, b: 30, c: 20 })).toBe("b");
  });

  it("puts events never opened here after those, in the list's order", () => {
    expect(chooseLaunchEvent([event("new"), event("old")], { old: 5 })).toBe("old");
    expect(chooseLaunchEvent([event("first"), event("second")], {})).toBe("first");
  });

  it("skips pending memberships and events that are not live", () => {
    const events = [
      event("pending", { status: "pending" }),
      event("declined", { status: "declined" }),
      event("soon", { statusNow: "scheduled" }),
      event("over", { statusNow: "ended" }),
      event("live"),
    ];
    expect(chooseLaunchEvent(events, { pending: 9, declined: 9, soon: 9, over: 9 })).toBe("live");
  });

  it("opens Questify home with nothing live, or for a remembered event no longer listed", () => {
    expect(chooseLaunchEvent([event("soon", { statusNow: "scheduled" })], {})).toBeNull();
    expect(chooseLaunchEvent([], { gone: 99 })).toBeNull();
  });
});

const memoryStore = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
  return { store, data };
};

describe("the recency map", () => {
  it("reads only finite numbers, and nothing from a broken entry", () => {
    expect(parseRecent('{"a": 1, "b": "x", "c": null}')).toEqual({ a: 1 });
    expect(parseRecent("not json")).toEqual({});
    expect(parseRecent("[1, 2]")).toEqual({});
    expect(parseRecent(null)).toEqual({});
  });

  it("marks an event opened and forgets one", async () => {
    const { store, data } = memoryStore({
      [RECENT_KEY]: '{"a": 1}',
      [configKeyOf("a")]: "{}",
      [configKeyOf("b")]: "{}",
    });
    await markOpened(store, "b", 50);
    expect(JSON.parse(data.get(RECENT_KEY) ?? "")).toEqual({ a: 1, b: 50 });
    await forget(store, "a");
    expect(JSON.parse(data.get(RECENT_KEY) ?? "")).toEqual({ b: 50 });
    expect(data.has(configKeyOf("a"))).toBe(false);
    expect(data.has(configKeyOf("b"))).toBe(true);
  });

  it("never fails the screen when the storage does", async () => {
    const broken: KeyValueStore = {
      getItem: () => Promise.reject(new Error("disk")),
      setItem: () => Promise.reject(new Error("disk")),
      removeItem: () => Promise.reject(new Error("disk")),
    };
    await expect(markOpened(broken, "a", 1)).resolves.toBeUndefined();
    await expect(forget(broken, "a")).resolves.toBeUndefined();
  });
});

describe("readMyEvents", () => {
  it("keeps well-formed events and drops the rest", () => {
    const good = {
      id: "e1",
      joinCode: "AB12",
      name: { ar: null, en: "Fest" },
      statusNow: "live",
      status: "active",
    };
    expect(readMyEvents({ events: [good, { ...good, status: "left" }, { id: 3 }] })).toEqual([
      good,
    ]);
    const declined = { ...good, id: "e2", status: "declined" };
    expect(readMyEvents({ events: [declined] })).toEqual([declined]);
    expect(readMyEvents({ events: "nope" })).toBeUndefined();
    expect(readMyEvents(null)).toBeUndefined();
  });

  it("keeps the dates as text or null and drops an event whose date is another shape", () => {
    const dated = {
      id: "e1",
      joinCode: "AB12",
      name: { ar: null, en: "Fest" },
      statusNow: "scheduled",
      status: "active",
      startsAt: "2026-11-01T10:00:00.000Z",
      endsAt: null,
    };
    expect(readMyEvents({ events: [dated, { ...dated, id: "e2", startsAt: 5 }] })).toEqual([dated]);
  });
});

const HOME = {
  event: {
    id: "e1",
    name: { ar: "مهرجان", en: "Fest" },
    venue: { ar: null, en: "Hall 3" },
    startsAt: "2026-11-01T10:00:00.000Z",
    endsAt: "2026-11-02T10:00:00.000Z",
    timezone: "Asia/Riyadh",
    statusNow: "live",
    rehearsal: false,
    locationPrompt: false,
  },
  standing: {
    status: "active",
    score: 25,
    balance: 20,
    pendingPoints: 150,
    questsDone: 1,
    questsTotal: 3,
  },
  upNext: {
    questId: "q1",
    title: { ar: null, en: "Big one" },
    points: 40,
    type: "enter_code",
    placeName: { ar: "البوابة", en: "Gate" },
    minutes: 5,
  },
  shopWindow: null,
  goal: {
    rewardId: "r1",
    name: { ar: "قهوة", en: "Coffee" },
    image: "3df25156-b2b4-4811-b8d7-1ee31976202f",
    price: 50,
    left: 30,
    pinned: false,
    soldOut: false,
    communityLock: null,
    shut: null,
    opensAt: null,
  },
  win: null,
  finale: null,
  rankingOn: true,
  helpUnread: 0,
  streak: null,
  reviewDemo: false,
  photos: false,
  photoWall: false,
};

/** The goal with more of it said. */
const shutBy = (more: object) => readHome({ ...HOME, goal: { ...HOME.goal, ...more } })?.goal;

const ok = (body: unknown) => ({ kind: "ok" as const, status: 200, body, headers: new Headers() });
const error = (status: number, code: string) => ({
  kind: "error" as const,
  status,
  code,
  message: null,
  details: {},
  headers: new Headers(),
});

describe("homeAnswer", () => {
  it("shows a quiz's full value on Up next while supporting older responses", () => {
    const next = { ...HOME.upNext, type: "quiz", points: 20 };
    expect(readHome({ ...HOME, upNext: { ...next, quizMaxPoints: 40 } })?.upNext?.points).toBe(40);
    expect(readHome({ ...HOME, upNext: next })?.upNext?.points).toBe(20);
  });

  it("reads the next quest without a place or a length from an older API, and a goal without a picture", () => {
    const { placeName: _place, minutes: _minutes, ...next } = HOME.upNext;
    const { image: _image, ...goal } = HOME.goal;
    const home = readHome({ ...HOME, upNext: next, goal });
    expect(home?.upNext).toEqual({ ...next, placeName: null, minutes: null });
    expect(home?.goal).toEqual({ ...goal, image: null });
  });

  it("reads an active member's Home, a pending or waitlisted member's, and a declined one's", () => {
    expect(homeAnswer(ok(HOME))).toEqual({ kind: "home", home: HOME });
    const pending = { ...HOME, standing: { status: "pending", waitlisted: false }, upNext: null };
    expect(homeAnswer(ok(pending))).toEqual({ kind: "home", home: pending });
    const listed = { ...HOME, standing: { status: "pending", waitlisted: true }, upNext: null };
    expect(homeAnswer(ok(listed))).toEqual({ kind: "home", home: listed });
    // An older API sends no flag: an ordinary request.
    expect(readHome({ ...HOME, standing: { status: "pending" } })?.standing).toEqual({
      status: "pending",
      waitlisted: false,
    });
    const declined = { ...HOME, standing: { status: "declined" }, upNext: null };
    expect(homeAnswer(ok(declined))).toEqual({ kind: "home", home: declined });
  });

  it("reads pending points as 0 from a server before T-301, or when malformed", () => {
    const older = { ...HOME, standing: { ...HOME.standing, pendingPoints: undefined } };
    expect(readHome(older)?.standing).toMatchObject({ pendingPoints: 0 });
    const odd = { ...HOME, standing: { ...HOME.standing, pendingPoints: -5 } };
    expect(readHome(odd)?.standing).toMatchObject({ pendingPoints: 0 });
  });

  it("reads a rehearsal account's Home, and an older API's Home as an ordinary member's", () => {
    const rehearsal = { ...HOME, event: { ...HOME.event, statusNow: "draft", rehearsal: true } };
    expect(homeAnswer(ok(rehearsal))).toEqual({ kind: "home", home: rehearsal });
    const { rehearsal: _flag, ...older } = HOME.event;
    expect(readHome({ ...HOME, event: older })?.event.rehearsal).toBe(false);
    expect(readHome({ ...HOME, event: { ...HOME.event, rehearsal: "yes" } })).toBeUndefined();
  });

  it("reads the location prompt flag, and an older API's Home as none (T-303b)", () => {
    expect(
      readHome({ ...HOME, event: { ...HOME.event, locationPrompt: true } })?.event.locationPrompt,
    ).toBe(true);
    const { locationPrompt: _prompt, ...older } = HOME.event;
    expect(readHome({ ...HOME, event: older })?.event.locationPrompt).toBe(false);
  });

  it("reads the win, and shows none for an older API or one it cannot read (T-214)", () => {
    const win = {
      rank: 1,
      prize: { kind: "item", name: { ar: "كأس", en: "Cup" } },
      redemptionId: "d9",
      claimUntil: "2030-01-03T10:00:00Z",
    };
    expect(readHome({ ...HOME, win })?.win).toEqual(win);
    const { win: _win, ...older } = HOME;
    expect(readHome(older)?.win).toBeNull();
    expect(readWin({ ...win, rank: "1" })).toBeNull();
    expect(readWin({ ...win, redemptionId: 9 })).toBeNull();
    expect(readWin({ ...win, claimUntil: 5 })).toBeNull();
    expect(readWin({ ...win, prize: null })).toBeNull();
    expect(readWin({ ...win, prize: { kind: 1, name: win.prize.name } })).toBeNull();
    expect(readWin({ ...win, prize: { kind: "item", name: "Cup" } })).toBeNull();
    expect(readWin({ ...win, claimUntil: null })).toEqual({ ...win, claimUntil: null });
  });

  it("reads the finale, and shows none for an older API or one it cannot read (T-307b)", () => {
    expect(readHome({ ...HOME, finale: { place: 3 } })?.finale).toEqual({ place: 3 });
    expect(readHome({ ...HOME, finale: { place: null } })?.finale).toEqual({ place: null });
    const { finale: _finale, ...older } = HOME;
    expect(readHome(older)?.finale).toBeNull();
    expect(readHome({ ...HOME, finale: { place: "1" } })?.finale).toBeNull();
    expect(readHome({ ...HOME, finale: "yes" })?.finale).toBeNull();
  });

  it("reads the goal, and shows none for an older API or a goal it cannot read (T-213)", () => {
    const { goal: _goal, ...older } = HOME;
    expect(readHome(older)?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: null })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, left: "30" } })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, pinned: 1 } })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, soldOut: undefined } })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, name: "Coffee" } })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, rewardId: 7 } })?.goal).toBeNull();
    expect(readHome({ ...HOME, goal: { ...HOME.goal, price: null } })?.goal).toBeNull();
  });

  it("reads the shop window, and none for an older API or one it cannot read (T-410b)", () => {
    const window = {
      state: "open",
      closesAt: "2026-11-04T10:00:00.000Z",
      deskEndsAt: "2026-11-03T18:00:00.000Z",
    };
    expect(readHome({ ...HOME, shopWindow: window })?.shopWindow).toEqual(window);
    const { shopWindow: _window, ...older } = HOME;
    expect(readHome(older)?.shopWindow).toBeNull();
    expect(readHome({ ...HOME, shopWindow: null })?.shopWindow).toBeNull();
    expect(readHome({ ...HOME, shopWindow: { ...window, state: "gone" } })?.shopWindow).toBeNull();
    expect(readHome({ ...HOME, shopWindow: { ...window, closesAt: 5 } })?.shopWindow).toBeNull();
  });

  it("reads what keeps the goal shut, also a reason of a later server, and nothing from an older one", () => {
    const opensAt = "2026-12-26T18:00:00Z";
    expect(shutBy({ shut: "not_yet", opensAt })).toMatchObject({ shut: "not_yet", opensAt });
    expect(shutBy({ shut: "closed_for_prayer" })).toMatchObject({ shut: "closed_for_prayer" });
    expect(shutBy({ shut: undefined, opensAt: undefined })).toMatchObject({
      shut: null,
      opensAt: null,
    });
  });

  it("shows no goal once the shop has closed, whatever an older API sends", () => {
    const closed = { state: "closed", closesAt: "2026-11-04T10:00:00.000Z", deskEndsAt: null };
    const goalReady = { ...HOME.goal, left: 0 };
    expect(readHome({ ...HOME, shopWindow: closed, goal: goalReady })?.goal).toBeNull();
    const open = { ...closed, state: "open" };
    expect(readHome({ ...HOME, shopWindow: open, goal: goalReady })?.goal).toMatchObject({
      left: 0,
    });
    expect(readHome({ ...HOME, shopWindow: null, goal: goalReady })?.goal).toMatchObject({
      left: 0,
    });
  });

  it("reads the event streak, and null while it is off, from an older API or when malformed (T-405b)", () => {
    const streak = { days: 3, playedToday: false, closedToday: true, bonusPoints: 25 };
    expect(readHome({ ...HOME, streak })?.streak).toEqual(streak);
    expect(readHome({ ...HOME, streak: { ...streak, bonusPoints: null } })?.streak).toEqual({
      ...streak,
      bonusPoints: null,
    });
    expect(readHome(HOME)?.streak).toBeNull();
    expect(readHome({ ...HOME, streak: null })?.streak).toBeNull();
    expect(readHome({ ...HOME, streak: { ...streak, days: "3" } })?.streak).toBeNull();
    expect(readHome({ ...HOME, streak: { days: 3 } })?.streak).toBeNull();
  });

  it("reads the help desk's unseen answers, and 0 for an older API or anything else (T-310)", () => {
    expect(readHome({ ...HOME, help: { unread: 2 } })?.helpUnread).toBe(2);
    expect(readHome(HOME)?.helpUnread).toBe(0);
    expect(readHome({ ...HOME, help: { unread: "2" } })?.helpUnread).toBe(0);
    expect(readHome({ ...HOME, help: { unread: -1 } })?.helpUnread).toBe(0);
    expect(readHome({ ...HOME, help: { unread: 1.5 } })?.helpUnread).toBe(0);
    expect(readHome({ ...HOME, help: null })?.helpUnread).toBe(0);
  });

  it("forgets the event only on the server's definite answer", () => {
    expect(homeAnswer(error(403, "not_enrolled"))).toEqual({ kind: "gone" });
    expect(homeAnswer(error(404, "not_found"))).toEqual({ kind: "gone" });
    expect(homeAnswer(error(500, "internal"))).toEqual({ kind: "network" });
    expect(homeAnswer(error(429, "too_many_attempts"))).toEqual({ kind: "network" });
    expect(homeAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(homeAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
  });

  it("treats an answer of another shape as a failure to load", () => {
    expect(homeAnswer(ok({ ...HOME, rankingOn: "yes" }))).toEqual({ kind: "network" });
    expect(homeAnswer(ok({ ...HOME, standing: { status: "active", score: "25" } }))).toEqual({
      kind: "network",
    });
    expect(homeAnswer(ok({ ...HOME, upNext: { questId: "q1" } }))).toEqual({ kind: "network" });
    expect(readHome({ ...HOME, event: { ...HOME.event, startsAt: 5 } })).toBeUndefined();
    expect(readHome("nope")).toBeUndefined();
  });
});

describe("rankingAnswer", () => {
  const ranking = {
    rows: [{ rank: 1, username: "sara", avatar: "fox", score: 90, isMe: false }],
    me: { rank: 4, username: "me", avatar: "owl", score: 20 },
    total: 12,
  };

  it("reads an avatar this app does not know, and refuses one that is not a string", () => {
    const newer = { ...ranking, rows: [{ ...ranking.rows[0], avatar: "dragon" }] };
    expect(rankingAnswer(ok(newer))).toMatchObject({ kind: "ranking" });
    expect(rankingAnswer(ok({ ...ranking, rows: [{ ...ranking.rows[0], avatar: 3 }] }))).toEqual({
      kind: "network",
    });
    const { avatar: _avatar, ...noAvatar } = ranking.me;
    expect(rankingAnswer(ok({ ...ranking, me: noAvatar }))).toEqual({ kind: "network" });
  });

  it("reads the ranking, with or without the player's own place", () => {
    expect(rankingAnswer(ok(ranking))).toMatchObject({ kind: "ranking", ranking: { total: 12 } });
    expect(rankingAnswer(ok({ ...ranking, me: null }))).toMatchObject({ kind: "ranking" });
  });

  it("reads a blocked player's row as hidden: its place and score, nothing of the player (T-705)", () => {
    const hidden = {
      ...ranking,
      rows: [
        {
          rank: 1,
          username: null,
          avatar: null,
          equipment: null,
          score: 90,
          isMe: false,
          hidden: true,
        },
      ],
    };
    expect(rankingAnswer(ok(hidden))).toMatchObject({
      kind: "ranking",
      ranking: {
        rows: [{ rank: 1, username: "", avatar: "", score: 90, isMe: false, hidden: true }],
      },
    });
    const unnamed = {
      ...ranking,
      rows: [{ rank: 1, username: null, avatar: null, score: 90, isMe: false }],
    };
    expect(rankingAnswer(ok(unnamed))).toEqual({ kind: "network" });
  });

  it("reads whether today's ranking is offered (an older server's answer has none)", () => {
    expect(rankingAnswer(ok({ ...ranking, today: true }))).toMatchObject({
      ranking: { today: true },
    });
    expect(rankingAnswer(ok(ranking))).toMatchObject({ ranking: { today: false } });
    expect(rankingAnswer(ok({ ...ranking, today: "yes" }))).toMatchObject({
      ranking: { today: false },
    });
    expect(rankingAnswer(error(404, "today_ranking_off"))).toEqual({ kind: "today_off" });
  });

  it("reads a ranking that shows places only: no score is kept, whatever the answer holds", () => {
    const placesOnly = {
      rows: [{ rank: 1, username: "sara", avatar: "fox", isMe: false }],
      me: { rank: 4, username: "me", avatar: "owl" },
      total: 12,
      scores: false,
    };
    expect(rankingAnswer(ok(placesOnly))).toMatchObject({
      kind: "ranking",
      ranking: { scores: false, rows: [{ score: null }], me: { score: null } },
    });
    const stubborn = { ...placesOnly, rows: [{ ...placesOnly.rows[0], score: 90 }] };
    const kept = rankingAnswer(ok({ ...stubborn, me: { ...placesOnly.me, score: 20 } }));
    expect(kept).toMatchObject({
      ranking: { rows: [{ score: null }], me: { score: null }, scores: false },
    });
    expect(rankingAnswer(ok({ ...ranking, scores: true }))).toMatchObject({
      ranking: { rows: [{ score: 90 }], me: { score: 20 }, scores: true },
    });
    expect(rankingAnswer(ok(ranking))).toMatchObject({ ranking: { scores: true } });
    const wrong = { ...placesOnly, rows: [{ ...placesOnly.rows[0], score: "90" }] };
    expect(rankingAnswer(ok(wrong))).toEqual({ kind: "network" });
  });

  it("reads the full names the server sent and how the event names players; none from an older server (T-615)", () => {
    const named = {
      ...ranking,
      names: "both",
      rows: [
        { ...ranking.rows[0], fullName: "Sara Ahmed" },
        { ...ranking.rows[0], fullName: 7 },
      ],
      me: { ...ranking.me, fullName: "Me Myself" },
    };
    expect(rankingAnswer(ok(named))).toMatchObject({
      ranking: {
        names: "both",
        rows: [{ fullName: "Sara Ahmed" }, { fullName: null }],
        me: { fullName: "Me Myself" },
      },
    });
    expect(rankingAnswer(ok(ranking))).toMatchObject({
      ranking: { names: "username", rows: [{ fullName: null }], me: { fullName: null } },
    });
    expect(rankingAnswer(ok({ ...ranking, names: "everything" }))).toMatchObject({
      ranking: { names: "username" },
    });
  });

  it("reads each player's level beside the name, on a blocked row too, and none from an older API (T-404d)", () => {
    const withLevels = {
      ...ranking,
      rows: [
        { ...ranking.rows[0], level: 7 },
        { rank: 2, username: null, avatar: null, score: 80, isMe: false, hidden: true, level: 3 },
      ],
      me: { ...ranking.me, level: 12 },
    };
    expect(rankingAnswer(ok(withLevels))).toMatchObject({
      ranking: { rows: [{ level: 7 }, { hidden: true, level: 3 }], me: { level: 12 } },
    });
    const older = rankingAnswer(ok(ranking));
    expect(older.kind === "ranking" && older.ranking.rows[0]).not.toHaveProperty("level");
    expect(older.kind === "ranking" && older.ranking.me).not.toHaveProperty("level");
  });

  it("drops a level that is not a whole number from 1 up, and keeps the rest of the row", () => {
    for (const level of [0, -1, 1.5, "7", null, Number.NaN]) {
      const answer = rankingAnswer(
        ok({ ...ranking, rows: [{ ...ranking.rows[0], level }], me: { ...ranking.me, level } }),
      );
      expect(answer).toMatchObject({
        kind: "ranking",
        ranking: { rows: [{ rank: 1, score: 90 }] },
      });
      expect(answer.kind === "ranking" && answer.ranking.rows[0]).not.toHaveProperty("level");
      expect(answer.kind === "ranking" && answer.ranking.me).not.toHaveProperty("level");
    }
  });

  it("hides the card when the ranking is off, and says so for any other failure", () => {
    expect(rankingAnswer(error(404, "ranking_off"))).toEqual({ kind: "off" });
    expect(rankingAnswer(error(404, "not_found"))).toEqual({ kind: "gone" });
    expect(rankingAnswer(error(403, "not_enrolled"))).toEqual({ kind: "gone" });
    expect(rankingAnswer(error(500, "internal"))).toEqual({ kind: "network" });
    expect(rankingAnswer(ok({ ...ranking, rows: [{ rank: "1" }] }))).toEqual({ kind: "network" });
    expect(rankingAnswer(ok({ ...ranking, me: { rank: 1 } }))).toEqual({ kind: "network" });
  });

  it("passes a signed-out or offline answer through as it is", () => {
    expect(rankingAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
    expect(rankingAnswer({ kind: "network" })).toEqual({ kind: "network" });
  });
});
