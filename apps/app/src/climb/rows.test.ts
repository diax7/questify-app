import { draw, stylesIn, type Look } from "#src/testing/draw.ts";
import { DEFAULT_TERMS } from "@questify/shared";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ClimbRow } from "#src/climb/ClimbRow.tsx";
import { placeColumn, scoreColumn } from "#src/climb/columns.ts";
import type { NextPlace } from "#src/climb/next-place.ts";
import type { ShownRow } from "#src/event/ranking.ts";
import { Podium } from "#src/event/RankingPodium.tsx";

vi.mock("expo-router", () => ({ router: {} }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair" }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => "coin",
}));

const player = (rank: number, more: Partial<ShownRow> = {}): ShownRow => ({
  key: `p${rank}`,
  rank,
  username: `player_${rank}`,
  fullName: null,
  names: "username",
  avatar: "falcon",
  equipment: { character: null, title: null, frame: null },
  score: 500 - rank,
  level: 3,
  isMe: false,
  hidden: false,
  ...more,
});

function rowIn(row: ShownRow, look: Look = {}, next: NextPlace | null = null): string {
  const { language = "en" } = look;
  const columns = {
    places: placeColumn([row.rank], language),
    scores: scoreColumn([row], language),
  };
  const [higher, way] = next === null ? [0, undefined] : [10, { next, there: true }];
  const place = { place: row.rank, climbed: 0, ...(way === undefined ? {} : { way }) };
  return draw(h(ClimbRow, { row, seat: 40, higher, columns, ...place }), look);
}
const podiumIn = (top: readonly ShownRow[], climbed = 0): string =>
  draw(h(Podium, { top, height: 200, withScores: top[0]?.score !== null, climbed }));

/** What a browser calls a part that is named by what stands in it: its words and the names of its pictures, in order. */
function calledIn(html: string): string {
  const said: string[] = [];
  /** How deep it is inside a part that is hidden, or that has a name of its own. */
  let inside = 0;
  for (const [token] of html.matchAll(/<[^>]*>|[^<]+/gu)) {
    if (!token.startsWith("<")) said.push(inside === 0 ? token : "");
    else if (token.startsWith("</")) inside = Math.max(0, inside - 1);
    else if (inside > 0) inside += 1;
    else {
      const name = /(?=.*role="img").*aria-label="([^"]*)"/u.exec(token)?.[1];
      said.push(name ?? "");
      if (name !== undefined || token.includes('aria-hidden="true"')) inside = 1;
    }
  }
  const words = said.join(" ").replaceAll(/[\u2066-\u2069\u200B]/gu, "");
  return words.replaceAll(/\s+/gu, " ").trim();
}

describe("a player in a browser, which reads what stands in a row", () => {
  it("is called by their place first, and by whose row it is", () => {
    expect(calledIn(rowIn(player(5)))).toBe("Rank 5 @player_5 Level 3 495");
    expect(calledIn(rowIn(player(5, { isMe: true })))).toBe("Rank 5, you @player_5 Level 3 495");
    expect(calledIn(rowIn(player(1, { isMe: true }), { language: "ar" }))).toBe(
      "المركز 1، أنت @player_1 المستوى 3 499",
    );
  });

  it("is one of the first three by their place, which stands there as a medal", () => {
    const top = [player(1), player(2, { isMe: true }), player(3, { hidden: true })];
    expect(calledIn(podiumIn(top))).toBe(
      "Rank 2, you @player_2 498 Rank 1 @player_1 499 Rank 3 Hidden name 497",
    );
  });
});

const wide = (width: number) => () =>
  Dimensions.set({ window: { width, height: 844, scale: 1, fontScale: 1 } } as never);

const next = { place: 7, points: 86 };

describe("the player's own row while the event runs", () => {
  beforeAll(wide(390));
  afterAll(wide(0));
  const own = player(8, { isMe: true });

  it("says what is missing to the next place, in the event's points", () => {
    expect(calledIn(rowIn(own, {}, next))).toBe(
      "Rank 8, you @player_8 Points 86 to place 7 Level 3 492",
    );
    expect(calledIn(rowIn(own, { language: "ar" }, next))).toContain("نقاط 86 للمركز 7");
  });

  it("says it in the place of the title they wear, and then nothing is cut", () => {
    const name = { en: "Keeper of the lamp", ar: "حارس الفانوس" };
    const title = { id: "keeper", kind: "title", name, visualKey: null } as const;
    const worn: ShownRow = { ...own, equipment: { character: null, title, frame: null } };
    expect(calledIn(rowIn(worn, {}, next))).not.toContain("Keeper");
    wide(320)();
    expect(calledIn(rowIn(worn, {}, { place: 7, points: 9_999_999 }))).toContain("Keeper");
  });
});

