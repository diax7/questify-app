import type { Size, View } from "#src/story/finish-view.ts";
import { stageIn, wholeNight, type NightStage } from "#src/story/night-stage.ts";
import { sceneIn, type Middle, type Scene } from "#src/story/scene.ts";

export type WinnersNight = Scene & Readonly<{ stage: NightStage; view: View }>;

/** The highest lantern hangs this far under the phone's own edge, in points, from the first moment to the last. */
const ABOVE = 24;

type Asked = Readonly<{
  size: Size;
  /** The phone's own upper edge. */
  top: number;
  middle: Middle;
  /** How many lanterns the player lit. */
  lit: number;
  /** How high the words are, and how far beside what stands under them the trail ends, in points. */
  words: number;
  beside: number;
  rtl: boolean;
}>;

/** The night of the winners in a window: it stands still, with the town at its foot. */
export function winnersNight({ size, top, ...asked }: Asked): WinnersNight {
  const stage = stageIn(size, 1);
  const view = wholeNight(stage);
  return { stage, view, ...sceneIn(stage, view, top + ABOVE, asked) };
}
