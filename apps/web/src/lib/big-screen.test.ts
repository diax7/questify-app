import { SCREEN_SCENES_OFFERED } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  SCENES,
  clockParts,
  isEmpty,
  joinCodeOf,
  nextSecondIn,
  percentOf,
  photoAt,
  remainingMs,
  runningOf,
  sceneAnswerOf,
  scenesOf,
  shareOf,
  steadyOffset,
  type RunningScene,
  type SceneAnswer,
} from "#src/lib/big-screen.ts";

const answerOf = (scene: RunningScene, body: object): SceneAnswer => {
  const answer = sceneAnswerOf(scene, body);
  if (answer === undefined) {
    throw new Error("not an answer");
  }
  return answer;
};

describe("reading a scene", () => {
  it("reads the ranking's rows and ignores anything else in them", () => {
    expect(
      sceneAnswerOf("ranking", {
        shut: null,
        rows: [{ place: 1, username: "sara_k", avatar: "fox", score: 120, email: "x@y.z" }, "junk"],
      }),
    ).toEqual({
      scene: "ranking",
      shut: null,
      names: "username",
      rows: [
        { place: 1, username: "sara_k", fullName: null, avatar: "fox", frame: null, score: 120 },
      ],
      recent: null,
    });
    expect(sceneAnswerOf("ranking", { shut: "ranking_off" })).toEqual({
      scene: "ranking",
      shut: "ranking_off",
      names: "username",
      rows: [],
      recent: null,
    });
    expect(sceneAnswerOf("ranking", "no")).toBeUndefined();
  });

  it("reads the full names the scene sent and how the screen names players, and no name from a wrong shape (T-615)", () => {
    expect(
      sceneAnswerOf("ranking", {
        shut: null,
        names: "both",
        rows: [
          { place: 1, username: "sara_k", fullName: "Sara Ahmed", avatar: "fox", score: 5 },
          { place: 2, username: "omar", fullName: 7, avatar: "owl", score: 4 },
          { place: 3, username: "noor", fullName: "  ", avatar: "owl", score: 3 },
        ],
      }),
    ).toMatchObject({
      names: "both",
      rows: [{ fullName: "Sara Ahmed" }, { fullName: null }, { fullName: null }],
    });
    expect(sceneAnswerOf("ranking", { names: "everything", rows: [] })).toMatchObject({
      names: "username",
    });
  });

  it("reads the character a player wears with its frame, and none from a server that knows no frames", () => {
    const rows = [
      { place: 1, username: "sara_k", avatar: "oryx", frame: "frame-07", score: 5 },
      { place: 2, username: "omar", avatar: "owl", frame: null, score: 4 },
      { place: 3, username: "noor", avatar: "chest", score: 3 },
      { place: 4, username: "huda", avatar: 7, frame: 7, score: 2 },
    ];
    const worn = [
      { avatar: "oryx", frame: "frame-07" },
      { avatar: "owl", frame: null },
      { avatar: "chest", frame: null },
      { avatar: "", frame: null },
    ];
    expect(sceneAnswerOf("ranking", { rows })).toMatchObject({ rows: worn });
    const finale = { phase: "reveal", startsAt: "2026-12-24T20:00:00.000Z", winners: rows };
    expect(sceneAnswerOf("finale", { finale })).toMatchObject({ finale: { winners: worn } });
  });

  it("reads a ranking row without a score as places only, never as a score of zero", () => {
    expect(
      sceneAnswerOf("ranking", {
        shut: null,
        rows: [
          { place: 1, username: "sara_k", avatar: "fox" },
          { place: 2, username: "omar", avatar: "owl", score: "120" },
        ],
      }),
    ).toEqual({
      scene: "ranking",
      shut: null,
      names: "username",
      rows: [
        { place: 1, username: "sara_k", fullName: null, avatar: "fox", frame: null, score: null },
        { place: 2, username: "omar", fullName: null, avatar: "owl", frame: null, score: null },
      ],
      recent: null,
    });
  });

  it("reads how many were finished lately as one whole number, and leaves it out otherwise (ADR-855)", () => {
    expect(sceneAnswerOf("ranking", { rows: [], recent: 57 })).toMatchObject({ recent: 57 });
    expect(sceneAnswerOf("ranking", { rows: [], recent: 0 })).toMatchObject({ recent: 0 });
    for (const recent of [undefined, null, -1, 1.5, "57", Number.NaN]) {
      expect(sceneAnswerOf("ranking", { rows: [], recent })).toMatchObject({ recent: null });
    }
  });

  it("reads the join code while the event can be joined, and why not in either word the server uses", () => {
    expect(sceneAnswerOf("join", { shut: null, code: "lantern" })).toEqual({
      scene: "join",
      shut: null,
      code: "LANTERN",
    });
    expect(sceneAnswerOf("join", { shut: "join_off", closed: "join_off" })).toMatchObject({
      shut: "join_off",
      code: null,
    });
    expect(sceneAnswerOf("join", { closed: "event_ended" })).toMatchObject({
      shut: "event_ended",
    });
    for (const code of [undefined, null, "abc", "WITH SPACE", "https://x.test", 1234]) {
      expect(joinCodeOf(code)).toBeNull();
    }
  });

  it("reads the sponsors in their order, with a logo only over https and an unknown tier as a partner", () => {
    expect(
      sceneAnswerOf("sponsors", {
        shut: null,
        sponsors: [
          { name: { ar: "نجد", en: "Najd" }, tier: "platinum", logo: "https://m.test/a.webp" },
          { name: { en: "Wadi" }, tier: "diamond", logo: "http://m.test/b.webp" },
          { name: {}, tier: "gold", logo: null },
          "junk",
        ],
      }),
    ).toEqual({
      scene: "sponsors",
      shut: null,
      sponsors: [
        { name: { ar: "نجد", en: "Najd" }, tier: "platinum", logo: "https://m.test/a.webp" },
        { name: { ar: null, en: "Wadi" }, tier: "partner", logo: null },
      ],
    });
    expect(sceneAnswerOf("sponsors", { sponsors: "none" })).toMatchObject({ sponsors: [] });
  });

  it("shows the photos and logos of the machine the web is tried out on, and of no other without https", () => {
    const here = "http://localhost:3301/v1/media/a.webp";
    const other = "http://localhost.example.test/a.webp";
    const name = { ar: null, en: "Wadi" };
    const sponsors = [here, other].map((logo) => ({ name, tier: "gold", logo }));
    expect(sceneAnswerOf("sponsors", { shut: null, sponsors })).toMatchObject({
      sponsors: [{ logo: here }, { logo: null }],
    });
    const photos = [here, other].map((url) => ({ mediaId: url, url }));
    expect(sceneAnswerOf("photo", { shut: null, photos })).toMatchObject({
      photos: [{ mediaId: here, url: here }],
    });
  });

  it("reads a community goal, with unknown measures and statuses falling back", () => {
    expect(
      sceneAnswerOf("community", {
        shut: null,
        goal: {
          title: { en: "Light the tower" },
          measure: "players",
          target: 100,
          progress: 40,
          status: "reached",
          steps: [
            { threshold: 25, isGoal: false, reached: true },
            { threshold: 100, isGoal: true },
          ],
        },
      }),
    ).toEqual({
      scene: "community",
      shut: null,
      goal: {
        title: { ar: null, en: "Light the tower" },
        measure: "players",
        target: 100,
        progress: 40,
        status: "reached",
        steps: [
          { threshold: 25, isGoal: false, reached: true },
          { threshold: 100, isGoal: true, reached: false },
        ],
      },
    });
    expect(
      sceneAnswerOf("community", { goal: { target: 5, measure: "x", status: "y" } }),
    ).toMatchObject({ goal: { measure: "points", status: "running", progress: 0, steps: [] } });
    expect(sceneAnswerOf("community", { goal: { target: 0 } })).toMatchObject({ goal: null });
  });

  it("reads a poll whose results are shown, and one whose results are held back", () => {
    expect(
      sceneAnswerOf("poll", {
        poll: {
          title: { en: "Pick one" },
          closed: true,
          voters: 3,
          options: [{ text: { en: "Robots" }, votes: 2 }],
        },
      }),
    ).toMatchObject({
      poll: { closed: true, voters: 3, options: [{ text: { ar: null, en: "Robots" }, votes: 2 }] },
    });
    expect(
      sceneAnswerOf("poll", { poll: { title: { en: "Pick" }, voters: 1, options: null } }),
    ).toMatchObject({ poll: { closed: false, options: null } });
    expect(sceneAnswerOf("poll", { shut: null, poll: null })).toMatchObject({ poll: null });
  });

  it("knows the scenes the server offers, in its order", () => {
    expect(SCENES).toEqual(SCREEN_SCENES_OFFERED);
  });

  it("keeps only the scenes this page can run", () => {
    expect(scenesOf(["poll", "photos", 3, "ranking"])).toEqual(["poll", "ranking"]);
    expect(scenesOf(["join", "sponsors"])).toEqual(["join", "sponsors"]);
    expect(scenesOf("poll")).toEqual([]);
    expect(scenesOf(["poll", "finale"])).toEqual(["poll"]);
  });

  it("runs the finale too, last or alone, and nothing else this page does not know", () => {
    expect(runningOf(["poll", "finale", "photos"])).toEqual(["poll", "finale"]);
    expect(runningOf(["finale"])).toEqual(["finale"]);
    expect(runningOf(null)).toEqual([]);
  });
});

