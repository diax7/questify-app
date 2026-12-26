import { describe, expect, it } from "vitest";
import { memberActivity, memberQuests, playStatus, readHome } from "#src/home/home";
import { createFirstBonusCache } from "#src/quests/first-bonus";
import type { ConfigResult, SettingsService } from "#src/settings/service";
import { fakePool } from "#test/support/fake-pool";

const PLAYER = "11111111-1111-4111-8111-111111111111";
const EVENT = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-11-01T12:00:00Z");

/** A configuration that names no feature: every switch the home reads counts as on. */
const settings = {
  forEvent: async (): Promise<ConfigResult> =>
    ({ kind: "ok", config: { features: {} }, etag: "x" }) as unknown as ConfigResult,
} as unknown as SettingsService;

const standing = (fields: Record<string, unknown> = {}) => ({
  status: "active",
  waitlisted: false,
  score: "40",
  balance: "40",
  name_ar: null,
  name_en: "Fest",
  venue_ar: null,
  venue_en: null,
  starts_at: null,
  ends_at: null,
  timezone: "Asia/Riyadh",
  status_now: "live",
  focus_quest_id: null,
  goal_reward_id: null,
  rehearsal: false,
  location_prompt: false,
  now: NOW,
  ...fields,
});

/** A row of member_event_quests: a plain quest in a category with no rules, changed by `fields`. */
const questRow = (fields: Record<string, unknown> = {}) => ({
  category_id: "c1",
  category_name_ar: null,
  category_name_en: "General",
  quest_id: "q1",
  title_ar: null,
  title_en: "Quest",
  description_ar: null,
  description_en: null,
  type: "enter_code",
  points: 10,
  repeat_cap: 1,
  opens_at: null,
  closes_at: null,
  done: 0,
  earned: "0",
  verification: [],
  order_mode: "any",
  category_opens_at: null,
  unlock_after: null,
  unlock_after_name_ar: null,
  unlock_after_name_en: null,
  completion_bonus: 0,
  bonus_earned: "0",
  bonus_settled: false,
  lock: null,
  steps_done: null,
  steps_needed: null,
  refresh: "none",
  resets_at: null,
  item_ar: null,
  item_en: null,
  bonus_item_ar: null,
  bonus_item_en: null,
  place_lat: null,
  place_lng: null,
  place_radius_m: null,
  daily_cap: null,
  met_today: null,
  game_left: null,
  game_passed: null,
  flash_closes_at: null,
  boost: null,
  first_bonus_points: null,
  first_bonus_slots: null,
  first_bonus_place: null,
  submission_accepts: null,
  place_ar: null,
  place_en: null,
  minutes: null,
  difficulty: null,
  tip_ar: null,
  tip_en: null,
  live_poll: false,
  skipped: false,
  ...fields,
});

type Rows = Readonly<{
  standing?: Record<string, unknown>;
  quests?: readonly Record<string, unknown>[];
  results?: readonly Record<string, unknown>[];
  activity?: readonly Record<string, unknown>[];
  held?: readonly Record<string, unknown>[];
  unread?: number;
  bonuses?: readonly Record<string, unknown>[];
  streak?: readonly Record<string, unknown>[];
  shop?: readonly Record<string, unknown>[];
  rewards?: readonly Record<string, unknown>[];
  reviewDemo?: boolean;
}>;

