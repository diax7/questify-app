import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The height of the line at the top: Back and the purse. */
export const TOP_LINE = 56;
/** The air around a scene that stands beside the page, in a frame of its own. */
export const FRAME = 18;

/** Where a picture stands in the frame of `Arrival`, in points. */
export type SceneRoom = Readonly<{
  /** Beside the page instead of above it. */
  wide: boolean;
  width: number;
  height: number;
  /** What stays of it above the words of a page that needs its room. */
  folded: number;
  /** What the line at the top needs: the thing the picture is about stands below it. */
  clear: number;
  /** How much of its size that thing has here: less than 1 where it stands further away, behind something else. */
  share: number;
}>;

/**
 * What a scene is for. `card` leaves more room to the words of an event; `line` leaves the line at the top free; `steps`
 * has the lanterns of the steps before it, and its gate stands smaller behind them.
 */
export type SceneKind = "plain" | "card" | "line" | "steps";

const within = (least: number, value: number, most: number) =>
  Math.round(Math.max(least, Math.min(most, value)));

/** What the card of an event takes from the picture, so what a person came for is on the screen before "Join" is. */
const GIVEN = 40;
/** The gate behind the lanterns. */
const BEHIND = 0.6;

const heights: Readonly<Record<SceneKind, (height: number, top: number) => number>> = {
  plain: (height) => within(168, 168 + (height - 568) * 0.406, 280),
  card: (height) => within(168, 168 + (height - 568) * 0.406, 280) - GIVEN,
  line: (height, top) => top + TOP_LINE + within(84, (height - 320) * 0.43, 240),
  steps: (height, top) => top + within(168, (height - 320) * 0.6, 330),
};

/** The room for a scene, by the height of a phone's screen; half the window where it is wide. */
export function sceneRoom(
  window: Readonly<{ width: number; height: number }>,
  top: number,
  kind: SceneKind = "plain",
): SceneRoom {
  const { width, height } = window;
  const share = kind === "steps" ? BEHIND : 1;
  // The lanterns of the steps take what a phone has while a person types: a low one needs the room for the words.
  const folded = top + (kind === "steps" ? within(48, 56 + (height - 640) * 0.14, 88) : 56);
  if (width >= 860 && height >= 500)
    return { wide: true, width: Math.round(width / 2), height, folded, clear: folded, share };
  return {
    wide: false,
    width,
    height: heights[kind](height, top),
    folded,
    clear: kind === "plain" || kind === "card" ? top : top + TOP_LINE,
    share,
  };
}

/** Where a lantern hangs: the middle of its rope from the edge a person reads from, how long that is, and its width. */
export type Hung = Readonly<{ x: number; rope: number; width: number }>;

/** Width over height of a lantern, dark and lit. */
export const LANTERN_ASPECT = 165 / 288;

/**
 * The lanterns of the steps, large before their picture and small in what is left of it: the middle one hangs high over
 * the gate, the others lower at its sides. `top` is what the phone's own edge takes.
 */
export function lanternsIn(
  room: SceneRoom,
  top: number,
  count: number,
): readonly Readonly<{ large: Hung; small: Hung }>[] {
  const air = room.wide ? 2 * FRAME : 0;
  const [width, from] = [room.width - air, room.wide ? 0 : top];
  const height = room.height - air - from;
  const tall = room.wide ? within(90, height * 0.2, 160) : height * 0.34;
  const small = room.folded - top - 16;
  const middle = (count - 1) / 2;
  return Array.from({ length: count }, (_, index) => {
    // From -1 at the first lantern to 1 at the last.
    const side = middle === 0 ? 0 : (index - middle) / middle;
    const low = Math.abs(side);
    return {
      large: {
        x: Math.round(width * (0.5 + side * 0.27)),
        rope: Math.round(from + height * (0.07 + low * (room.wide ? 0.14 : 0.2))),
        width: Math.round(tall * LANTERN_ASPECT),
      },
      small: {
        x: Math.round(width / 2 + (index - middle) * small * LANTERN_ASPECT * 1.9),
        rope: Math.round(top + 12 - low * 8),
        width: Math.round(small * LANTERN_ASPECT),
      },
    };
  });
}

/**
 * Where a step's title begins beside its picture, under the line at the top. It follows the window alone, so the title
 * keeps its place through all steps and when an answer, or the reason for a refusal, comes under it.
 */
export const titleFrom = ({ height }: SceneRoom): number => within(0, (height - 620) / 2, 160);

export function useSceneRoom(kind: SceneKind = "plain"): SceneRoom {
  const window = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  return sceneRoom(window, top, kind);
}