describe("reading the finale scene", () => {
  const startsAt = "2026-10-30T20:00:00.000Z";
  const at = Date.parse(startsAt);

  it("reads each phase, the winners with their name and what they wear only", () => {
    expect(
      sceneAnswerOf("finale", { shut: null, finale: { phase: "countdown", startsAt } }, 0),
    ).toEqual({
      scene: "finale",
      shut: null,
      finale: { phase: "countdown", startsAt: at },
      clockOffset: 0,
    });
    expect(sceneAnswerOf("finale", { finale: { phase: "waiting", startsAt } }, 0)).toMatchObject({
      finale: { phase: "waiting" },
    });
    expect(
      sceneAnswerOf(
        "finale",
        {
          finale: {
            phase: "reveal",
            startsAt,
            names: "full_name",
            winners: [
              { place: 1, username: "sara_k", fullName: "Sara Ahmed", avatar: "fox", score: 999 },
              { place: 2, username: null, avatar: "falcon" },
              "junk",
            ],
          },
        },
        0,
      ),
    ).toMatchObject({
      finale: {
        phase: "reveal",
        names: "full_name",
        winners: [
          { place: 1, username: "sara_k", fullName: "Sara Ahmed", avatar: "fox", frame: null },
          { place: 2, username: null, fullName: null, avatar: "falcon", frame: null },
        ],
      },
    });
  });

  it("reads the push with its goal, and waits when the goal cannot be read", () => {
    const goal = { title: { en: "Light the tower" }, target: 100, progress: 40, status: "running" };
    expect(sceneAnswerOf("finale", { finale: { phase: "push", startsAt, goal } }, 0)).toMatchObject(
      {
        finale: { phase: "push", goal: { target: 100, progress: 40 } },
      },
    );
    expect(
      sceneAnswerOf("finale", { finale: { phase: "push", startsAt, goal: null } }, 0),
    ).toMatchObject({ finale: { phase: "waiting" } });
  });

  it("is empty when no finale is set, an unknown phase, a bad time or the screen is shut", () => {
    expect(isEmpty(answerOf("finale", { finale: null }))).toBe(true);
    expect(isEmpty(answerOf("finale", { finale: { phase: "dance", startsAt } }))).toBe(true);
    expect(isEmpty(answerOf("finale", { finale: { phase: "waiting", startsAt: "soon" } }))).toBe(
      true,
    );
    expect(isEmpty(answerOf("finale", { shut: "feature_off" }))).toBe(true);
    expect(isEmpty(answerOf("finale", { finale: { phase: "waiting", startsAt } }))).toBe(false);
  });

  it("keeps the server clock: the offset is its time minus this page's on arrival", () => {
    const read = sceneAnswerOf("finale", { serverNow: "2026-10-30T19:59:00.000Z" }, at - 30_000);
    expect(read).toMatchObject({ clockOffset: -30_000 });
    expect(sceneAnswerOf("finale", { serverNow: "never" }, 5)).toMatchObject({ clockOffset: 0 });
  });
});

