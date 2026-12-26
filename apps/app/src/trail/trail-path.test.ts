import { describe, expect, it } from "vitest";
import { aQuest, aStage } from "#src/testing/quests.ts";
import {
  BAND,
  NEXT_DISC,
  centreOf,
  lanes,
  partsOf,
  roadAhead,
  rowsOf,
  stonesOf,
  type Box,
  type Stage,
  type Stone,
  type TrailRow,
} from "#src/trail/trail-path.ts";

/** The column on a small phone, on a common one, and on a tablet or in a browser. */
const WIDTHS = [284, 354, 480];
const TEXT = [1, 1.2, 1.4];
const up = (one: number, other: number) => one - other;

type Trail = Readonly<{ name: string; stages: readonly Stage[]; nextId: string | null }>;

/** `sizes` quests a stage, the first `done` of them finished and the one after those the next. */
function trail(name: string, sizes: readonly number[], done: number, folded = 0): Trail {
  let count = 0;
  const stages = sizes.map((size, index) => ({
    category: aStage(
      `s${index}`,
      Array.from({ length: size }, () => {
        count += 1;
        return aQuest(`q${count}`, count <= done ? { state: "done", done: 1 } : {});
      }),
    ),
    folded: index < folded,
  }));
  return { name, stages, nextId: done < count ? `q${done + 1}` : null };
}

const TRAILS: readonly Trail[] = [
  trail("one quest", [1], 0),
  trail("six", [4, 2], 2),
  trail("thirteen", [4, 5, 4], 5),
  trail("thirteen, all finished", [4, 5, 4], 13),
  trail("thirteen, none begun", [4, 5, 4], 0),
  trail("sixty", [12, 12, 12, 12, 12], 17),
  trail("sixty, two stages put away", [12, 12, 12, 12, 12], 30, 2),
];

/** Every second stage and every fifth stop has more to say. */
const more = (id: string): number =>
  id.startsWith("s") ? (Number(id.slice(1)) % 2) * 38 : Number(id.slice(1)) % 5 === 0 ? 38 : 0;
const nothingMore = () => 0;
/** As on a trail whose stages have nothing to say but their names: the only one has no sign. */
const signedIn = (stages: readonly Stage[]) => () => stages.length > 1;

const CASES = TRAILS.flatMap((of) => {
  const plan = { ...of, more, signed: signedIn(of.stages), view: 0 };
  return WIDTHS.flatMap((width) => TEXT.map((words) => ({ ...plan, width, words })));
});
/** The same rows without a word more than each needs, at the phone's normal text size. */
const plain = ({ stages, nextId }: Trail, words = 1) =>
  rowsOf({ stages, nextId, words, more: nothingMore, signed: signedIn(stages), view: 0 });

type Case = (typeof CASES)[number];
const heights = (rows: readonly TrailRow[]) => rows.map((row) => row.height);

const laid = (each: Case) => {
  const rows = rowsOf(each);
  return { rows, stones: stonesOf(rows, each.width) };
};

/** What a person reads or presses in a row, and what must not lie under a stone. */
function taken(row: TrailRow, width: number, words: number): Box[] {
  if (row.kind === "stage") return [{ x: 0, y: 14, width, height: row.height - 28 }];
  if (row.kind === "end") return [];
  const parts = partsOf(row, width, words);
  return row.next ? [parts.card, parts.guide, parts.disc] : [parts.words, parts.disc, parts.seal];
}

const within = (box: Box, width: number, height: number): boolean =>
  box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height;

const meets = (a: Box, b: Box): boolean =>
  a.x + a.width > b.x && a.x < b.x + b.width && a.y + a.height > b.y && a.y < b.y + b.height;

/** The room a stone takes: 15 by 10, turned along the road. */
function roomOf({ x, y, turn }: Stone): Box {
  const [cos, sin] = [
    Math.abs(Math.cos((turn * Math.PI) / 180)),
    Math.abs(Math.sin((turn * Math.PI) / 180)),
  ];
  const [width, height] = [15 * cos + 10 * sin, 15 * sin + 10 * cos];
  return { x: x - width / 2, y: y - height / 2, width, height };
}

