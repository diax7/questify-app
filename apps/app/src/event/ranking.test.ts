import { describe, expect, it } from "vitest";
import { MESSAGES, NO_OVERRIDES, createTranslator, type Language } from "@questify/shared";
import type { RankRow, Ranking } from "#src/event/home-api.ts";
import type { Translate } from "#src/i18n/words.ts";
import {
  MEDAL,
  PODIUM_MAX,
  podiumMetrics,
  podiumPlaces,
  rankingRows,
  rowNames,
  withLevel,
} from "#src/event/ranking.ts";

const row = (rank: number, isMe = false): RankRow => ({
  rank,
  username: `player${rank}`,
  fullName: null,
  avatar: "fox",
  score: 1000 - rank,
  isMe,
  hidden: false,
});

const topTen = (meAt?: number) =>
  Array.from({ length: 10 }, (_, index) => row(index + 1, index + 1 === meAt));

const ranking = (rows: RankRow[], me: Ranking["me"]): Ranking => ({
  rows,
  me,
  total: 50,
  today: false,
  scores: true,
  names: "username",
});

describe("rankingRows", () => {
  it("shows the top 10 with the player's own row among them, and no 11th row", () => {
    const shown = rankingRows(
      ranking(topTen(4), {
        rank: 4,
        username: "player4",
        fullName: null,
        avatar: "fox",
        score: 996,
      }),
    );
    expect(shown).toHaveLength(10);
    expect(shown.filter((item) => item.isMe).map((item) => item.rank)).toEqual([4]);
  });

  it("adds the player's own row as an 11th row with their real rank", () => {
    const shown = rankingRows(
      ranking(topTen(), { rank: 37, username: "me", fullName: null, avatar: "owl", score: 12 }),
    );
    expect(shown).toHaveLength(11);
    expect(shown[10]).toMatchObject({ rank: 37, username: "me", avatar: "owl", isMe: true });
  });

  it("adds no 11th row for a player ranked exactly 10th", () => {
    const shown = rankingRows(
      ranking(topTen(10), {
        rank: 10,
        username: "player10",
        fullName: null,
        avatar: "fox",
        score: 990,
      }),
    );
    expect(shown).toHaveLength(10);
    expect(shown[9]?.isMe).toBe(true);
  });

  it("invents no rows for a small event, and none for a player without points", () => {
    const six = topTen().slice(0, 6);
    expect(rankingRows(ranking(six, null))).toHaveLength(6);
    expect(rankingRows(ranking([], null))).toEqual([]);
  });

  it("gives every row how the event names players, and the full name the server sent (T-615)", () => {
    const named: Ranking = {
      ...ranking([{ ...row(1), fullName: "Sara Ahmed" }, row(2)], null),
      names: "both",
    };
    const shown = rankingRows(named);
    expect(shown.map((item) => item.names)).toEqual(["both", "both"]);
    expect(shown.map((item) => item.fullName)).toEqual(["Sara Ahmed", null]);
    const own = rankingRows({
      ...named,
      me: { rank: 30, username: "me", fullName: "Me Myself", avatar: "owl", score: 1 },
    });
    expect(own.at(-1)).toMatchObject({ isMe: true, fullName: "Me Myself", names: "both" });
  });

  it("keeps a player's key when their place changes, so their row can be seen moving", () => {
    const own = { rank: 37, username: "me", fullName: null, avatar: "owl", score: 1 };
    const before = rankingRows(ranking(topTen(), own)).map((item) => item.key);
    const after = rankingRows(
      ranking([{ ...row(1), username: "me", isMe: true }, ...topTen().slice(0, 9)], {
        ...own,
        rank: 1,
      }),
    ).map((item) => item.key);
    expect(new Set(before).size).toBe(11);
    expect(after[0]).toBe(before[10]);
    expect(after[1]).toBe(before[0]);
  });

  it("keeps two hidden players apart, who both come without a name", () => {
    const blocked = (rank: number) => ({ ...row(rank), username: "", hidden: true });
    const keys = rankingRows(ranking([blocked(1), blocked(2), row(3)], null)).map(
      (item) => item.key,
    );
    expect(new Set(keys).size).toBe(3);
  });
});

describe("podiumPlaces", () => {
  const top = [row(1), row(2), row(3)].map((item) => ({
    ...item,
    key: `${item.rank}`,
    names: "username" as const,
  }));

  it("stands second on one side of first and third on the other", () => {
    expect(podiumPlaces(top).map((place) => place?.rank)).toEqual([2, 1, 3]);
  });

  it("leaves a place that nobody holds empty, for a small event", () => {
    expect(podiumPlaces(top.slice(0, 2)).map((place) => place?.rank)).toEqual([2, 1, undefined]);
    expect(podiumPlaces(top.slice(0, 1)).map((place) => place?.rank)).toEqual([
      undefined,
      1,
      undefined,
    ]);
    expect(podiumPlaces([])).toEqual([undefined, undefined, undefined]);
  });
});

