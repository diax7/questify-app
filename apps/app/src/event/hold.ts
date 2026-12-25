/** Where a part stands on the screen. */
export type Box = Readonly<{ top: number; height: number }>;

/** How a part comes or goes: it `glides` open and shut, or the page `holds` what stands under it in its place. */
export type Way = "glides" | "holds";

/** The page of the town: the height of the screen, how far it was scrolled, and how far it is once the town has left. */
type Place = Readonly<{ seen: number; gone: number; from: number }>;

/**
 * A person reads what stands under a part once the town has left and the part's end is in the upper two thirds of the
 * screen, or above it: then the page holds. Until then, and lower down, a part opens downwards, and the page stays where it
 * is. It cannot give back more than it was scrolled.
 */
export function wayOf({ top, height }: Box, open: boolean, { seen, gone, from }: Place): Way {
  if (gone < from || top + height > (seen * 2) / 3) return "glides";
  return open || gone >= height ? "holds" : "glides";
}

export type Hold = Readonly<{
  /** Calls `then` once the page lies still under nobody's finger; gives the way to call it off. */
  whenStill: (then: () => void) => () => void;
  /** How a part at this place comes, or goes. */
  wayFor: (box: Box, open: boolean) => Way;
  /** Moves the page with what grew or went above the words a person reads, so in that moment none of them moves. */
  shift: (by: number) => void;
}>;

/** How long nothing may have moved before the page counts as lying still. */
export const STILL_MS = 160;

/** What a page tells about itself: a finger that comes and goes, a drag, and where it is. */
type Told = Readonly<{
  touch: (on: boolean) => void;
  drag: (on: boolean) => void;
  scrolled: (y: number) => void;
}>;

/** One page and what it holds. `page` tells the height of the screen, and from where on the town has left. */
export function pageHold(
  page: () => Omit<Place, "gone">,
  scrollTo: (y: number) => void,
): Hold & Told {
  let at = 0;
  const under = { touch: false, drag: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waiting = new Set<() => void>();
  const settle = () => {
    timer = undefined;
    if (under.touch || under.drag) return;
    const calls = [...waiting];
    waiting.clear();
    for (const call of calls) call();
  };
  const moved = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, STILL_MS);
  };
  const told = (what: keyof typeof under) => (on: boolean) => {
    under[what] = on;
    moved();
  };
  return {
    whenStill: (then) => {
      waiting.add(then);
      if (timer === undefined) moved();
      return () => void waiting.delete(then);
    },
    wayFor: (box, open) => wayOf(box, open, { ...page(), gone: at }),
    shift: (by) => {
      if (by === 0) return;
      at += by;
      scrollTo(at);
    },
    touch: told("touch"),
    drag: told("drag"),
    scrolled: (y) => {
      at = y;
      moved();
    },
  };
}