describe("the rows of the trail", () => {
  it("follow one another without a gap, so a list can find any of them by itself", () => {
    for (const each of CASES) {
      const { rows } = laid(each);
      const ends = rows.map((row) => row.top + row.height);
      expect(rows.map((row) => row.top)).toEqual([12, ...ends.slice(0, -1)]);
      expect(rows.at(-1)?.kind).toBe("end");
    }
  });

  it("lie in the middle of a screen that is higher than the road", () => {
    const { stages, nextId } = trail("", [1], 0);
    const plan = { stages, nextId, words: 1, more: nothingMore, signed: signedIn(stages) };
    const rows = rowsOf({ ...plan, view: 800 });
    const [first, last] = [rows[0], rows.at(-1)];
    expect(first?.top).toBe((800 - 196 - BAND - 236) / 2);
    expect((last?.top ?? 0) + (last?.height ?? 0)).toBe(800 - (first?.top ?? 0));
  });

  it("put a stage away only under a sign, which brings it back", () => {
    const { stages } = trail("", [2, 1], 0, 2);
    const plan = { stages, nextId: null, words: 1, more: nothingMore, view: 0 };
    const kinds = rowsOf({ ...plan, signed: (id) => id === "s1" }).map((row) => row.kind);
    expect(kinds).toEqual(["stop", "stop", "stage", "end"]);
  });

  it("leave the quests of a folded stage out, and go on from side to side where it ends", () => {
    const rows = plain(trail("", [2, 3], 0, 1));
    expect(rows.map((row) => row.kind)).toEqual(["stage", "stage", "stop", "stop", "stop", "end"]);
    expect(rows.flatMap((row) => (row.kind === "stop" ? [row.turn] : []))).toEqual([0, 1, 2]);
  });

  it("give the next stop more room, and whatever has more to say", () => {
    const of = trail("", [2, 3], 0);
    const [stop, next] = [96 + BAND, 196 + BAND];
    expect(heights(plain(of))).toEqual([104, next, stop, 104, stop, stop, stop, 236]);
    const told = { s1: 24, q5: 38, end: 60 };
    const said = (id: string) => told[id as "s1"] ?? 0;
    const plan = { ...of, words: 1, more: said, signed: signedIn(of.stages), view: 0 };
    expect(heights(rowsOf(plan))).toEqual([104, next, stop, 128, stop, stop, stop + 38, 296]);
  });

  it("grow with the phone's text size, but not the strip the road crosses in", () => {
    const rows = plain(trail("", [2], 0), 1.4);
    expect(heights(rows)).toEqual([274 + BAND, 134 + BAND, 330]);
  });
});

describe("the stops", () => {
  it("stand two by two at the sides, further in where there is room for it", () => {
    expect(lanes(284)).toEqual({ 0: 60, 1: 60, 2: 224, 3: 224 });
    expect(lanes(354)).toEqual({ 0: 60, 1: 79, 2: 294, 3: 275 });
    expect(lanes(480)).toEqual({ 0: 60, 1: 86, 2: 420, 3: 394 });
  });

  it("keep every part of theirs inside their row and the column, the lamp post at least on the screen", () => {
    const outside = CASES.flatMap((each) =>
      laid(each).rows.flatMap((row) => {
        if (row.kind !== "stop") return [];
        const { words, card, disc, seal, post, guide } = partsOf(row, each.width, each.words);
        // The column leaves 18 on either side of it, and a lamp has nothing to press.
        const lamp = { ...post, x: post.x + 18 };
        const drawn = row.next ? [card, disc, guide] : [words, disc, seal];
        return [
          ...drawn.filter((box) => !within(box, each.width, row.height)),
          ...(row.next || within(lamp, each.width + 36, row.height) ? [] : [post]),
        ];
      }),
    );
    expect(outside).toEqual([]);
  });

  it("leave a card at least 160 wide and as high as its longest words need", () => {
    for (const each of CASES) {
      const row = laid(each).rows.find((one) => one.kind === "stop" && one.next);
      if (row?.kind !== "stop") continue;
      const { card } = partsOf(row, each.width, each.words);
      expect(card.width).toBeGreaterThanOrEqual(160);
      // Two lines of title, the points, the place and the time grow with the text; the button and the air hardly do.
      expect(card.height).toBeGreaterThanOrEqual((48 + 28 + 20) * each.words + 48 + 40);
    }
  });
});