/** What the words of a block need: half the medal over them, then the name and the score. */
const words = (name: number, withScore: boolean, scale: number) =>
  MEDAL / 2 + name + (withScore ? 20 : 0) * scale;

describe("podiumMetrics", () => {
  const heights = Array.from({ length: 45 }, (_, step) => 126 + step * 4);
  const scales = [1, 1.3];

  it("keeps everything inside the podium's height, and the words inside their block", () => {
    for (const height of heights) {
      for (const withScore of [true, false]) {
        for (const long of [true, false]) {
          const { first, beside, blocks, name } = podiumMetrics(height, withScore, { long });
          expect(first + blocks[1], `${height} ${withScore} ${long}`).toBeLessThanOrEqual(height);
          expect(beside + blocks[0]).toBeLessThanOrEqual(height);
          expect(beside + blocks[2]).toBeLessThanOrEqual(height);
          expect(blocks[2]).toBeGreaterThanOrEqual(words(name, withScore, 1));
        }
      }
    }
  });

  it("grows the blocks with the phone's text size, so no line is cut", () => {
    for (const scale of scales) {
      const { blocks, name } = podiumMetrics(240, true, { scale });
      expect(name).toBe(40 * scale);
      expect(blocks[2], `${scale}`).toBeGreaterThanOrEqual(words(name, true, scale));
    }
  });

  it("stands first highest and third lowest, and the first has the largest face", () => {
    for (const height of heights) {
      const { first, beside, blocks } = podiumMetrics(height, true);
      expect(blocks[1]).toBeGreaterThan(blocks[0]);
      expect(blocks[0]).toBeGreaterThan(blocks[2]);
      expect(first).toBeGreaterThan(beside);
      expect(beside).toBeGreaterThanOrEqual(33);
    }
  });

  it("gives the names a second line where the faces keep their size", () => {
    expect(podiumMetrics(PODIUM_MAX, true).name).toBe(20);
    expect(podiumMetrics(250, true)).toMatchObject({ name: 40, first: 78 });
  });

  it("makes the faces smaller for a long name, also in the card on Home", () => {
    const { name, first } = podiumMetrics(PODIUM_MAX, true, { long: true });
    expect(name).toBe(40);
    expect(first).toBeGreaterThan(50);
    expect(first).toBeLessThan(podiumMetrics(PODIUM_MAX, true).first);
  });

  it("makes the blocks lower when there are no scores to stand on them", () => {
    expect(podiumMetrics(160, false).blocks[1]).toBeLessThan(podiumMetrics(160, true).blocks[1]);
  });
});

describe("withLevel (T-404d)", () => {
  const translate = createTranslator(MESSAGES, NO_OVERRIDES);
  const tIn =
    (language: Language): Translate =>
    (key, params) =>
      translate(key, language, params);

  it("ends the spoken row with the player's level, in each language's punctuation", () => {
    expect(withLevel("Rank 2, @sara, 90 pts", 7, tIn("en"), "en")).toBe(
      "Rank 2, @sara, 90 pts, Level 7",
    );
    expect(withLevel("المركز 2، @sara", 7, tIn("ar"), "ar")).toBe("المركز 2، @sara، المستوى 7");
  });

  it("leaves a row without a level as it was (an older API sends none)", () => {
    expect(withLevel("Rank 2, @sara", undefined, tIn("en"), "en")).toBe("Rank 2, @sara");
  });

  it("carries a level on the player's own 11th row", () => {
    const shown = rankingRows(
      ranking(topTen(), {
        rank: 37,
        username: "me",
        fullName: null,
        avatar: "owl",
        score: 12,
        level: 9,
      }),
    );
    expect(shown[10]).toMatchObject({ isMe: true, level: 9 });
  });
});

describe("rowNames", () => {
  const sara = { username: "sara_a", fullName: "Sara Ahmed", hidden: false } as const;

  it("names a player the way the event does", () => {
    expect(rowNames({ ...sara, names: "username" })).toEqual({ first: "@sara_a", second: null });
    expect(rowNames({ ...sara, names: "full_name" })).toEqual({
      first: "Sara Ahmed",
      second: null,
    });
    expect(rowNames({ ...sara, names: "both" })).toEqual({
      first: "Sara Ahmed",
      second: "@sara_a",
    });
  });

  it("falls back to the username when the server sent no full name, and names no hidden player", () => {
    expect(rowNames({ ...sara, fullName: null, names: "both" })).toEqual({
      first: "@sara_a",
      second: null,
    });
    expect(rowNames({ ...sara, names: "both", hidden: true })).toBeNull();
  });
});
