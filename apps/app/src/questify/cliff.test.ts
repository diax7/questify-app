import { describe, expect, it } from "vitest";
import { awayFrom, cliffRoom, opensAt, partsAt, sizeAt, stonesFrom } from "#src/questify/cliff.ts";
import { standingOf } from "#src/questify/standing.ts";

const WIDTHS = [320, 390, 480];
/** The calm middle of the painting, in which everything has to stand. */
const calm = (width: number) => [(190 / 1080) * width, (890 / 1080) * width] as const;

describe("the cliff", () => {
  it("is painted without a gap from the summit to the foot", () => {
    for (const width of WIDTHS) {
      const { pieces, height } = cliffRoom(width, 30);
      expect(pieces.map(({ art }) => art)).toEqual([
        "cliff-summit",
        ...Array.from({ length: 4 }, () => "cliff-face"),
        "cliff-foot",
      ]);
      pieces.forEach((piece, index) => {
        const below = pieces[index + 1];
        expect(piece.top + piece.height).toBeGreaterThan(below?.top ?? height - 1);
        expect((below?.top ?? height) - piece.top).toBeGreaterThan(300);
      });
    }
  });

  it("has room for a longer and for a shorter road", () => {
    expect(cliffRoom(390, 50).pieces).toHaveLength(10);
    expect(cliffRoom(390, 6).pieces).toHaveLength(2);
    expect(cliffRoom(390, 1).posts).toHaveLength(1);
    expect(cliffRoom(390, 0).posts).toEqual([]);
  });

  it("puts every post higher than the one before, clear of it and inside the calm middle", () => {
    for (const width of WIDTHS) {
      const room = cliffRoom(width, 30);
      const [left, right] = calm(width);
      room.posts.forEach((post, index) => {
        const size = sizeAt(room, index + 1);
        expect(post.x - size / 2).toBeGreaterThanOrEqual(left);
        expect(post.x + size / 2).toBeLessThanOrEqual(right);
        const next = room.posts[index + 1];
        if (next === undefined) return;
        expect(post.y - next.y).toBeGreaterThan(size);
        expect(Math.hypot(post.x - next.x, post.y - next.y)).toBeGreaterThan(size + 24);
      });
    }
  });

  it("lays stones between two posts and under neither of them, also where the last one is larger", () => {
    for (const width of WIDTHS) {
      const room = cliffRoom(width, 30);
      expect(sizeAt(room, 30)).toBeGreaterThan(sizeAt(room, 29) + 10);
      for (let level = 1; level < 30; level += 1) {
        const stones = stonesFrom(room, level);
        expect(stones.length).toBeGreaterThanOrEqual(1);
        const [mine, next] = [room.posts[level - 1], room.posts[level]];
        for (const { x, y } of stones) {
          expect(Math.hypot(x - (mine?.x ?? 0), y - (mine?.y ?? 0))).toBeGreaterThan(
            sizeAt(room, level) / 2,
          );
          expect(Math.hypot(x - (next?.x ?? 0), y - (next?.y ?? 0))).toBeGreaterThan(
            sizeAt(room, level + 1) / 2,
          );
        }
      }
      expect(stonesFrom(room, 31)).toEqual([]);
    }
  });

  it("leads on from the last post along the ground to the tower", () => {
    for (const width of WIDTHS) {
      const room = cliffRoom(width, 30);
      const { x, y } = room.posts[29] ?? { x: 0, y: 0 };
      const half = sizeAt(room, 30) / 2;
      const stones = stonesFrom(room, 30);
      expect(stones.length).toBeGreaterThanOrEqual(4);
      for (const stone of stones) {
        expect(stone.x).toBeGreaterThan(x + half);
        expect(stone.x).toBeLessThanOrEqual(room.tower.x);
        expect(Math.abs(stone.y - (y + half))).toBeLessThan(4);
      }
    }
  });

  it("stands a lamp on the ground of its post, on the painting, and never behind the words of a title", () => {
    for (const width of WIDTHS) {
      const room = cliffRoom(width, 30);
      for (let level = 1; level <= 30; level += 1) {
        for (const plate of [false, true]) {
          const { thing, lamp, guide, turned } = partsAt(room, level, plate);
          expect(lamp.y + lamp.height).toBeCloseTo(thing.y + thing.height, 5);
          expect(lamp.x).toBeGreaterThan(0);
          expect(lamp.x + lamp.width).toBeLessThan(width);
          // The lamp is on the outer side, the fennec on the one the road goes on to.
          expect(lamp.x > guide.x).toBe(turned);
          const air = turned ? lamp.x - (thing.x + thing.width) : thing.x - (lamp.x + lamp.width);
          if (plate) expect(air).toBeGreaterThan(4);
        }
      }
    }
  });

  it("knows where a post stands to the player", () => {
    expect([10, 11, 12, 13, 14].map((level) => standingOf(level, 12))).toEqual([
      "reached",
      "reached",
      "own",
      "next",
      "later",
    ]);
  });

  it("opens where the player stands and says where that is once they have gone away", () => {
    const room = cliffRoom(390, 30);
    const view = 480;
    // The first and the last level lie at the ends of the page.
    expect(opensAt(room, 1, view)).toBe(room.height - view);
    expect(opensAt(room, 30, view)).toBe(0);
    const top = opensAt(room, 12, view);
    const [mine, next] = [room.posts[11]?.y ?? 0, room.posts[12]?.y ?? 0];
    expect(mine).toBeLessThan(top + view - 100);
    expect(next).toBeGreaterThan(top + 100);
    expect(awayFrom(room, 12, { top, view })).toBeNull();
    expect(awayFrom(room, 12, { top: 0, view })).toBe("down");
    expect(awayFrom(room, 12, { top: room.height - view, view })).toBe("up");
    expect(awayFrom(room, 12, { top: 0, view: 0 })).toBeNull();
  });
});
