import { countsForStage, isStageDone } from "#src/event/quest-state.ts";
import type { Category } from "#src/event/quests-api.ts";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { runOf, type Playing } from "#src/trail/trail-moment.ts";
import { centreOf, partsOf } from "#src/trail/trail-path.ts";

/** The stage that this quest finished, by the server's rule: done with it, and not without it. One done again did not. */
export function stageFinishedBy(id: string, stages: readonly Category[]): string | null {
  const stage = stages.find(({ quests }) => quests.some((quest) => quest.id === id));
  if (stage === undefined || !isStageDone(stage)) return null;
  const itself = stage.quests.find((quest) => quest.id === id);
  return itself?.done === 1 && countsForStage(itself) ? stage.id : null;
}

type Road = Readonly<{
  items: readonly TrailItem[];
  stages: readonly Category[];
  /** Every quest is finished now. */
  open: boolean;
  width: number;
  words: number;
}>;

/** All that moves around the stop that catches light; undefined when it is put away under its sign. */
export function playingOf(
  kindled: Pick<Playing, "id" | "clock" | "walks">,
  { items, stages, open, width, words }: Road,
): Playing | undefined {
  const at = items.findIndex((item) => item.id === kindled.id);
  const from = items[at];
  if (from?.kind !== "stop") return undefined;
  const { top } = from.row;
  const ahead = items.slice(at + 1).find((item) => item.kind !== "stage");
  const stones = items
    .slice(at)
    .flatMap(({ row, stones: laid }) =>
      laid
        .filter((stone) => stone.from === kindled.id)
        .map(({ x, y }) => ({ x, y: y + row.top - top })),
    );
  const { lamp, middle } = partsOf(from.row, width, words);
  const goal =
    ahead === undefined
      ? middle
      : ahead.kind === "stop"
        ? {
            ...partsOf(ahead.row, width, words).middle,
            y: centreOf(ahead.row) + ahead.row.top - top,
          }
        : { x: width / 2, y: centreOf(ahead.row) + ahead.row.top - top };
  return {
    ...kindled,
    steps: stones.length,
    stage: stageFinishedBy(kindled.id, stages),
    last: open,
    run: runOf(lamp, stones, goal),
  };
}

/** Whether what stands in a row changes in the moment, not only the road that leads through it. */
export function changes(item: TrailItem, { id, walks, stage, last }: Playing): boolean {
  if (item.kind === "stage") return item.id === stage;
  if (item.kind === "end") return last;
  return item.id === id || (walks && item.row.next);
}

/** Whether a row has a part in the moment; every other row lies still and is not drawn again. */
export const takesPart = (item: TrailItem, playing: Playing): boolean =>
  changes(item, playing) || item.stones.some((stone) => stone.from === playing.id);
