import { EMPTY_EQUIPMENT } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { playerRanking } from "#src/ranking/display";
import type { RankingView } from "#src/ranking/ranking";

const view: RankingView = {
  rows: [
    {
      rank: 1,
      username: "sara",
      fullName: "Sara Ahmed",
      avatar: "fox",
      equipment: EMPTY_EQUIPMENT,
      hidden: false,
      level: 4,
      score: 910,
      isMe: false,
    },
    {
      rank: 2,
      username: "omar",
      fullName: null,
      avatar: "owl",
      equipment: EMPTY_EQUIPMENT,
      hidden: false,
      level: 2,
      score: 870,
      isMe: true,
    },
  ],
  me: {
    rank: 2,
    username: "omar",
    fullName: null,
    avatar: "owl",
    equipment: EMPTY_EQUIPMENT,
    level: 2,
    score: 870,
    nextScore: 910,
  },
  total: 42,
  today: true,
  names: "both",
};

describe("playerRanking", () => {
  it("gives the whole ranking, scores included, and says so", () => {
    expect(playerRanking(view, false)).toEqual({ ...view, scores: true });
  });

  it("leaves every score out of the rows and the player's own place, and says so", () => {
    const answer = playerRanking(view, true);
    expect(answer.scores).toBe(false);
    expect(answer.rows.map((row) => Object.keys(row).toSorted())).toEqual([
      ["avatar", "equipment", "fullName", "hidden", "isMe", "level", "rank", "username"],
      ["avatar", "equipment", "fullName", "hidden", "isMe", "level", "rank", "username"],
    ]);
    expect(Object.keys(answer.me ?? {}).toSorted()).toEqual([
      "avatar",
      "equipment",
      "fullName",
      "level",
      "rank",
      "username",
    ]);
    expect(JSON.stringify(answer)).not.toMatch(/910|870|score"/i);
  });

  it("keeps the places, the players, the total and today's flag", () => {
    expect(playerRanking(view, true)).toEqual({
      rows: [
        {
          rank: 1,
          username: "sara",
          fullName: "Sara Ahmed",
          avatar: "fox",
          equipment: EMPTY_EQUIPMENT,
          hidden: false,
          level: 4,
          isMe: false,
        },
        {
          rank: 2,
          username: "omar",
          fullName: null,
          avatar: "owl",
          equipment: EMPTY_EQUIPMENT,
          hidden: false,
          level: 2,
          isMe: true,
        },
      ],
      me: {
        rank: 2,
        username: "omar",
        fullName: null,
        avatar: "owl",
        equipment: EMPTY_EQUIPMENT,
        level: 2,
      },
      total: 42,
      today: true,
      names: "both",
      scores: false,
    });
  });

  it("handles an empty ranking and a player who is not ranked", () => {
    const empty: RankingView = { rows: [], me: null, total: 0, today: false, names: "username" };
    expect(playerRanking(empty, true)).toEqual({ ...empty, scores: false });
    expect(playerRanking(empty, false)).toEqual({ ...empty, scores: true });
  });
});