/** The home's dependencies over a database that answers each read with these rows. */
function homeDeps(rows: Rows, config: SettingsService = settings) {
  const { pool } = fakePool((sql) => {
    if (sql.includes("FROM enrollment n JOIN event e")) {
      return { rows: [standing(rows.standing)] };
    }
    if (sql.includes("member_event_quests")) {
      return { rows: rows.quests ?? [] };
    }
    if (sql.includes("first_bonus_left")) {
      return { rows: rows.bonuses ?? [] };
    }
    if (sql.includes("own_pending_points")) {
      return { rows: [{ points: "0" }] };
    }
    if (sql.includes("own_unread_tickets")) {
      return { rows: [{ unread: rows.unread ?? 0 }] };
    }
    if (sql.includes("event_results")) {
      return { rows: rows.results ?? [] };
    }
    if (sql.includes("member_activity")) {
      return { rows: rows.activity ?? [] };
    }
    if (sql.includes("own_held_answers")) {
      return { rows: rows.held ?? [] };
    }
    if (sql.includes("shop_rewards")) {
      return { rows: rows.rewards ?? [] };
    }
    if (sql.includes("event_shop")) {
      return { rows: rows.shop ?? [] };
    }
    if (sql.includes("own_event_streak")) {
      return { rows: rows.streak ?? [] };
    }
    if (sql.includes("review_demo_here")) {
      return { rows: [{ here: rows.reviewDemo === true }] };
    }
    throw new Error(`unexpected query: ${sql}`);
  });
  return { pool, settings: config, firstBonus: createFirstBonusCache() };
}

const questsOf = async (
  rows: readonly Record<string, unknown>[],
  bonuses: readonly Record<string, unknown>[] = [],
) => {
  const view = await memberQuests(homeDeps({ quests: rows, bonuses }), PLAYER, EVENT);
  if (view.kind !== "quests") {
    throw new Error(`not quests: ${view.kind}`);
  }
  return view.categories;
};

/** A row of own_held_answers: an answer in review, changed by `fields`. */
const heldRow = (fields: Record<string, unknown> = {}) => ({
  submission_id: "41",
  quest_id: "photo",
  title_ar: null,
  title_en: "Your stand",
  sent_at: NOW,
  points: "150",
  waiting: true,
  ...fields,
});

/** The next quest the quest list names, and the one Home names, over the same rows. */
const both = async (rows: Rows) => {
  const view = await memberQuests(homeDeps(rows), PLAYER, EVENT);
  const home = await readHome(homeDeps(rows), PLAYER, EVENT);
  return [view.kind === "quests" ? view.upNextId : view.kind, home?.upNext?.questId ?? null];
};

describe("the next quest (ADR-845)", () => {
  const photo = questRow({ quest_id: "photo", type: "submission", title_en: "Your stand" });
  it("is one and the same on Home and in the quest list", async () => {
    const quests = [photo, questRow({ quest_id: "second", points: 90 })];
    const soon = questRow({ quest_id: "flash", flash_closes_at: new Date(NOW.getTime() + 60_000) });
    expect(await both({ quests })).toEqual(["photo", "photo"]);
    expect(await both({ quests: [...quests, soon] })).toEqual(["flash", "flash"]);
    expect(
      await both({ quests: [...quests, soon], standing: { focus_quest_id: "second" } }),
    ).toEqual(["second", "second"]);
    expect(await both({ quests, held: [heldRow()] })).toEqual(["second", "second"]);
    expect(await both({ quests, held: [heldRow({ waiting: false })] })).toEqual([
      "second",
      "second",
    ]);
    expect(await both({ quests: [photo], held: [heldRow()] })).toEqual([null, null]);
    expect(await both({ quests, standing: { status_now: "scheduled" } })).toEqual([null, null]);
  });

  it("counts the answers in review of each quest with what they will pay, and leaves a refused one out", async () => {
    const quests = [photo, questRow({ quest_id: "text", type: "submission" }), questRow()];
    const view = await memberQuests(
      homeDeps({ quests, held: [heldRow(), heldRow({ quest_id: "text", waiting: false })] }),
      PLAYER,
      EVENT,
    );
    expect(
      view.kind === "quests" &&
        view.categories.flatMap((category) =>
          category.quests.map((quest) => [quest.waiting, quest.waitingPoints]),
        ),
    ).toEqual([
      [1, 150],
      [0, null],
      [0, null],
    ]);
  });

  it("says when the event begins and ends, and which steps the team skipped", async () => {
    const [starts_at, ends_at] = [
      new Date("2026-11-01T09:00:00Z"),
      new Date("2026-11-01T19:00:00Z"),
    ];
    const quests = [questRow({ skipped: true }), questRow({ quest_id: "q2" })];
    const view = await memberQuests(
      homeDeps({ quests, standing: { starts_at, ends_at } }),
      PLAYER,
      EVENT,
    );
    expect(view).toMatchObject({
      event: { statusNow: "live", startsAt: starts_at, endsAt: ends_at },
      categories: [{ quests: [{ skipped: true }, { skipped: false }] }],
    });
  });

  it("asks for the answers only when the event has a quest that takes them", async () => {
    // The fake database would answer this row for any question about answers.
    expect(await both({ quests: [questRow()], held: [heldRow({ quest_id: "q1" })] })).toEqual([
      "q1",
      "q1",
    ]);
  });

  it("carries what Home shows of it, a quiz with all it can pay", async () => {
    const quiz = questRow({
      quest_id: "quiz",
      type: "quiz",
      quiz_max_points: 40,
      place_ar: "القاعة ب",
      minutes: 15,
      difficulty: "hard",
      tip_en: "Go early",
    });
    expect((await readHome(homeDeps({ quests: [quiz] }), PLAYER, EVENT))?.upNext).toEqual({
      questId: "quiz",
      title: { ar: null, en: "Quest" },
      points: 10,
      type: "quiz",
      quizMaxPoints: 40,
      placeName: { ar: "القاعة ب", en: null },
      minutes: 15,
      submission: null,
    });
  });
});

