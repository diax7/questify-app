import { useIsFocused } from "expo-router";
import { useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useEvent } from "#src/event/EventContext.tsx";
import { nextStop } from "#src/event/next-stop.ts";
import type { QuestsView } from "#src/event/quests-api.ts";
import { useScreenReader } from "#src/motion/settings.ts";
import { isOver } from "#src/trail/trail-items.ts";
import { litOf, type TrailMemory } from "#src/trail/trail-memory.ts";
import { useLanterns } from "#src/trail/use-lanterns.ts";

/** A person who hears the screen, or reads very large words, gets the list first. The trail stays one tap away. */
function usePrefersList(): boolean {
  const { fontScale } = useWindowDimensions();
  const hears = useScreenReader() === true;
  return hears || fontScale >= 1.4;
}

/** What the event's state makes of its trail: whether it is over, and whether every lantern burns. */
function stateOf({ event, categories }: QuestsView) {
  const quests = categories.flatMap((stage) => stage.quests);
  const open = quests.every((quest) => quest.state === "done");
  return { total: quests.length, over: isOver(event.statusNow), open };
}

/** What the page shows. */
export type Shown = Readonly<{
  view: QuestsView;
  memory: TrailMemory;
  /** The quest whose page was open last. */
  opened: string | null;
}>;

/** How the player stands: what is next, how many lanterns burn, which one catches light, and whether they see it. */
function useStanding({ view, memory, opened }: Shown) {
  const { eventId } = useEvent();
  const stages = view.categories;
  const { total, over, open } = useMemo(() => stateOf(view), [view]);
  const next = useMemo(() => nextStop(view), [view]);
  const prefers = usePrefersList();
  const listed = memory.list ?? prefers;
  const here = useIsFocused() && !listed;
  const nextId = next === null ? null : next.id;
  const lanterns = useLanterns({ eventId, stages, memory, nextId, opened, here });
  // The lantern that waits to catch light is counted when it does.
  const done = litOf(stages).length - (lanterns.waits && !listed ? 1 : 0);
  return { next, over, open, listed, lanterns, done, total };
}

/** The same by the newest list. One that comes while a lantern catches light waits: nothing on the road changes under that. */
export function useSteady({ view: newest, ...shown }: Shown) {
  const [view, setView] = useState(newest);
  const standing = useStanding({ ...shown, view });
  const { kindled, waits, still } = standing.lanterns;
  if (view !== newest && (kindled === null || waits || still)) setView(newest);
  return { ...standing, view };
}
