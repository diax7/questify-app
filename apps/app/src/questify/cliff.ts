import type { ArtName } from "#src/art/registry.ts";
import type { Place } from "#src/screens/stage-room.ts";

/**
 * The road of levels up the cliff (ADR-844), in points of its painting, which is 1080 wide. The cliff is painted in pieces
 * that go on into one another; how often the middle one stands there follows from the number of posts on the road. The
 * painting is the same in both languages, so `x` counts from its left edge.
 */
const PAINTED = 1080;
const HIGH = { "cliff-summit": 1500, "cliff-face": 1600, "cliff-foot": 1200 } as const;
/** The last post stands on the summit under the night sky, the first one between the palms. */
const TOP = { x: 500, y: 470 } as const;
const START = { x: 540, fromBelow: 262 } as const;
/** Where the road ends: at the foot of the tower beside the last post. */
const TOWER = { x: 872, y: 572 } as const;
/** About how far one post stands above the other. */
const PITCH = 290;
/** From one wall to the other and back, a little unevenly, as a path goes. */
const SWING = [-178, 156, -142, 178] as const;

/** Half of what stands at a post: the last one, on the summit, is larger. */
const HALF = { post: 80, top: 100 } as const;
/** A lamp on its pole: its lantern hangs over the edge of a picture, but stays `clear` of a title's plate. */
const LAMP = { width: 102, height: 195, beside: 22, clear: 68, flame: 0.2 } as const;
/** How far the light of a lamp reaches. */
const LIGHT = 470;
/** The most the plate of a title takes. */
const PLATE = 350;
/** The fennec: its height, and how far beside a post it stands. */
const GUIDE = { size: 214, beside: 62 } as const;
/** From stone to stone, and the air between a post and the first of them. */
const STEP = 53;
const AIR = 26;

export type Spot = Readonly<{ x: number; y: number }>;
/** A stone of the road, turned the way the road goes there, in degrees. */
export type RoadStone = Spot & Readonly<{ turn: number }>;

export type CliffRoom = Readonly<{
  width: number;
  height: number;
  /** Points of the screen for one of the painting. */
  scale: number;
  pieces: ReadonlyArray<Readonly<{ art: ArtName; top: number; height: number }>>;
  /** The middle of every post, level 1 first. */
  posts: readonly Spot[];
  /** Where the road ends. */
  tower: Spot;
}>;

/** How many times the face stands between the summit and the foot. */
const facesFor = (posts: number): number => {
  const road = (posts - 1) * PITCH;
  const ends = HIGH["cliff-summit"] - TOP.y + HIGH["cliff-foot"] - START.fromBelow;
  return Math.max(0, Math.round((road - ends) / HIGH["cliff-face"]));
};

/** Lays the cliff out for a road with this many posts. */
export function cliffRoom(width: number, posts: number): CliffRoom {
  const scale = width / PAINTED;
  const faces = Array.from({ length: facesFor(posts) }, () => "cliff-face" as const);
  let top = 0;
  const pieces = (["cliff-summit", ...faces, "cliff-foot"] as const).map((art) => {
    const from = top;
    top += HIGH[art];
    const at = Math.floor(from * scale);
    // One point of each lies under the next, so no line of the ground shows between them.
    return { art, top: at, height: Math.ceil(top * scale) + 1 - at };
  });
  const start = top - START.fromBelow;
  const pitch = posts > 1 ? (start - TOP.y) / (posts - 1) : 0;
  const xOf = (post: number): number => {
    if (post === 0) return START.x;
    return post === posts - 1 ? TOP.x : PAINTED / 2 + (SWING[post % SWING.length] ?? 0);
  };
  return {
    width,
    height: Math.ceil(top * scale),
    scale,
    pieces,
    posts: Array.from({ length: posts }, (_, post) => ({
      x: xOf(post) * scale,
      y: (start - post * pitch) * scale,
    })),
    tower: { x: TOWER.x * scale, y: TOWER.y * scale },
  };
}

/** How large what stands at a post is. */
export const sizeAt = ({ posts, scale }: CliffRoom, level: number): number =>
  Math.round(2 * (level === posts.length ? HALF.top : HALF.post) * scale);

const boxAt = ({ x, y }: Spot, width: number, height: number): Place => ({
  x: x - width / 2,
  y: y - height / 2,
  width,
  height,
});

/** What a post of the road is made of, each part in its place. */
export type PostParts = Readonly<{
  /** The most that what stands here may take: a picture, or the plate of a title. */
  thing: Place;
  lamp: Place;
  /** The lantern hangs towards the road: on the far side its picture is turned. */
  turned: boolean;
  /** The light around its flame. */
  light: Place;
  /** Where the fennec stands when the player is here. */
  guide: Place;
}>;