describe("the status a player's play is judged by (ADR-159)", () => {
  it("plays a draft or scheduled event as live for a rehearsal account only", () => {
    expect(playStatus("draft", true)).toBe("live");
    expect(playStatus("scheduled", true)).toBe("live");
    expect(playStatus("draft", false)).toBe("draft");
    expect(playStatus("scheduled", false)).toBe("scheduled");
    expect(playStatus("ended", true)).toBe("ended");
    expect(playStatus("archived", true)).toBe("archived");
  });
});

describe("a member's quests as the database lists them", () => {
  it("gives each type its own extra: a passport's steps, a spot, a meet's caps, a game's attempts", async () => {
    const [category] = await questsOf([
      questRow({ quest_id: "passport", type: "passport", steps_done: 1, steps_needed: 3 }),
      questRow({
        quest_id: "spot",
        type: "location",
        place_lat: "24.713600",
        place_lng: "46.675300",
        place_radius_m: 50,
      }),
      questRow({ quest_id: "meet", type: "meet", daily_cap: 5, met_today: 2 }),
      questRow({ quest_id: "game", type: "game", game_left: 2, game_passed: false }),
      questRow({ quest_id: "plain" }),
    ]);
    const extras = category?.quests.map(({ id, steps, place, meet, game }) => ({
      id,
      steps,
      place,
      meet,
      game,
    }));
    const none = { steps: null, place: null, meet: null, game: null };
    expect(extras).toEqual([
      { ...none, id: "passport", steps: { done: 1, needed: 3 } },
      { ...none, id: "spot", place: { lat: 24.7136, lng: 46.6753, radiusM: 50 } },
      { ...none, id: "meet", meet: { dailyCap: 5, today: 2 } },
      { ...none, id: "game", game: { attemptsLeft: 2, passed: false } },
      { ...none, id: "plain" },
    ]);
  });

  it("marks the vote the organizer opens live, and no other quest", async () => {
    const [category] = await questsOf([
      questRow({ quest_id: "live", type: "vote", live_poll: true }),
      questRow({ quest_id: "vote", type: "vote" }),
    ]);
    expect(category?.quests.map(({ id, livePoll }) => [id, livePoll])).toEqual([
      ["live", true],
      ["vote", false],
    ]);
  });

  it("gives no extra when any one of its columns is missing", async () => {
    const [category] = await questsOf([
      questRow({ quest_id: "steps", steps_done: 1 }),
      questRow({ quest_id: "steps2", steps_needed: 3 }),
      questRow({ quest_id: "lat", place_lat: "1", place_lng: "2" }),
      questRow({ quest_id: "radius", place_lng: "2", place_radius_m: 5 }),
      questRow({ quest_id: "cap", daily_cap: 5 }),
      questRow({ quest_id: "met", met_today: 1 }),
      questRow({ quest_id: "left", game_left: 2 }),
      questRow({ quest_id: "gamezero", game_left: 0, game_passed: true }),
    ]);
    expect(
      category?.quests.map(({ id, steps, place, meet, game }) => ({
        id,
        steps,
        place,
        meet,
        game,
      })),
    ).toEqual([
      ...["steps", "steps2", "lat", "radius", "cap", "met", "left"].map((id) => ({
        id,
        steps: null,
        place: null,
        meet: null,
        game: null,
      })),
      {
        id: "gamezero",
        steps: null,
        place: null,
        meet: null,
        game: { attemptsLeft: 0, passed: true },
      },
    ]);
  });

  it("gives a quest's first-N bonus with the cached left and the player's own place; none without one (T-313)", async () => {
    const [category] = await questsOf(
      [
        questRow({
          quest_id: "mine",
          first_bonus_points: 7,
          first_bonus_slots: 5,
          first_bonus_place: 2,
        }),
        questRow({ quest_id: "open", first_bonus_points: 9, first_bonus_slots: 3 }),
        questRow({ quest_id: "unseen", first_bonus_points: 4, first_bonus_slots: 8 }),
        questRow({ quest_id: "plain" }),
      ],
      [
        { quest_id: "mine", points: 7, slots: 5, free: 1, given: 4, real_given: 4 },
        { quest_id: "open", points: 9, slots: 3, free: 0, given: 3, real_given: 3 },
      ],
    );
    expect(category?.quests.map((quest) => [quest.id, quest.firstBonus])).toEqual([
      ["mine", { points: 7, slots: 5, left: 1, mine: { place: 2 } }],
      ["open", { points: 9, slots: 3, left: 0, mine: null }],
      ["unseen", { points: 4, slots: 8, left: 8, mine: null }],
      ["plain", null],
    ]);
  });

  it("names an item in the languages written, and none when neither is", async () => {
    const [category] = await questsOf([
      questRow({ quest_id: "en", item_en: "Badge", bonus_item_ar: "وسام" }),
      questRow({ quest_id: "ar", item_ar: "وسام" }),
      questRow({ quest_id: "none" }),
    ]);
    expect(category?.quests.map((quest) => quest.item)).toEqual([
      { ar: null, en: "Badge" },
      { ar: "وسام", en: null },
      null,
    ]);
    expect(category?.bonus.item).toEqual({ ar: "وسام", en: null });
  });

  it("names the category that unlocks another, and none for a category open to all", async () => {
    const categories = await questsOf([
      questRow({
        category_id: "second",
        unlock_after: "first",
        unlock_after_name_ar: "الأولى",
        unlock_after_name_en: "First",
      }),
      questRow({ category_id: "first", quest_id: "q2" }),
    ]);
    expect(categories.map((category) => [category.id, category.unlockAfter])).toEqual([
      ["second", { id: "first", name: { ar: "الأولى", en: "First" } }],
      ["first", null],
    ]);
  });
});