describe("whose turn it is on the photo wall", () => {
  const photos = ["a", "b", "c"].map((id) => ({ mediaId: id, url: `https://m/${id}` }));
  const order = (failed: readonly string[]) =>
    [0, 1, 2, 3, 4].map((count) => photoAt(photos, new Set(failed), count));

  it("goes round, and gives the turn of a photo that did not load to the next", () => {
    expect(order([])).toEqual([0, 1, 2, 0, 1]);
    expect(order(["https://m/b"])).toEqual([0, 2, 2, 0, 2]);
    expect(order(["https://m/a", "https://m/c"])).toEqual([1, 1, 1, 1, 1]);
  });

  it("names none when no photo loads, or there is none", () => {
    expect(order(photos.map((one) => one.url))).toEqual([-1, -1, -1, -1, -1]);
    expect(photoAt([], new Set(), 3)).toBe(-1);
  });
});

describe("the countdown", () => {
  it("counts down on the server clock and stops at zero", () => {
    expect(remainingMs(10_000, 0, 4000)).toBe(6000);
    expect(remainingMs(10_000, -2000, 4000)).toBe(8000);
    expect(remainingMs(10_000, 0, 12_000)).toBe(0);
  });

  it("moves on when a whole second is left, so every number stands for one second", () => {
    expect(nextSecondIn(9437)).toBe(437);
    expect(nextSecondIn(9000)).toBe(1000);
    expect(nextSecondIn(0)).toBe(1000);
  });

  it("keeps the server's clock when an answer was slow, and follows a clock that was set", () => {
    // Known to 90 s; an answer that travelled for 700 ms reads as 89.3 s, which is the same clock.
    expect(steadyOffset(90_000, 89_300, 700)).toBe(90_000);
    // The first answer was the slow one: a quick one is nearer the truth.
    expect(steadyOffset(89_300, 89_980, 20)).toBe(89_980);
    // The clock of this page was set, back or forth.
    expect(steadyOffset(90_000, 95_000, 20)).toBe(95_000);
    expect(steadyOffset(90_000, 60_000, 20)).toBe(60_020);
  });

  it("shows hours, minutes and seconds as Western digits of two places, rounding the last second up", () => {
    expect(clockParts(3_725_000)).toEqual({ hours: "01", minutes: "02", seconds: "05" });
    expect(clockParts(59_001)).toEqual({ hours: "00", minutes: "01", seconds: "00" });
    expect(clockParts(0)).toEqual({ hours: "00", minutes: "00", seconds: "00" });
    expect(clockParts(-5)).toEqual({ hours: "00", minutes: "00", seconds: "00" });
    expect(clockParts(100 * 3_600_000).hours).toBe("100");
  });
});