const roomOf = (rank: number): string | undefined =>
  /role="img"[^>]*style="[^"]*width:(\d+)px/u.exec(rowIn(player(rank)))?.[1];

describe("a player's place", () => {
  it("has room for all of its number", () => {
    // Measured in a browser: 36 points for the widest of three digits, 40 for "8,888" in its smaller letters.
    expect(Number(roomOf(248))).toBeGreaterThanOrEqual(36);
    expect(Number(roomOf(8888))).toBeGreaterThanOrEqual(40);
    expect(Number(roomOf(10))).toBe(34);
  });
});

const nameIn = (more: Partial<ShownRow>, look?: Look) =>
  stylesIn(rowIn(player(5, more), look)).find((style) => "-webkit-line-clamp" in style) ?? {};

describe("a player's name", () => {
  const arabic = { fullName: "محمد القحطاني", names: "full_name" } as const;

  it("has room under its last line for the dots of a final letter, which takes none of the step", () => {
    const { "padding-bottom": under, "margin-bottom": back } = nameIn(arabic);
    expect(under).toBe("3px");
    expect(back).toBe("-3px");
  });

  it("begins on the page's own side, whichever way it runs itself", () => {
    expect(nameIn(arabic)).toMatchObject({ direction: "rtl", "text-align": "left" });
    expect(nameIn({}, { language: "ar" })).toMatchObject({
      direction: "ltr",
      "text-align": "right",
    });
  });
});

describe("an event that shows places only", () => {
  const places = [player(1, { score: null }), player(2, { score: null, isMe: true })];

  it("still says on the podium how far the player came up", () => {
    expect(podiumIn(places, 4)).toContain('data-testid="climbed"');
    expect(podiumIn(places)).not.toContain('data-testid="climbed"');
  });

  it("has the level on the picture, where no one takes it for a score", () => {
    const html = rowIn(player(4, { score: null }));
    expect(html).toContain('data-testid="face-level"');
    expect(html).not.toContain('data-testid="level-badge"');
    expect(calledIn(html)).toBe("Rank 4 Level 3 @player_4");
    expect(rowIn(player(4))).not.toContain('data-testid="face-level"');
  });
});

const both = { names: "both", fullName: "Sara Ali" } as const;
const ownCalled = (fullName: string): string =>
  rowIn(player(8, { ...both, fullName, isMe: true }), {}, next);

describe("a row of an event that shows both names", () => {
  beforeAll(wide(390));
  afterAll(wide(0));

  it("has the username under the name, on a low step too", () => {
    const html = rowIn(player(5, both));
    expect(calledIn(html)).toBe("Rank 5 Sara Ali @player_5 Level 3 495");
  });

  it("has them in one line, which runs the page's way, where the next place stands under them", () => {
    const html = ownCalled("سارة");
    expect(calledIn(html)).toBe("Rank 8, you سارة · @player_8 Points 86 to place 7 Level 3 492");
    expect(stylesIn(html).map(({ direction }) => direction)).not.toContain("rtl");
  });

  it("has the name alone where one line does not hold both, so that none ends in a dot", () => {
    const html = ownCalled("Abdulrahman bin Mohammed Alqahtani");
    expect(calledIn(html)).toContain("Alqahtani Points 86 to place 7");
  });
});

describe("the podium of an event that shows both names", () => {
  beforeAll(wide(390));
  afterAll(wide(0));
  const top = [player(1, both), player(2, both), player(3, { ...both, fullName: null })];

  it("has each on a line of its own, without a dot between them", () => {
    const html = podiumIn(top);
    expect(html).not.toContain("·");
    expect(calledIn(html)).toBe(
      "Rank 2 Sara Ali @player_2 498 Rank 1 Sara Ali @player_1 499 Rank 3 @player_3 497",
    );
  });

  it("shows the number of each place, which a screen reader has from the medal", () => {
    const numbers = [...podiumIn(top).matchAll(/>([123])</gu)].map(([, number]) => number);
    expect(numbers).toEqual(["2", "1", "3"]);
  });
});