/** The caller's own first place in event_results, with its prize's redemption in this status. */
const result = (status: string) => ({
  rank: 1,
  username: "sara_k",
  avatar: "falcon",
  score: 90,
  prize_kind: "item",
  prize_name_ar: null,
  prize_name_en: "Hoodie",
  mine: true,
  redemption_id: "7",
  redemption_status: status,
  claim_until: null,
});

describe("the event home's switches and prize", () => {
  it("counts a switch the configuration does not name as on", async () => {
    expect(await readHome(homeDeps({}), PLAYER, EVENT)).toMatchObject({
      rankingOn: true,
      goal: null,
    });
  });

  it("shows the revealed rank prize while it waits at the desk, and not once handed over", async () => {
    const ended = { status_now: "ended" };
    const waiting = await readHome(
      homeDeps({ standing: ended, results: [result("reserved")] }),
      PLAYER,
      EVENT,
    );
    expect(waiting?.win).toMatchObject({ rank: 1, redemptionId: "7", status: "reserved" });
    const collected = await readHome(
      homeDeps({ standing: ended, results: [result("handed_over")] }),
      PLAYER,
      EVENT,
    );
    expect(collected?.win).toBeNull();
  });

  it("flags the App Review reviewer only, and carries no key for anyone else (T-710b)", async () => {
    const flagged = await readHome(homeDeps({ reviewDemo: true }), PLAYER, EVENT);
    expect(flagged).toMatchObject({ reviewDemo: true });
    const plain = await readHome(homeDeps({}), PLAYER, EVENT);
    expect(plain).not.toHaveProperty("reviewDemo");
  });

  it("carries the count of unseen help-desk answers for every standing (T-310)", async () => {
    expect((await readHome(homeDeps({ unread: 2 }), PLAYER, EVENT))?.help).toEqual({ unread: 2 });
    const pending = await readHome(
      homeDeps({ standing: { status: "pending" }, unread: 1 }),
      PLAYER,
      EVENT,
    );
    expect(pending).toMatchObject({ standing: { status: "pending" }, help: { unread: 1 } });
  });

  it("carries the event streak while it is on, and none while off or for a pending member (T-405)", async () => {
    const streak = {
      is_on: true,
      days: 3,
      played_today: false,
      closed_today: true,
      bonus_points: 5,
    };
    expect((await readHome(homeDeps({ streak: [streak] }), PLAYER, EVENT))?.streak).toEqual({
      days: 3,
      playedToday: false,
      closedToday: true,
      bonusPoints: 5,
    });
    const off = homeDeps({ streak: [{ ...streak, is_on: false }] });
    expect((await readHome(off, PLAYER, EVENT))?.streak).toBeNull();
    const pending = homeDeps({ standing: { status: "pending" }, streak: [streak] });
    expect((await readHome(pending, PLAYER, EVENT))?.streak).toBeNull();
  });
});

