import { beforeEach, describe, expect, it } from "vitest";
import { fetchRanking } from "#src/event/home-api.ts";
import { emptyPlaces, noteRank, rankOf } from "#src/event/place.ts";
import { answered, answering } from "#src/testing/answers.ts";

const me = (rank: number) => ({ rank, username: "noura", avatar: "falcon", score: 60 });

/** A ranking whose own row is on this place; null is a player who is not ranked. */
const ranked = (rank: number | null) =>
  answering(answered({ rows: [], total: 12, me: rank === null ? null : me(rank) }));

describe("the place a finished quest starts from", () => {
  beforeEach(emptyPlaces);

  it("is unknown until an answer says it, belongs to one event, and ends with the sign-in", () => {
    noteRank("a", 9);
    expect([rankOf("a"), rankOf("b")]).toEqual([9, null]);
    emptyPlaces();
    expect(rankOf("a")).toBeNull();
  });

  it("is noted by the ranking of the whole event, and taken away from somebody not ranked", async () => {
    await fetchRanking(ranked(9), "a");
    expect(rankOf("a")).toBe(9);
    await fetchRanking(ranked(null), "a");
    expect(rankOf("a")).toBeNull();
  });

  it("stays as it was after today's ranking and after a lost connection", async () => {
    noteRank("a", 9);
    await fetchRanking(ranked(2), "a", "today");
    await fetchRanking(answering({ kind: "network" }), "a");
    expect(rankOf("a")).toBe(9);
  });
});
