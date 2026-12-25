import type { EventRecap } from "@questify/shared";
import type { Shot } from "#src/story/finish-view.ts";

/** What a player's evening is told in. */
export type StoryPage = "cover" | "lanterns" | "place" | "souvenirs" | "picture";

/** The pages in their order. An evening without lanterns, a place or souvenirs goes on to what it did have. */
export function storyPages({
  questsDone,
  rank,
  souvenirs,
}: Pick<EventRecap, "questsDone" | "rank" | "souvenirs">): readonly StoryPage[] {
  const told: Readonly<Record<StoryPage, boolean>> = {
    cover: true,
    lanterns: questsDone > 0,
    place: rank.state !== "unranked",
    souvenirs: souvenirs.length > 0,
    picture: true,
  };
  return (Object.keys(told) as StoryPage[]).filter((page) => told[page]);
}

/**
 * Where the camera goes near: before the lit gate, and down to the stall by the wall. The lanterns and the place have the
 * whole night, so the camera stands still between them, and the last page shows all of the painting in a frame.
 */
export const CLOSE: Partial<Record<StoryPage, Shot>> = {
  cover: { x: 0.5, y: 0.8, zoom: 1.5 },
  souvenirs: { x: 0.67, y: 0.86, zoom: 1.55 },
};
