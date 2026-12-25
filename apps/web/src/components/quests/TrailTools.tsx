"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useEffect, useRef } from "react";
import { StagePicker, useWayToStage } from "#src/components/quests/StagePicker.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { TRAIL_SHOWS, trailShows, type TrailQuest, type TrailShow } from "#src/lib/quest-trail.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { ListToolbar, SEARCH_FROM, useListFilter, type ListFilter } from "#src/ui/ListToolbar.tsx";

/** A filter names what is in the list, so flash quests and polls are told by their kind, also those that are over. */
const SHOW_WORDS: Readonly<Record<TrailShow, MessageKey>> = {
  all: "studio.list.all",
  lacks: "editors.trail.lacks",
  hidden: "studio.list.hidden",
  flash: "editors.trail.flash",
  poll: "editors.trail.polls",
};

/** What narrows the trail. It goes with the last quest: over a `bare` trail it would only hide the next first one. */
export function useTrailFilter(bare: boolean): ListFilter {
  const list = useListFilter();
  const stale = bare && list.active;
  const clear = useRef(list.clear);
  useEffect(() => {
    clear.current = list.clear;
  });
  useEffect(() => {
    if (stale) {
      clear.current();
    }
  }, [stale]);
  return stale ? { ...list, show: "all", query: "", active: false } : list;
}

/** What stands over the trail: the search, the way to each of its stages, and what narrows it. */
export function TrailTools({
  language,
  list,
  total,
  found,
  stages,
  addStage,
}: Readonly<{
  language: Language;
  list: ListFilter;
  /** How many quests the event has. */
  total: number;
  /** Those the search finds. */
  found: readonly TrailQuest[];
  stages: readonly CategoryView[];
  /** One more stage; left out while none can be added. */
  addStage: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const lead = useWayToStage(list);
  // A filter that finds nothing is not there, and neither is the line over the trail while only "All" is left.
  const filters = TRAIL_SHOWS.map((show) => ({
    key: show,
    label: t(SHOW_WORDS[show]),
    count: found.filter((one) => trailShows(show, one)).length,
  })).filter(({ key, count }) => key === "all" || key === list.show || count > 0);
  const long = stages.length > 1 || total >= SEARCH_FROM;
  return (
    <ListToolbar
      language={language}
      list={list}
      total={total}
      searchLabel={t("dashNav.searchQuests")}
      jump={long && <StagePicker language={language} stages={stages} lead={lead} add={addStage} />}
      filters={filters}
      oneChoice
    />
  );
}