describe("the event home's shop window (T-410, ADR-338)", () => {
  const closes = new Date("2026-11-04T12:00:00Z");
  const shop = (state: string, deskCloses: Date[] | null = null) => [
    { state, closes_at: closes, desk_closes: deskCloses },
  ];
  const hoodie = {
    id: "r1",
    kind: "item",
    name_ar: null,
    name_en: "Hoodie",
    price: 500,
    stock_left: 5,
    per_player_limit: null,
    held_by_me: 0,
    opens_at: null,
    closes_at: null,
    community_lock: null,
  };
  const shopOff = {
    forEvent: async (): Promise<ConfigResult> =>
      ({
        kind: "ok",
        config: { features: { shop: { enabled: false } } },
        etag: "x",
      }) as unknown as ConfigResult,
  } as unknown as SettingsService;

  it("carries the window event_shop gives, with the desk's end before the close", async () => {
    const desk = new Date("2026-11-02T18:00:00Z");
    const home = await readHome(
      homeDeps({ shop: shop("open", [desk]), rewards: [hoodie] }),
      PLAYER,
      EVENT,
    );
    expect(home?.shopWindow).toEqual({
      state: "open",
      closesAt: "2026-11-04T12:00:00.000Z",
      deskEndsAt: "2026-11-02T18:00:00.000Z",
    });
    expect(home?.goal).toMatchObject({ rewardId: "r1", left: 460, shut: null });
  });

  it("drops the goal once the shop has closed, and keeps the balance as a number", async () => {
    const home = await readHome(
      homeDeps({ shop: shop("closed"), rewards: [hoodie] }),
      PLAYER,
      EVENT,
    );
    expect(home?.shopWindow).toMatchObject({ state: "closed", deskEndsAt: null });
    expect(home?.goal).toBeNull();
    expect(home?.standing).toMatchObject({ balance: 40 });
  });

  it("sends no window or goal while the shop switch is off, or without a shop row", async () => {
    const off = await readHome(
      homeDeps({ shop: shop("open"), rewards: [hoodie] }, shopOff),
      PLAYER,
      EVENT,
    );
    expect(off).toMatchObject({ shopWindow: null, goal: null });
    const none = await readHome(homeDeps({ rewards: [hoodie] }), PLAYER, EVENT);
    expect(none).toMatchObject({ shopWindow: null, goal: null });
  });

  it("sends no window to a pending member", async () => {
    const pending = await readHome(
      homeDeps({ standing: { status: "pending" }, shop: shop("open") }),
      PLAYER,
      EVENT,
    );
    expect(pending?.shopWindow).toBeNull();
  });
});