describe("what is empty (ADR-855)", () => {
  it("is every scene that is shut or has nothing in it, a ranking without a player too", () => {
    const row = { place: 1, username: "sara_k", avatar: "fox", score: 1 };
    expect(isEmpty(answerOf("ranking", { rows: [] }))).toBe(true);
    expect(isEmpty(answerOf("ranking", { rows: [row] }))).toBe(false);
    expect(isEmpty(answerOf("ranking", { shut: "feature_off", rows: [row] }))).toBe(true);
    expect(isEmpty(answerOf("join", { code: "LANTERN" }))).toBe(false);
    expect(isEmpty(answerOf("join", { closed: "join_off", code: "LANTERN" }))).toBe(true);
    expect(isEmpty(answerOf("join", {}))).toBe(true);
    expect(isEmpty(answerOf("sponsors", { sponsors: [] }))).toBe(true);
    expect(isEmpty(answerOf("sponsors", { sponsors: [{ name: { en: "Najd" } }] }))).toBe(false);
    expect(isEmpty(answerOf("community", { goal: null }))).toBe(true);
    expect(isEmpty(answerOf("community", { goal: { target: 5 } }))).toBe(false);
    expect(isEmpty(answerOf("poll", { poll: null }))).toBe(true);
    expect(isEmpty(answerOf("poll", { poll: { voters: 0 } }))).toBe(false);
  });
});

describe("bars", () => {
  it("rounds down to whole percent and stays between 0 and 100", () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5, 3)).toBe(100);
    expect(percentOf(-2, 3)).toBe(0);
    expect(percentOf(4, 0)).toBe(0);
  });

  it("gives a poll option its share of all the votes cast", () => {
    const options = [
      { text: { ar: null, en: "a" }, votes: 3 },
      { text: { ar: null, en: "b" }, votes: 1 },
    ];
    expect(shareOf(3, options)).toBe(75);
    expect(
      shareOf(2, [
        { ...options[0]!, votes: 2 },
        { ...options[1]!, votes: 1 },
      ]),
    ).toBe(67);
    expect(shareOf(0, [{ text: { ar: null, en: "a" }, votes: 0 }])).toBe(0);
  });
});
