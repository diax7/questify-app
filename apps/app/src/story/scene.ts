import { GATE, type View } from "#src/story/finish-view.ts";
import { heightOf, type NightStage } from "#src/story/night-stage.ts";
import { wayAlong, wayOver, wayUp, type WayUp } from "#src/story/rising.ts";
import {
  TRAIL_MOST,
  archIn,
  columnIn,
  courseTo,
  roomOf,
  trailTo,
  within,
  type Hung,
  type Room,
} from "#src/story/sky.ts";

/**
 * What hangs in the middle of the sky: a medal under its arch, or at the end of a trail a place, the hourglass of results
 * that are still to come, the seal of a quest or the last lantern itself; or nothing but words.
 */
export type Middle = "medal" | "number" | "time" | "seal" | "lantern" | "nothing";

/** A lantern of the sky: where it hangs in the end, its way there, and how many set out before it. */
export type SkyLight = Readonly<{ spot: Hung; way: WayUp; turn: number }>;

export type Scene = Readonly<{
  /** How many units of the painting one point of the window is. */
  point: number;
  /** Where the medal hangs, or what stands there instead of one. */
  middle: Hung;
  /** How far from the window's upper edge the words begin and end, in points. */
  words: Readonly<{ from: number; to: number }>;
  /** The place for something under all that: how far down it begins, and how wide it may be, in points. */
  under: Readonly<{ from: number; wide: number }>;
  lights: readonly SkyLight[];
  /** The lantern that itself hangs in the middle: the first one to leave the gate. */
  lead: SkyLight | null;
  /** The way they went, for lanterns that follow a trail. */
  sparks: readonly Hung[];
}>;

/** The air under what hangs in the middle and under words, and between words and what hangs under them. */
const AIR = 10;
const UNDER = 26;
/** How high a medal is, and what stands at the end of a trail, in points and as a share of the window's width. */
const MEDAL = { least: 126, most: 156, share: 0.4 } as const;
const GOAL = { least: 84, most: 132, share: 0.33 } as const;
/** A lantern at the gate, in points. */
const FAR = 12;

/** What the evening came to hangs in the middle of the free sky with its words under it; the words alone stand there. */
function honoured({ x, wide, top, foot, point }: Room, words: number): Hung {
  const size = within(wide * MEDAL.share, MEDAL.least * point, MEDAL.most * point);
  const free = foot - top - size - (AIR + words) * point;
  return { x: x + wide / 2, y: top + (free + size) / 2, size };
}

/** At the end of a trail it hangs under its words, so the trail has the rest of the sky. */
function reachedBy({ x, wide, top, foot, point }: Room, words: number): Hung {
  const from = top + (UNDER + words) * point;
  const most = Math.min(wide * GOAL.share, (foot - from) / 2);
  const size = within(most, GOAL.least * point, GOAL.most * point);
  return { x: x + wide / 2, y: from + (foot - from - size) * 0.09 + size / 2, size };
}

type Lights = Pick<Scene, "lights" | "lead" | "sparks">;
const DARK: Lights = { lights: [], lead: null, sparks: [] };

/**
 * The lanterns of the arch find their places on both sides at once, the highest of them first. The player's own ones leave
 * their trail for it, from its end on; as many more as it needs rise from the gate.
 */
function archLights(room: Room, medal: Hung, trail: readonly Hung[]): Lights {
  const arch = archIn(room, medal);
  const top = (arch.length - 1) / 2;
  const lights = arch.map((spot, index) => {
    const turn = Math.abs(index - top);
    const own = trail[trail.length - 1 - (index < top ? 2 * turn - 1 : 2 * turn)];
    return { spot, way: own === undefined ? wayUp(GATE, spot) : wayOver(own, spot), turn };
  });
  return { ...DARK, lights };
}

type Going = Readonly<{
  /** How many lanterns the player lit. */
  lit: number;
  /** How far beside what hangs in the middle the trail ends, in points. */
  beside: number;
  rtl: boolean;
}>;

/** The player's own lanterns go up the trail one behind the other. */
function trailLights(room: Room, end: Hung, leads: boolean, { lit, beside, rtl }: Going): Lights {
  const before = leads ? 1 : 0;
  const count = Math.min(TRAIL_MOST, lit) - before;
  const going = { count, beside, rtl };
  const { line, sparks, shares, lanterns } = trailTo(room, end, going, courseTo(room, end));
  const small = FAR * room.point;
  const lights = lanterns.map((spot, index) => ({
    spot,
    way: wayAlong(line, shares[index] ?? 1, small / spot.size),
    turn: lanterns.length - index - 1 + before,
  }));
  const way = wayAlong([...line, end], 1, small / end.size);
  return { lights, lead: leads ? { spot: end, way, turn: 0 } : null, sparks };
}

/** How far beside what hangs in the middle a trail ends: a place of three digits and more is wider. */
export const besideOf = (number: string | null): number => ((number ?? "").length < 3 ? 78 : 92);

type Asked = Going &
  Readonly<{
    middle: Middle;
    /** How high the words are, in points. */
    words: number;
    /** The lanterns that hang there already, from the gate up: the arch is made of them. */
    trail?: readonly Hung[];
  }>;

/** Which of the two a scene is: what is honoured has the middle of the sky, and what a trail leads to its upper part. */
const honours = ({ middle, lit }: Pick<Asked, "middle" | "lit">): boolean =>
  middle === "medal" || middle === "nothing" || lit === 0;

/**
 * Everything that hangs in the sky one sees from a view, from `clear` points under the window's upper edge down to the
 * hills. It has its place from the first moment on.
 */
export function sceneIn(stage: NightStage, view: View, clear: number, asked: Asked): Scene {
  const { middle, words, trail = [] } = asked;
  const room = roomOf(stage, view, clear);
  const edge = (y: number) => heightOf(stage, view, y);
  const alone = honours(asked);
  const spot = alone ? honoured(room, words) : reachedBy(room, words);
  const placed = (from: number, lights: Lights): Scene => ({
    point: room.point,
    middle: spot,
    words: { from, to: from + words },
    under: {
      from: Math.max(from + words, edge(spot.y + spot.size / 2)) + AIR,
      wide: columnIn(room, courseTo(room, spot)),
    },
    ...lights,
  });
  if (middle === "nothing") return placed(edge((room.top + room.foot) / 2) - words / 2, DARK);
  if (!alone)
    return placed(
      edge(spot.y - spot.size / 2) - UNDER - words,
      trailLights(room, spot, middle === "lantern", asked),
    );
  const lights = middle === "medal" ? archLights(room, spot, trail) : DARK;
  return placed(edge(spot.y + spot.size / 2) + AIR, lights);
}
