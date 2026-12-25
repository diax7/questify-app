import type { View } from "#src/story/finish-view.ts";
import { LINE, type NightStage } from "#src/story/night-stage.ts";
import { besideOf, sceneIn, type Scene } from "#src/story/scene.ts";
import type { Hung } from "#src/story/sky.ts";
import type { Came } from "#src/story/winners.ts";

/** The two pages of a story that are about the sky; null for one an evening does not have. */
export type StoryScenes = Readonly<{ lanterns: Scene | null; place: Scene | null }>;

type Asked = Readonly<{
  /** The phone's own upper edge. */
  top: number;
  /** How many lanterns the player lit. */
  lit: number;
  /** The quest is known whose seal the trail ends at. */
  sealed: boolean;
  place: Pick<Came, "middle" | "number"> | null;
  /** How high the words are, in points. */
  words: number;
  rtl: boolean;
}>;

/** Where all the lanterns of a trail hang, from the gate up. */
const hungIn = ({ lights, lead }: Scene): readonly Hung[] =>
  [...lights, ...(lead === null ? [] : [lead])].map(({ spot }) => spot);

/** The air between the line at the top and the highest thing in the sky, in points. */
const AIR = 24;

/**
 * Both pages share one trail, so nothing moves from one to the other but what it leads to. For a medal the lanterns leave
 * it, and make the arch.
 */
export function storyScenes(stage: NightStage, view: View, asked: Asked): StoryScenes {
  const { top, lit, sealed, place, words, rtl } = asked;
  const clear = top + LINE + AIR;
  const all = { lit, words, rtl, beside: besideOf(place?.number ?? null) };
  const lanterns =
    lit === 0 ? null : sceneIn(stage, view, clear, { ...all, middle: sealed ? "seal" : "lantern" });
  if (place === null) return { lanterns, place: null };
  const trail = lanterns === null ? [] : hungIn(lanterns);
  return { lanterns, place: sceneIn(stage, view, clear, { ...all, middle: place.middle, trail }) };
}
