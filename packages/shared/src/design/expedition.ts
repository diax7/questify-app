/** Shared identity. Keep strong colours for actions and earned objects. ADR-843. */
export const EXPEDITION = {
  name: "Questify" as string,
  walnut: "#533824",
  coffee: "#382613",
  leather: "#77512D",
  edge: "#C49A5C",
  gleam: "#FFE7AE",
  page: "#F6E8CE",
  shade: "#715337",
  ink: "#352517",
  pine: "#164D41",
  night: "#173B33",
  gold: "#E8BC70",
  paper: "#FBF2DF",
  cream: "#FFF9EF",
  sand: "#EFDBB9",
  ivory: "#FFFCF3",
  rule: "#DBBE8F",
  brassInk: "#79501B",
  actionShadow: "#0D392F",
  disabled: "#E8D8BC",
  error: "#973A21",
  /**
   * What an operator's scan came to, over the whole screen and read at arm's length in daylight. `tone` is what its words
   * stand on. "Done before" is light and the other two are dark, so the three differ without their hue as well; each also
   * has a shape and a word of its own. `lost` is no answer at all: charcoal, which nobody in passing takes for the green.
   */
  result: {
    counted: { ground: "#19703D", tone: "night" },
    before: { ground: "#F0B23E", tone: "paper" },
    refused: { ground: "#A8281C", tone: "night" },
    lost: { ground: "#2B2A2C", tone: "night" },
  },
  /** Milliseconds. The one place for how long things take; `apps/app/src/motion` turns them into movement. */
  motion: {
    press: 95,
    /** How long an answer may take before the page shows that it waits: a quick one never flashes an outline. */
    wait: 180,
    arrive: 270,
    reveal: 540,
    stagger: 45,
    stamp: 260,
    fly: 640,
    count: 600,
    /** One turn of the coin that shows something is being checked. */
    turn: 900,
    breathe: 1500,
    fall: 2300,
    /** Night falling over the town, or a lantern catching light. */
    dusk: 1700,
    /** How long the place of a picture that does not come stays empty, before our own drawing stands in it. */
    bones: 6000,
    /** One card of a story that goes on by itself. */
    story: 2600,
  },
  target: 48,
} as const;