/** Lays one post out. `plate`: a title hangs here, which is wide and low. Everything stands on the same ground. */
export function partsAt(room: CliffRoom, level: number, plate: boolean): PostParts {
  const { scale } = room;
  const { x, y } = room.posts[level - 1] ?? { x: 0, y: 0 };
  const turned = x > room.width / 2 + 1;
  const out = turned ? 1 : -1;
  const size = sizeAt(room, level);
  const wide = plate ? PLATE * scale : size;
  const foot = y + size / 2;
  const [width, height] = [LAMP.width * scale, LAMP.height * scale];
  const beside = (plate ? LAMP.clear : LAMP.beside) * scale;
  const lamp = { x: x + out * (wide / 2 + beside), y: foot - height / 2 };
  const guide = GUIDE.size * scale;
  return {
    thing: boxAt({ x, y }, wide, size),
    lamp: boxAt(lamp, width, height),
    turned,
    light: boxAt({ x: lamp.x - out * LAMP.flame * width, y: lamp.y }, LIGHT * scale, LIGHT * scale),
    guide: boxAt(
      { x: x - out * (wide / 2 + GUIDE.beside * scale), y: foot - guide / 2 },
      guide,
      guide,
    ),
  };
}

const between = (one: Spot, two: Spot): number => Math.hypot(two.x - one.x, two.y - one.y);

/** The line of the road from one post to the next: it leaves along a ledge, climbs, and comes in along the next. */
const lineOf = (from: Spot, to: Spot, parts: number): readonly Spot[] =>
  Array.from({ length: parts + 1 }, (_, part) => {
    const way = part / parts;
    return {
      x: from.x + (to.x - from.x) * way,
      y: from.y + (to.y - from.y) * way * way * (3 - 2 * way),
    };
  });

/** From where to where the stones behind a post go, and how much air they leave at both ends. */
function wayFrom(room: CliffRoom, level: number) {
  const [post, next] = [room.posts[level - 1], room.posts[level]];
  if (post === undefined) return null;
  const half = sizeAt(room, level) / 2;
  const air = AIR * room.scale;
  if (next === undefined)
    return { from: { ...post, y: post.y + half }, to: room.tower, after: half + air, before: 0 };
  return { from: post, to: next, after: half + air, before: sizeAt(room, level + 1) / 2 + air };
}

/** The stones from a level's post to the one after it, and from the last one to the tower, as they are walked. */
export function stonesFrom(room: CliffRoom, level: number): readonly RoadStone[] {
  const way = wayFrom(room, level);
  if (way === null) return [];
  const { from, to, after, before } = way;
  const line = lineOf(from, to, 64).filter(
    (spot) => between(from, spot) >= after && between(spot, to) >= before,
  );
  const reach: number[] = [];
  line.forEach((spot, index) => {
    const last = line[index - 1];
    reach.push(last === undefined ? 0 : (reach[index - 1] ?? 0) + between(last, spot));
  });
  const long = reach.at(-1) ?? 0;
  const step = STEP * room.scale;
  const count = line.length === 0 ? 0 : Math.floor(long / step) + 1;
  const first = (long - (count - 1) * step) / 2;
  return Array.from({ length: count }, (_, stone) => {
    const at = Math.max(
      1,
      reach.findIndex((far) => far >= first + stone * step),
    );
    const [spot, last] = [line[at] ?? from, line[at - 1] ?? from];
    const turn = (Math.atan2(spot.y - last.y, spot.x - last.x) * 180) / Math.PI;
    return { ...spot, turn: Math.round(turn) };
  });
}

/** Where the page opens: the player's own post and the one after it are in the middle of what is seen. */
export function opensAt(room: CliffRoom, level: number, view: number): number {
  const mine = room.posts[Math.min(level, room.posts.length) - 1];
  if (mine === undefined) return 0;
  const next = room.posts[level] ?? mine;
  const middle = (mine.y + next.y) / 2;
  return Math.round(Math.min(Math.max(0, middle - view / 2), Math.max(0, room.height - view)));
}

/** Where the player's own place is when none of it can be seen: further up the road, or further down. */
export function awayFrom(
  room: CliffRoom,
  level: number,
  { top, view }: Readonly<{ top: number; view: number }>,
): "up" | "down" | null {
  const mine = room.posts[Math.min(level, room.posts.length) - 1];
  if (mine === undefined || view === 0) return null;
  const next = room.posts[level] ?? mine;
  if (mine.y < top) return "up";
  return next.y > top + view ? "down" : null;
}