/** A page of the points record: the lines before `beforeId`, or the first page. */
const pageOf = async (rows: Rows, beforeId: string | null = null, limit = 25) => {
  const view = await memberActivity(homeDeps(rows), PLAYER, { eventId: EVENT, beforeId, limit });
  if (view.kind !== "entries") {
    throw new Error(`not entries: ${view.kind}`);
  }
  return view;
};

describe("a member's points record", () => {
  const line = {
    at: NOW,
    score_delta: "5",
    balance_delta: "5",
    title_ar: null,
    title_en: null,
    multiplier: null,
    bonus_slots: null,
    streak_days: null,
    reward_id: null,
  };
  const award = { ...line, id: "2", kind: "award", quest_id: null };
  const quest = {
    ...line,
    id: "1",
    kind: "quest",
    quest_id: "q1",
    title_en: "Quest",
    multiplier: 2,
  };
  it("names the quest of a quest's line, and only the kind of any other line", async () => {
    expect((await pageOf({ activity: [award, quest] })).entries).toMatchObject([
      { id: "2", reason: { type: "award" }, multiplier: null },
      {
        id: "1",
        reason: { type: "quest", questId: "q1", title: { ar: null, en: "Quest" } },
        multiplier: 2,
      },
    ]);
  });

  it("gives every kind its title in both languages, and null to a line with no name", async () => {
    const { entries } = await pageOf({
      activity: [
        award,
        quest,
        { ...line, id: "9", kind: "redemption", quest_id: null, title_ar: "كوب", title_en: "Mug" },
        { ...line, id: "8", kind: "bonus", quest_id: null, title_ar: "الأولى" },
      ],
    });
    expect(entries.map((entry) => entry.title)).toEqual([
      null,
      { ar: "Quest", en: "Quest" },
      { ar: "كوب", en: "Mug" },
      { ar: "الأولى", en: "الأولى" },
    ]);
  });

  it("names the prize a line of the shop is about, and none on any other line", async () => {
    const { entries } = await pageOf({
      activity: [{ ...line, id: "9", kind: "redeem", quest_id: null, reward_id: "r1" }, quest],
      held: [heldRow()],
    });
    expect(entries.map((entry) => [entry.kind, entry.rewardId])).toEqual([
      ["pending", null],
      ["redeem", "r1"],
      ["quest", null],
    ]);
  });

  it("puts what waits for review first, as lines that moved no points, on the first page only", async () => {
    const held = [heldRow(), heldRow({ submission_id: "7", quest_id: "refused", waiting: false })];
    const first = await pageOf({ activity: [award], held });
    expect(first.entries).toHaveLength(2);
    expect(first.entries[0]).toEqual({
      id: "pending-41",
      at: NOW,
      kind: "pending",
      scoreDelta: 0,
      balanceDelta: 0,
      title: { ar: "Your stand", en: "Your stand" },
      points: 150,
      reason: { type: "quest", questId: "photo", title: { ar: null, en: "Your stand" } },
      rewardId: null,
      multiplier: null,
      bonusSlots: null,
      streakDays: null,
    });
    expect(first.entries[1]).not.toHaveProperty("points");
    expect(
      (await pageOf({ activity: [award], held }, "3")).entries.map((entry) => entry.id),
    ).toEqual(["2"]);
  });

  it("counts ledger lines alone for the next page, never a waiting answer", async () => {
    const held = [heldRow()];
    expect((await pageOf({ activity: [award, quest], held }, null, 2)).nextCursor).toBe("1");
    expect((await pageOf({ activity: [award], held }, null, 2)).nextCursor).toBeNull();
    expect((await pageOf({ activity: [], held }, null, 1)).nextCursor).toBeNull();
  });
});
