import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { findQuest, type Quest, type QuestsView } from "#src/event/quests-api.ts";

const clearLink = () => router.setParams({ quest: undefined });

/**
 * The quest whose page stands open. Home's button and a push name one (`?quest=`): it opens once for each time it is
 * named. A quest that left the list takes its page with it, so it never opens again unasked.
 */
export function useOpenQuest(view: QuestsView | null) {
  const { quest: named } = useLocalSearchParams<{ quest?: string }>();
  // `turn` tells one opening from the next: "Up next" changes the quest on the open page, not the page.
  const [{ id, turn, last }, setPage] = useState<
    Readonly<{ id: string | null; turn: number; last: string | null }>
  >({ id: null, turn: 0, last: null });
  const show = useCallback(
    (questId: string) => setPage((page) => ({ id: questId, last: questId, turn: page.turn + 1 })),
    [],
  );
  const goOn = useCallback((questId: string) => {
    clearLink();
    setPage((page) => ({ ...page, id: questId, last: questId }));
  }, []);
  const close = useCallback(() => {
    clearLink();
    setPage((page) => ({ ...page, id: null }));
  }, []);

  const answered = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (named === undefined) answered.current = undefined;
    if (named === undefined || named === answered.current || view === null) return;
    if (findQuest(view.categories, named) === undefined) return;
    answered.current = named;
    show(named);
  }, [named, view, show]);

  const quest: Quest | undefined =
    id === null || view === null ? undefined : findQuest(view.categories, id);
  const left = id !== null && view !== null && quest === undefined;
  useEffect(() => {
    if (left) close();
  }, [left, close]);
  return { quest, turn, last, show, goOn, close };
}
