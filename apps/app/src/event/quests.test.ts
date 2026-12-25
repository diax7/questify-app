import { describe, expect, it } from "vitest";
import { randomUuid } from "#src/api/uuid.ts";
import {
  categoryNotes,
  categorySummary,
  completionAnswer,
  findQuest,
  questsAnswer,
  readQuests,
  scanFallback,
} from "#src/event/quests-api.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";

const EVENT = {
  statusNow: "live",
  timezone: "Asia/Riyadh",
  startsAt: "2026-11-12T13:00:00.000Z",
  endsAt: null,
};

const withQuest = (fields: Record<string, unknown>) => ({
  event: EVENT,
  categories: [{ id: "c", name: { ar: null, en: "c" }, quests: [{ ...aQuest("q"), ...fields }] }],
});

const ok = (body: unknown) => ({ kind: "ok" as const, status: 200, body, headers: new Headers() });
const error = (
  status: number,
  code: string,
  details: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) => ({
  kind: "error" as const,
  status,
  code,
  message: { ar: "خطأ", en: "Error" },
  details,
  headers: new Headers(headers),
});

describe("readQuests and questsAnswer", () => {
  const body = { event: EVENT, categories: [aStage("c1", [aQuest("q1")])] };

  it("reads the event and well-formed categories", () => {
    expect(questsAnswer(ok(body))).toEqual({ kind: "quests", view: body });
    expect(readQuests({ event: EVENT, categories: [] })).toEqual({ event: EVENT, categories: [] });
  });

  it("reads the event's own times and the steps its team skipped, which an older API does not say", () => {
    const older = { statusNow: "live", timezone: "Asia/Riyadh" };
    expect(readQuests({ event: older, categories: [] })?.event).toEqual({
      ...older,
      startsAt: null,
      endsAt: null,
    });
    const read = [true, false, undefined].map((skipped) => readQuests(withQuest({ skipped })));
    expect(read.map((view) => view?.categories[0]?.quests[0]?.skipped)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("keeps the next quest as the server names it, apart from an older API that names none", () => {
    expect(readQuests({ ...body, upNextId: "q1" })?.upNextId).toBe("q1");
    expect(readQuests({ ...body, upNextId: null })?.upNextId).toBeNull();
    expect(readQuests(body)).not.toHaveProperty("upNextId");
    expect(readQuests({ ...body, upNextId: 7 })).not.toHaveProperty("upNextId");
  });

  it("keeps a quest in a state this app does not know", () => {
    const newer = { event: EVENT, categories: [aStage("c", [aQuest("q", { state: "locked" })])] };
    expect(readQuests(newer)?.categories[0]?.quests[0]?.state).toBe("locked");
  });

  it("keeps a quest of a type this app does not know", () => {
    const newer = {
      event: EVENT,
      categories: [aStage("c", [aQuest("q", { type: "vote_poll" })])],
    };
    expect(readQuests(newer)?.categories[0]?.quests[0]?.type).toBe("vote_poll");
  });

  it("treats any other shape as a failure to load", () => {
    expect(readQuests(withQuest({ earned: "10" }))).toBeUndefined();
    expect(readQuests(withQuest({ state: 3 }))).toBeUndefined();
    expect(readQuests(withQuest({ title: "x" }))).toBeUndefined();
    expect(readQuests({ categories: [] })).toBeUndefined();
    expect(readQuests({ event: { statusNow: "live" }, categories: [] })).toBeUndefined();
    expect(readQuests(null)).toBeUndefined();
    expect(questsAnswer(ok({}))).toEqual({ kind: "network" });
  });

  it("tells a pending member to wait, and forgets the event only on the server's definite answer", () => {
    expect(questsAnswer(error(403, "membership_pending"))).toEqual({ kind: "pending" });
    expect(questsAnswer(error(403, "not_enrolled"))).toEqual({ kind: "gone" });
    expect(questsAnswer(error(404, "not_found"))).toEqual({ kind: "gone" });
    expect(questsAnswer(error(500, "internal"))).toEqual({ kind: "network" });
    expect(questsAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(questsAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
  });
});

describe("categorySummary", () => {
  it("includes the full quiz maximum alongside real earnings and ordinary repeat caps", () => {
    const body = {
      event: EVENT,
      categories: [
        aStage("c", [
          aQuest("q", {
            type: "quiz",
            points: 20,
            quizMaxPoints: 40,
            earned: 40,
            done: 1,
            state: "done",
          }),
          aQuest("other", { points: 35, earned: 35, done: 1, state: "done" }),
          aQuest("repeat", { points: 30, repeatCap: 4 }),
        ]),
      ],
    };
    const listed = readQuests(body)?.categories[0];
    expect(listed?.quests[0]?.points).toBe(40);
    expect(categorySummary({ quests: listed?.quests ?? [] })).toEqual({
      earned: 75,
      available: 195,
      finished: 2,
      total: 3,
    });
  });

  it("ignores an unknown quiz maximum on previous responses and on other quest types", () => {
    for (const quizMaxPoints of [undefined, null, "40", -1, Infinity, 1.5]) {
      expect(
        readQuests(withQuest({ type: "quiz", quizMaxPoints }))?.categories[0]?.quests[0]?.points,
      ).toBe(10);
    }
    expect(
      readQuests(withQuest({ type: "vote", quizMaxPoints: 40 }))?.categories[0]?.quests[0]?.points,
    ).toBe(10);
  });

  it("adds points earned of those available, and quests done, once is enough (the FR-230 example)", () => {
    const quests = [
      aQuest("a", { points: 1000, done: 1, earned: 1000, state: "done" }),
      aQuest("b", { points: 500, repeatCap: 2, done: 2, earned: 1000, state: "done" }),
      aQuest("c", { points: 1000, repeatCap: 2, done: 1, earned: 0 }),
      aQuest("d", { points: 1000, waiting: 1 }),
      ...Array.from({ length: 6 }, (_, n) => aQuest(`x${n}`, { points: 1000 })),
    ];
    expect(categorySummary({ quests })).toEqual({
      earned: 2000,
      available: 1000 + 1000 + 2000 + 7000,
      finished: 3,
      total: 10,
    });
  });

  it("shows earned points as they are, even above what the quest gives now", () => {
    expect(
      categorySummary({
        quests: [aQuest("a", { points: 50, earned: 100, done: 1, state: "done" })],
      }),
    ).toEqual({
      earned: 100,
      available: 50,
      finished: 1,
      total: 1,
    });
  });

  it("is all zeros for an empty category", () => {
    expect(categorySummary({ quests: [] })).toEqual({
      earned: 0,
      available: 0,
      finished: 0,
      total: 0,
    });
  });
});

describe("findQuest", () => {
  const one = aStage("one", [aQuest("q1")]);
  const two = aStage("two", [aQuest("q2")]);

  it("finds a quest in the latest data, or nothing once it is gone", () => {
    expect(findQuest([one, two], "q2")?.id).toBe("q2");
    expect(findQuest([one], "q2")).toBeUndefined();
  });
});

const passportBody = (steps: unknown) => ({
  event: EVENT,
  categories: [{ id: "c", name: { ar: null, en: "c" }, quests: [{ ...aQuest("p"), steps }] }],
});

describe("category rules (T-304)", () => {
  it("reads a passport's progress, and none when it is missing or not well formed", () => {
    expect(
      readQuests(passportBody({ done: 4, needed: 5 }))?.categories[0]?.quests[0]?.steps,
    ).toEqual({
      done: 4,
      needed: 5,
    });
    for (const steps of [null, undefined, { done: "4", needed: 5 }, 3]) {
      expect(
        readQuests(passportBody(steps))?.categories[0]?.quests[0]?.steps,
        String(steps),
      ).toBeNull();
    }
  });

  it("reads a category's rules, and none from an older API", () => {
    const body = {
      event: EVENT,
      categories: [
        {
          id: "c",
          name: { ar: null, en: "c" },
          orderMode: "in_order",
          opensAt: "2030-01-01T10:00:00.000Z",
          unlockAfter: { id: "b", name: { ar: "الأولى", en: null } },
          bonus: { points: 50, earned: 0, settled: true },
          quests: [{ ...aQuest("q"), state: "locked", lock: "order_locked" }],
        },
        {
          id: "d",
          name: { ar: null, en: "d" },
          quests: [{ ...aQuest("r"), lock: "something_new" }],
        },
      ],
    };
    const view = readQuests(body);
    expect(view?.categories[0]).toMatchObject({
      orderMode: "in_order",
      opensAt: "2030-01-01T10:00:00.000Z",
      unlockAfter: { id: "b", name: { ar: "الأولى", en: null } },
      bonus: { points: 50, earned: 0, settled: true },
      quests: [{ lock: "order_locked" }],
    });
    expect(view?.categories[1]).toMatchObject({
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      bonus: { points: 0, earned: 0, settled: false },
      quests: [{ lock: null }],
    });
    const odd = readQuests({
      event: EVENT,
      categories: [
        {
          id: "e",
          name: { ar: null, en: "e" },
          orderMode: "random",
          opensAt: 5,
          unlockAfter: { id: 1 },
          bonus: { points: "5", earned: null },
          quests: [],
        },
      ],
    });
    expect(odd?.categories[0]).toMatchObject({
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      bonus: { points: 0, earned: 0, settled: false },
    });
  });

  it("notes a category's opening and unlock while they shut its quests, and not its order or its bonus's points", () => {
    const rules = {
      orderMode: "in_order" as const,
      opensAt: "2030-01-01T10:00:00.000Z",
      unlockAfter: { id: "b", name: { ar: null, en: "One" } },
      bonus: { points: 50, earned: 0, settled: false, item: null },
    };
    const shut = {
      ...aStage("c", [
        aQuest("a", { state: "locked", lock: "category_not_started" }),
        aQuest("b", { state: "locked", lock: "category_locked" }),
      ]),
      ...rules,
    };
    expect(categoryNotes(shut)).toEqual([
      { kind: "opens", at: "2030-01-01T10:00:00.000Z" },
      { kind: "unlockAfter", name: { ar: null, en: "One" } },
    ]);
    expect(categoryNotes({ ...aStage("c", [aQuest("a")]), ...rules })).toEqual([]);
  });

  it("reads a category's refresh and notes when it resets (T-304c)", () => {
    const body = {
      event: EVENT,
      categories: [
        {
          id: "c",
          name: { ar: null, en: "c" },
          refresh: "daily",
          resetsAt: "2030-01-02T01:00:00.000Z",
          quests: [aQuest("q")],
        },
        { id: "d", name: { ar: null, en: "d" }, refresh: "hourly", resetsAt: 5, quests: [] },
      ],
    };
    const view = readQuests(body);
    expect(view?.categories[0]).toMatchObject({
      refresh: "daily",
      resetsAt: "2030-01-02T01:00:00.000Z",
    });
    expect(view?.categories[1]).toMatchObject({ refresh: "none", resetsAt: null });
    const weekly = {
      ...aStage("c", [aQuest("a")]),
      refresh: "weekly" as const,
      resetsAt: "2030-01-08T01:00:00.000Z",
    };
    expect(categoryNotes(weekly)).toEqual([
      { kind: "resets", refresh: "weekly", at: "2030-01-08T01:00:00.000Z" },
    ]);
    expect(categoryNotes({ ...weekly, resetsAt: null })).toEqual([]);
  });

  it("promises no bonus that was removed and will never be paid again", () => {
    const removed = {
      ...aStage("c", [aQuest("a")]),
      bonus: { points: 50, earned: 0, settled: true, item: { ar: null, en: "Cap" } },
    };
    expect(categoryNotes(removed)).toEqual([]);
  });

  it("promises a category's item while its bonus is not settled (T-304d)", () => {
    const shirt = { ar: "قميص", en: "T-shirt" };
    const giving = {
      ...aStage("c", [aQuest("a")]),
      bonus: { points: 0, earned: 0, settled: false, item: shirt },
    };
    expect(categoryNotes(giving)).toEqual([{ kind: "bonusItem", name: shirt }]);
  });
});

describe("completionAnswer", () => {
  it("reads a completion", () => {
    expect(completionAnswer(ok({ points: 10, score: 40, replayed: false, rank: 3 }))).toEqual({
      kind: "completed",
      points: 10,
      score: 40,
      eventId: null,
      balance: null,
      rank: 3,
      replayed: false,
      levelUp: null,
      bonus: null,
      item: null,
      boost: null,
      firstBonus: null,
      streakBonus: null,
    });
    expect(completionAnswer(ok({ points: 0, score: 0, balance: 0, rank: 12 }))).toMatchObject({
      eventId: null,
      balance: 0,
      rank: 12,
    });
    expect(completionAnswer(ok({ points: 5, score: 5, balance: "9", rank: null }))).toMatchObject({
      eventId: null,
      balance: null,
      rank: null,
    });
    expect(
      completionAnswer(ok({ points: 20, score: 40, streakBonus: { points: 25, days: 3 } })),
    ).toMatchObject({ points: 20, streakBonus: { points: 25, days: 3 } });
    expect(
      completionAnswer(ok({ points: 20, score: 40, streakBonus: { points: 25, days: 1 } })),
    ).toMatchObject({ streakBonus: null });
    expect(completionAnswer(ok({ points: 20, score: 40, streakBonus: null }))).toMatchObject({
      streakBonus: null,
    });
    expect(completionAnswer(ok({ points: 20, score: 40, boost: { multiplier: 2 } }))).toMatchObject(
      { points: 20, boost: { multiplier: 2 } },
    );
    const shirt = { name: { ar: "قميص", en: null }, outcome: "out_of_stock", until: null };
    expect(
      completionAnswer(
        ok({
          points: 10,
          score: 60,
          item: shirt,
          bonus: { points: 0, category: { ar: null, en: "S" }, item: { ...shirt, outcome: "x" } },
        }),
      ),
    ).toMatchObject({ item: shirt, bonus: { points: 0, item: null } });
    const until = { at: "2030-01-01T18:00:00.000Z", timeZone: "Asia/Riyadh" };
    expect(
      completionAnswer(ok({ points: 1, score: 1, item: { ...shirt, outcome: "pending", until } })),
    ).toMatchObject({ item: { outcome: "pending", until } });
    expect(
      completionAnswer(
        ok({ points: 1, score: 1, item: { ...shirt, outcome: "pending", until: { at: 5 } } }),
      ),
    ).toMatchObject({ item: { until: null } });
    expect(
      completionAnswer(
        ok({
          points: 10,
          score: 60,
          bonus: { categoryId: "c", points: 50, category: { ar: "المرحلة", en: null } },
        }),
      ),
    ).toMatchObject({ bonus: { points: 50, category: { ar: "المرحلة", en: null } } });
    expect(completionAnswer(ok({ points: 10, score: 60, bonus: { points: "50" } }))).toMatchObject({
      bonus: null,
    });
    const title = { ar: "مقتفي الأثر", en: "Pathfinder" };
    expect(
      completionAnswer(ok({ points: 10, score: 40, replayed: true, levelUp: { level: 6, title } })),
    ).toMatchObject({ kind: "completed", replayed: true, levelUp: { level: 6, title } });
  });

  it("maps each refusal, and never to the event being gone", () => {
    expect(completionAnswer(error(422, "invalid_code"))).toEqual({
      kind: "wrong_code",
      problem: { ar: "خطأ", en: "Error" },
    });
    for (const reason of [
      "event_not_live",
      "hidden",
      "paused",
      "not_started",
      "ended",
      "not_for_you",
      "category_not_started",
      "category_locked",
      "order_locked",
    ]) {
      expect(completionAnswer(error(403, "quest_not_open", { reason }))).toEqual({
        kind: "not_open",
        reason,
      });
    }
    expect(completionAnswer(error(403, "quest_not_open", { reason: "new" }))).toEqual({
      kind: "not_open",
      reason: undefined,
    });
    expect(completionAnswer(error(409, "already_completed", { cap: 1 }))).toEqual({
      kind: "limit",
    });
    expect(completionAnswer(error(403, "enrollment_inactive", { reason: "banned" }))).toEqual({
      kind: "reload",
    });
    expect(completionAnswer(error(404, "not_found"))).toEqual({ kind: "reload" });
    expect(completionAnswer(error(404, "something_else"))).toEqual({ kind: "reload" });
    expect(completionAnswer(error(422, "idempotency_key_reused"))).toEqual({
      kind: "failed",
      problem: { ar: "خطأ", en: "Error" },
    });
  });

  it("reads the wait from retry-after", () => {
    expect(completionAnswer(error(429, "too_many_attempts", {}, { "retry-after": "120" }))).toEqual(
      {
        kind: "wait",
        seconds: 120,
      },
    );
    expect(completionAnswer(error(429, "too_many_attempts"))).toEqual({
      kind: "wait",
      seconds: null,
    });
    expect(completionAnswer(error(429, "too_many_attempts", {}, { "retry-after": "0" }))).toEqual({
      kind: "wait",
      seconds: null,
    });
  });

  it("tells a lost answer from an unreadable one", () => {
    expect(completionAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(completionAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
    expect(completionAnswer(ok({ points: "10" }))).toEqual({ kind: "failed" });
  });
});

describe("randomUuid", () => {
  it("makes distinct version-4 UUIDs", () => {
    const made = Array.from({ length: 50 }, randomUuid);
    for (const id of made) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(new Set(made).size).toBe(50);
  });
});

/** A quests answer with one scan quest, its fields overridden. */
const body = (fields: Record<string, unknown>) => ({
  event: { statusNow: "live", timezone: "Asia/Riyadh" },
  categories: [
    {
      id: "c1",
      name: { ar: null, en: "General" },
      quests: [
        {
          ...aQuest("q1", { type: "scan_qr" }),
          ...fields,
        },
      ],
    },
  ],
});

describe("readQuests and the verification methods", () => {
  it("keeps the server's methods, and gives a scan quest its printed code when an older server sends none", () => {
    const sent = readQuests(body({ verification: ["my_qr"] }));
    expect(sent?.categories[0]?.quests[0]?.verification).toEqual(["my_qr"]);
    const older = readQuests(body({ verification: undefined }));
    expect(older?.categories[0]?.quests[0]?.verification).toEqual(["quest_qr"]);
    expect(readQuests(body({ verification: "my_qr" }))).toBeUndefined();
  });
});

/** A game quest's state as read from the list. */
const readGame = (game: unknown) =>
  readQuests(body({ type: "game", game }))?.categories[0]?.quests[0]?.game;

describe("game quests (T-305)", () => {
  it("reads a game quest's attempts left and its pass, and none for anything not well formed", () => {
    expect(readGame({ attemptsLeft: 2, passed: false })).toEqual({
      attemptsLeft: 2,
      passed: false,
    });
    expect(readGame({ attemptsLeft: null, passed: true })).toEqual({
      attemptsLeft: null,
      passed: true,
    });
    for (const game of [
      undefined,
      null,
      { attemptsLeft: "2", passed: false },
      { attemptsLeft: 1 },
    ]) {
      expect(readGame(game)).toBeNull();
    }
  });
});

describe("location quests (T-303b)", () => {
  it("reads a location quest's spot, and none for anything not well formed", () => {
    const spot = { lat: 24.7136, lng: 46.6753, radiusM: 50 };
    expect(
      readQuests(body({ type: "location", place: spot }))?.categories[0]?.quests[0]?.place,
    ).toEqual(spot);
    for (const place of [
      undefined,
      null,
      { lat: "24", lng: 46, radiusM: 50 },
      { lat: 1, lng: 2 },
    ]) {
      expect(readQuests(body({ place }))?.categories[0]?.quests[0]?.place).toBeNull();
    }
  });

  it("reads a refused check-in with its reason and the player's own distance", () => {
    expect(
      completionAnswer(error(422, "location_refused", { reason: "not_here", distanceM: 140 })),
    ).toEqual({ kind: "location_refused", reason: "not_here", distanceM: 140 });
    expect(completionAnswer(error(422, "location_refused", { reason: "stale" }))).toEqual({
      kind: "location_refused",
      reason: "stale",
      distanceM: null,
    });
    expect(completionAnswer(error(422, "location_refused", { reason: "newer" }))).toEqual({
      kind: "location_refused",
      reason: undefined,
      distanceM: null,
    });
    expect(completionAnswer(error(403, "feature_off"))).toEqual({ kind: "location_off" });
  });

  it("offers the printed QR for a type this version does not know, only while it is open and has one", () => {
    const future = aQuest("q1", { type: "teleport", verification: ["quest_qr"] });
    expect(scanFallback(future)).toBe(true);
    expect(scanFallback({ ...future, state: "done" })).toBe(false);
    expect(scanFallback({ ...future, verification: ["my_qr"] })).toBe(false);
    expect(scanFallback(aQuest("q2", { type: "scan_qr", verification: ["quest_qr"] }))).toBe(false);
    expect(scanFallback(aQuest("q3", { type: "location", verification: ["quest_qr"] }))).toBe(
      false,
    );
  });
});

describe("readQuests, field by field", () => {
  const text = { ar: "ع", en: "en" };
  const raw: Record<string, unknown> = {
    id: "q1",
    title: text,
    description: text,
    type: "scan_qr",
    points: 10,
    repeatCap: 1,
    opensAt: null,
    closesAt: null,
    done: 0,
    earned: 0,
    state: "open",
    verification: ["quest_qr"],
  };
  const read = (fields: Record<string, unknown>) =>
    readQuests({
      event: EVENT,
      categories: [{ id: "c", name: text, quests: [{ ...raw, ...fields }] }],
    })?.categories[0]?.quests[0];
  const categoryWith = (fields: Record<string, unknown>) =>
    readQuests({ event: EVENT, categories: [{ id: "c", name: text, quests: [], ...fields }] });
  const without = (key: string) => {
    const { [key]: _removed, ...rest } = raw;
    return {
      event: EVENT,
      categories: [{ id: "c", name: text, quests: [rest] }],
    };
  };

  it("fills a plain quest with the fields an older API did not send", () => {
    expect(read({})).toEqual({
      ...raw,
      waiting: 0,
      waitingPoints: null,
      livePoll: false,
      skipped: false,
      lock: null,
      steps: null,
      item: null,
      place: null,
      placeName: null,
      minutes: null,
      difficulty: null,
      tip: null,
      meet: null,
      game: null,
      submission: null,
      communityLock: null,
      flash: null,
      boost: null,
      firstBonus: null,
    });
  });

  it.each([
    ["id", [undefined, null, 7, {}]],
    ["type", [undefined, null, 7, {}]],
    ["state", [undefined, null, 7, {}]],
    ["points", [undefined, null, "10", "", true]],
    ["repeatCap", [undefined, null, "1", true]],
    ["done", [undefined, null, "0", true]],
    ["earned", [undefined, null, "0", true]],
    ["opensAt", [undefined, 7, true, {}]],
    ["closesAt", [undefined, 7, true, {}]],
    ["title", [undefined, null, 0, "x", true, {}, { ar: "a" }, { ar: 1, en: null }, { ar: null }]],
    ["description", [undefined, null, "x", { en: "a" }, { ar: null, en: 2 }]],
    ["verification", [null, "quest_qr", 7, {}, ["a", 1], [null]]],
  ])("treats a quest whose %s is not the right kind as a failure to load", (key, junk) => {
    for (const value of junk) {
      expect(read({ [key]: value }), `${key}=${JSON.stringify(value)}`).toBeUndefined();
    }
  });

  it("treats a quest with a field missing as a failure to load, except the verification", () => {
    for (const key of Object.keys(raw)) {
      expect(readQuests(without(key)) === undefined, key).toBe(key !== "verification");
    }
  });

  it("accepts the empty and zero values, and an opening time as text", () => {
    expect(read({ id: "", type: "", state: "", points: 0, repeatCap: 0 })).toMatchObject({
      id: "",
      points: 0,
    });
    expect(read({ opensAt: "2030-01-01T00:00:00Z", closesAt: "" })).toMatchObject({
      opensAt: "2030-01-01T00:00:00Z",
      closesAt: "",
    });
    expect(read({ title: { ar: null, en: null } })?.title).toEqual({ ar: null, en: null });
  });

  it("gives a quest without verification its printed code only when it scans a QR code", () => {
    expect(read({ verification: undefined })?.verification).toEqual(["quest_qr"]);
    expect(read({ verification: undefined, type: "enter_code" })?.verification).toEqual([]);
    expect(read({ verification: [] })?.verification).toEqual([]);
    expect(read({ verification: ["a", "b"] })?.verification).toEqual(["a", "b"]);
  });

  it("keeps a known lock and drops anything else", () => {
    for (const lock of [
      "community_locked",
      "category_not_started",
      "category_locked",
      "order_locked",
    ]) {
      expect(read({ lock })?.lock).toBe(lock);
    }
    for (const lock of [undefined, null, "", "future_lock", 7, {}, "Order_locked"]) {
      expect(read({ lock })?.lock, String(lock)).toBeNull();
    }
  });

  it("reads each nested extra whole, or as null when it is not well formed", () => {
    expect(read({ steps: { done: 1, needed: 2 } })?.steps).toEqual({ done: 1, needed: 2 });
    expect(read({ place: { lat: 1, lng: 2, radiusM: 30 } })?.place).toEqual({
      lat: 1,
      lng: 2,
      radiusM: 30,
    });
    expect(read({ meet: { dailyCap: 3, today: 1 } })?.meet).toEqual({ dailyCap: 3, today: 1 });
    expect(read({ game: { attemptsLeft: null, passed: false } })?.game).toEqual({
      attemptsLeft: null,
      passed: false,
    });
    expect(read({ game: { attemptsLeft: 2, passed: true } })?.game).toEqual({
      attemptsLeft: 2,
      passed: true,
    });
    expect(read({ flash: { closesAt: "2030-01-01T00:00:00Z", extra: 1 } })?.flash).toEqual({
      closesAt: "2030-01-01T00:00:00Z",
    });
    expect(read({ boost: { multiplier: 2, endsAt: "2030-01-01T00:00:00Z" } })?.boost).toEqual({
      multiplier: 2,
      endsAt: "2030-01-01T00:00:00Z",
    });
    expect(read({ item: text })?.item).toEqual(text);
    const half = {
      steps: [{ done: 1 }, { needed: 2 }, { done: "1", needed: 2 }],
      place: [
        { lat: 1, lng: 2 },
        { lat: "1", lng: 2, radiusM: 3 },
      ],
      meet: [{ dailyCap: 3 }, { today: 1 }, { dailyCap: "3", today: 1 }],
      game: [{ passed: true }, { attemptsLeft: 1 }, { attemptsLeft: "1", passed: true }],
      flash: [{}, { closesAt: 5 }],
      boost: [{ multiplier: 2 }, { endsAt: "x" }, { multiplier: "2", endsAt: "x" }],
      item: [{ ar: "a" }, "x", { ar: 1, en: null }],
    } as const;
    for (const [key, variants] of Object.entries(half)) {
      for (const value of [undefined, null, 0, "x", true, [], ...variants]) {
        expect(
          read({ [key]: value })?.[key as "steps"],
          `${key}=${JSON.stringify(value)}`,
        ).toBeNull();
      }
    }
  });

  it("reads the organizer's facts, and leaves out one that is damaged (R29)", () => {
    const facts = { placeName: text, minutes: 5, difficulty: "easy", tip: text };
    expect(read(facts)).toMatchObject(facts);
    expect(read({ ...facts, minutes: "5", difficulty: "brutal", tip: "x" })).toMatchObject({
      placeName: text,
      minutes: null,
      difficulty: null,
      tip: null,
    });
  });

  it("reads how many of the player's answers wait for the team, none when that is not a count", () => {
    expect(read({ waiting: 2 })?.waiting).toBe(2);
    for (const junk of [undefined, null, "1", -1, 1.5, true]) {
      expect(read({ waiting: junk })?.waiting, String(junk)).toBe(0);
    }
  });

  it("reads what those will pay, and whether a vote is opened live", () => {
    expect(read({ waiting: 1, waitingPoints: 60, livePoll: true })).toMatchObject({
      waitingPoints: 60,
      livePoll: true,
    });
    for (const junk of [undefined, null, "1", -1, 1.5, true]) {
      expect(read({ waitingPoints: junk })?.waitingPoints, String(junk)).toBeNull();
    }
    expect(read({ livePoll: "yes" })?.livePoll).toBe(false);
  });

  it("refuses a category whose id, name or quests are not the right kind", () => {
    expect(categoryWith({})?.categories).toHaveLength(1);
    for (const id of [undefined, null, 7, {}]) {
      expect(categoryWith({ id }), String(id)).toBeUndefined();
    }
    for (const name of [undefined, null, "x", { ar: "a" }, { ar: 1, en: null }]) {
      expect(categoryWith({ name }), JSON.stringify(name)).toBeUndefined();
    }
    for (const quests of [undefined, null, "x", {}, [null], [{}], [raw, "x"]]) {
      expect(categoryWith({ quests }), JSON.stringify(quests)).toBeUndefined();
    }
  });

  it("reads a category's rules leniently", () => {
    const rules = (fields: Record<string, unknown>) =>
      readQuests({ event: EVENT, categories: [{ id: "c", name: text, quests: [], ...fields }] })
        ?.categories[0];
    expect(rules({})).toMatchObject({
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      bonus: { points: 0, earned: 0, settled: false, item: null },
      refresh: "none",
      resetsAt: null,
      communityLock: null,
      boost: null,
    });
    expect(rules({ orderMode: "in_order" })?.orderMode).toBe("in_order");
    for (const junk of [undefined, null, "", "any", "In_order", 7]) {
      expect(rules({ orderMode: junk })?.orderMode, String(junk)).toBe("any");
    }
    expect(rules({ refresh: "daily" })?.refresh).toBe("daily");
    expect(rules({ refresh: "weekly" })?.refresh).toBe("weekly");
    for (const junk of [undefined, null, "", "none", "monthly", "Daily", 7]) {
      expect(rules({ refresh: junk })?.refresh, String(junk)).toBe("none");
    }
    for (const key of ["opensAt", "resetsAt"]) {
      expect(rules({ [key]: "2030-01-01T00:00:00Z" })?.[key as "opensAt"]).toBe(
        "2030-01-01T00:00:00Z",
      );
      expect(rules({ [key]: "" })?.[key as "opensAt"]).toBe("");
      for (const junk of [undefined, null, 0, true, [], {}]) {
        expect(rules({ [key]: junk })?.[key as "opensAt"], `${key}=${String(junk)}`).toBeNull();
      }
    }
    expect(rules({ unlockAfter: { id: "u", name: text } })?.unlockAfter).toEqual({
      id: "u",
      name: text,
    });
    for (const junk of [
      undefined,
      null,
      "x",
      {},
      { id: "u" },
      { name: text },
      { id: 1, name: text },
      { id: "u", name: { ar: 1, en: null } },
    ]) {
      expect(rules({ unlockAfter: junk })?.unlockAfter, JSON.stringify(junk)).toBeNull();
    }
    expect(rules({ bonus: { points: 5, earned: 2, settled: true, item: text } })?.bonus).toEqual({
      points: 5,
      earned: 2,
      settled: true,
      item: text,
    });
    expect(
      rules({ bonus: { points: "5", earned: null, settled: "yes", item: "x" } })?.bonus,
    ).toEqual({ points: 0, earned: 0, settled: false, item: null });
    expect(rules({ bonus: { points: 5 } })?.bonus).toEqual({
      points: 5,
      earned: 0,
      settled: false,
      item: null,
    });
    for (const junk of [undefined, null, 7, "x", []]) {
      expect(rules({ bonus: junk })?.bonus, String(junk)).toEqual({
        points: 0,
        earned: 0,
        settled: false,
        item: null,
      });
    }
    expect(rules({ boost: { multiplier: 3, endsAt: "x" } })?.boost).toEqual({
      multiplier: 3,
      endsAt: "x",
    });
    for (const junk of [
      undefined,
      null,
      "x",
      {},
      { multiplier: 3 },
      { multiplier: "3", endsAt: "x" },
    ]) {
      expect(rules({ boost: junk })?.boost, JSON.stringify(junk)).toBeNull();
    }
  });

  it("refuses an answer whose event is not readable", () => {
    const categories: unknown[] = [];
    for (const event of [undefined, null, "x", {}, { statusNow: "live" }, { timezone: "UTC" }]) {
      expect(readQuests({ event, categories }), JSON.stringify(event)).toBeUndefined();
    }
    for (const junk of [
      { statusNow: 1, timezone: "UTC" },
      { statusNow: "live", timezone: null },
    ]) {
      expect(readQuests({ event: junk, categories })).toBeUndefined();
    }
    for (const junk of [undefined, null, "x", {}, 7]) {
      expect(readQuests({ event: EVENT, categories: junk })).toBeUndefined();
    }
    for (const whole of [undefined, null, "x", 7, true]) {
      expect(readQuests(whole)).toBeUndefined();
    }
    expect(readQuests({ event: { ...EVENT, extra: 1 }, categories })).toEqual({
      event: EVENT,
      categories: [],
    });
  });
});
