import { useCallback, useMemo, useState } from "react";
import type { Category } from "#src/event/quests-api.ts";
import { startsFolded } from "#src/trail/stage-state.ts";
import type { Stage } from "#src/trail/trail-path.ts";

/** Quests a player must be able to see: the next stop, and the one that catches light. */
type Wanted = readonly (string | null)[];

const holds = ({ quests }: Category, wanted: Wanted): boolean =>
  quests.some((quest) => wanted.includes(quest.id));

/** The stages that are put away when the trail opens. */
export const foldedAtFirst = (categories: readonly Category[], wanted: Wanted): readonly string[] =>
  categories
    .filter((stage) => startsFolded(stage, categories) && !holds(stage, wanted))
    .map((stage) => stage.id);

/** What stays put away once these quests are wanted. */
export const stillFolded = (
  folded: readonly string[],
  categories: readonly Category[],
  wanted: Wanted,
): readonly string[] => {
  const open = categories.filter((stage) => holds(stage, wanted)).map((stage) => stage.id);
  return folded.filter((id) => !open.includes(id));
};

/**
 * Which stages are put away under their sign (FR-230). A long event starts with the finished ones folded; after that
 * only the player folds one, and a stage opens by itself when the next stop or the lantern that catches light is in it.
 */
export function useFolds(
  categories: readonly Category[],
  nextId: string | null,
  kindledId: string | null,
): Readonly<{ stages: readonly Stage[]; fold: (stageId: string) => void }> {
  const [now, setNow] = useState(() => ({
    nextId,
    kindledId,
    folded: foldedAtFirst(categories, [nextId, kindledId]),
  }));
  // Before anything is drawn: the view must not look for a stop that is still put away.
  if (now.nextId !== nextId || now.kindledId !== kindledId) {
    const folded = stillFolded(now.folded, categories, [nextId, kindledId]);
    setNow({ nextId, kindledId, folded });
  }
  const { folded } = now;
  const fold = useCallback(
    (stageId: string) =>
      setNow((last) => ({
        ...last,
        folded: last.folded.includes(stageId)
          ? last.folded.filter((id) => id !== stageId)
          : [...last.folded, stageId],
      })),
    [],
  );
  const stages = useMemo(
    () => categories.map((category) => ({ category, folded: folded.includes(category.id) })),
    [categories, folded],
  );
  return { stages, fold };
}
