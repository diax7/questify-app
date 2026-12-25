"use client";

import type { TeamMap, TeamSponsor } from "@questify/shared";
import { useMemo } from "react";
import { allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { placeOf, placesOf } from "#src/lib/agenda-lanes.ts";
import { readSponsors } from "#src/lib/analytics-reads.ts";
import { isSwitchedOn, readEventLayers } from "#src/lib/event-layers.ts";
import { unplacedOf } from "#src/lib/map-unplaced.ts";
import { readMaps } from "#src/lib/maps.ts";
import type { Naming } from "#src/lib/pin-form.ts";
import { readTrail } from "#src/lib/quest-trail.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import { readSessions } from "#src/lib/sessions.ts";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

/** Others may work on the same maps: they are read again this often. */
const EVERY_MS = 15_000;

const NO_MAPS: readonly TeamMap[] = [];
const NO_QUESTS: readonly QuestView[] = [];
const NO_SPONSORS: readonly TeamSponsor[] = [];

/** The event's maps, everything that can stand on them by its name, and what has no pin yet. */
export function useEventMaps(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const read = useEventRead(`${api}/maps`, readMaps, api, EVERY_MS);
  const trail = useEventRead(`${api}/quests`, readTrail, api);
  // The page stands without these: they only bring more signs, and more that can be put on a map.
  const { state: agenda } = useEventRead(`${api}/sessions`, readSessions, api);
  const { state: hosts } = useEventRead(`${api}/sponsors`, readSponsors, api);
  const { state: layers } = useEventRead(`${api}/features`, readEventLayers, api);
  const maps = read.state.kind === "ready" ? read.state.value : NO_MAPS;
  const sponsors = hosts.kind === "ready" ? hosts.value : NO_SPONSORS;
  const quests = useMemo(
    () =>
      trail.state.kind === "ready"
        ? trail.state.value.categories.flatMap((stage) => stage.quests)
        : NO_QUESTS,
    [trail.state],
  );
  const naming = useMemo<Naming>(
    () => ({
      language,
      t,
      quests: new Map(quests.map(({ id, title }) => [id, textFor(title, language)])),
    }),
    [language, t, quests],
  );
  const unplaced = useMemo(
    () =>
      unplacedOf({
        maps,
        quests: quests.map(({ id }) => id),
        places: agenda.kind === "ready" ? placesOf(agenda.value.map(placeOf)) : [],
        sponsors,
        prizes: layers.kind === "ready" && isSwitchedOn(layers.value, "shop"),
      }),
    [maps, quests, agenda, sponsors, layers],
  );
  const readOnly = useReadOnly();
  return {
    api,
    needs: allOf(read, trail),
    maps,
    quests,
    sponsors,
    naming,
    unplaced,
    /** An archived event is only read, and so is any other while nothing in it can be changed. */
    changes: useEventInfo()?.facts?.statusNow !== "archived" && !readOnly,
    refresh: read.refresh,
  };
}

export type EventMaps = ReturnType<typeof useEventMaps>;