describe("the road", () => {
  it("lays every stone inside its own row and never on what a person reads", () => {
    const wrong = CASES.flatMap((each) => {
      const { rows, stones } = laid(each);
      return rows.flatMap((row, index) => {
        const boxes = taken(row, each.width, each.words);
        return (stones[index] ?? [])
          .map(roomOf)
          .filter(
            (stone) =>
              !within(stone, each.width, row.height) || boxes.some((box) => meets(stone, box)),
          )
          .map((stone) => ({ on: each.name, width: each.width, words: each.words, index, stone }));
      });
    });
    expect(wrong).toEqual([]);
  });

  it("stays light enough to draw: sixty quests never put more than eighteen stones in a row", () => {
    const rows = plain(trail("", [12, 12, 12, 12, 12], 17));
    const count = (width: number) => stonesOf(rows, width).map((stones) => stones.length);
    expect(rows.reduce((sum, row) => sum + row.height, 0)).toBe(9016);
    expect(Math.max(...count(284))).toBe(9);
    expect(Math.max(...count(354))).toBe(12);
    expect(Math.max(...count(480))).toBe(18);
  });

  it("is lit after a finished stop, and dark after any other", () => {
    const rows = plain(trail("", [3], 1));
    const lit = stonesOf(rows, 354).map((stones) => new Set(stones.map((stone) => stone.lit)));
    expect(lit[0]).toEqual(new Set([true]));
    expect(lit[1]).toEqual(new Set([false]));
  });

  it("is lit from a quest that can be done again, once the fennec does not stand there", () => {
    const again = aStage("s", [aQuest("q1", { repeatCap: 3, done: 1 }), aQuest("q2")]);
    const first = (nextId: string) =>
      stonesOf(plain({ name: "", stages: [{ category: again, folded: false }], nextId }), 354)[0];
    expect(first("q2")?.every(({ lit }) => lit)).toBe(true);
    expect(first("q1")?.some(({ lit }) => lit)).toBe(false);
  });

  it("counts its stones from the stop it leaves, over the edge into the next row", () => {
    const rows = plain(trail("", [3], 1), 1.4).slice(-3);
    const [first = [], second = []] = stonesOf(rows, 354);
    const [into] = second;
    expect(first.map((stone) => stone.step)).toEqual(first.map((_, index) => index));
    expect(into).toMatchObject({ from: first[0]?.from, step: first.length });
    expect(into?.y).toBeLessThan(centreOf(rows[1] as Extract<TrailRow, { kind: "stop" }>));
  });

  it("ends at the gate, and goes under a sign that stands in its way", () => {
    const rows = plain(trail("", [1, 1], 0));
    const stones = stonesOf(rows, 354);
    expect(rows.map((row) => row.kind)).toEqual(["stage", "stop", "stage", "stop", "end"]);
    expect(stones[2]).toEqual([]);
    expect(stones[4]?.every((stone) => stone.x === 177)).toBe(true);
    expect(stones[4]?.length).toBeGreaterThan(0);
  });
});

describe("the road while its quests are on their way", () => {
  const screens = WIDTHS.flatMap((width) => [410, 610, 1000].map((height) => ({ width, height })));

  it.each(screens)("runs dark through $width by $height, and round the lantern", (screen) => {
    const { width, height } = screen;
    const stones = roadAhead(width, height);
    const ys = stones.map(({ y }) => y);
    expect(Math.min(...ys)).toBeLessThan(20);
    expect(Math.max(...ys)).toBeGreaterThan(height - 20);
    expect(stones.every(({ x, lit }) => !lit && x >= 60 && x <= width - 60)).toBe(true);
    const away = stones.map(({ x, y }) => Math.hypot(x - width / 2, y - height / 2)).toSorted(up);
    expect(away[0]).toBeGreaterThan(46);
    // One stone on either side of it, as far away as the other.
    expect(away[1]).toBeLessThan(46 + 19);
    expect(away[1]).toBeCloseTo(away[0] ?? 0, 0);
  });
});

it("a disc and its light fit the room between the fennec and the road", () => {
  const [row] = plain(trail("", [1], 0));
  if (row?.kind !== "stop")
    throw new Error("the first row of a trail of one stage is its first stop");
  const { disc, guide } = partsOf(row, 354, 1);
  expect(guide.y + guide.height).toBeLessThanOrEqual(disc.y + NEXT_DISC / 4);
});
