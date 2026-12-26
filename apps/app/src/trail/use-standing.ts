import { useIsFocused } from "expo-router";
import { useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useEvent } from "#src/event/EventContext.tsx";
import { isLit } from "#src/event/lantern.ts";
import { isAllDone, nextStop } from "#src/event/next-stop.ts";
import { findQuest, type QuestsView } from "#src/event/quests-api.ts";
import { useScreenReader } from "#src/motion/settings.ts";
import { isOver } from "#src/trail/trail-items.ts";
import type { TrailMemory } from "#src/trail/trail-memory.ts";
import { useLanterns, type Lanterns } from "#src/trail/use-lanterns.ts";

/** A person who hears the screen, or reads very large words, gets the list first. The trail stays one tap away. */
function usePrefersList(): boolean {
  const { fontScale } = useWindowDimensions();
  const hears = useScreenReader() === true;
  return hears || fontScale >= 1.4;
}

/** What the event's state makes of its trail: how many lanterns burn, whether it is over, and whether its gate stands open. */
function stateOf(view: QuestsView) {
  const quests = view.categories.flatMap((stage) => stage.quests);
  return {
    total: quests.length,
    lit: quests.filter(isLit).length,
    over: isOver(view.event.statusNow),
    open: isAllDone(view),
  };
}

/** The lantern that waits to catch light is counted when it does; one that was done before was counted then. */
const countsLater = ({ categories }: QuestsView, { kindled, waits }: Lanterns): boolean =>
  waits && kindled !== null && findQuest(categories, kindled.id)?.done === 1;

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
  const { total, lit, over, open } = useMemo(() => stateOf(view), [view]);
  const next = useMemo(() => nextStop(view), [view]);
  const prefers = usePrefersList();
  const listed = memory.list ?? prefers;
  const here = useIsFocused() && !listed;
  const nextId = next === null ? null : next.id;
  const lanterns = useLanterns({ eventId, stages, memory, nextId, opened, here });
  const done = lit - (!listed && countsLater(view, lanterns) ? 1 : 0);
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
