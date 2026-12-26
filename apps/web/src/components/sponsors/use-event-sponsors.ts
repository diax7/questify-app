"use client";

import type { TeamSponsor } from "@questify/shared";
import { useMemo } from "react";
import { allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { readSponsors } from "#src/lib/analytics-reads.ts";
import { readMaps } from "#src/lib/maps.ts";
import {
  questChoices,
  rewardChoices,
  souvenirChoices,
  type TagChoices,
  unnamedSouvenirs,
} from "#src/lib/sponsors.ts";
import { orNone } from "#src/lib/use-console-read.ts";

/** Others may work on the same list: it is read again this often. */
const EVERY_MS = 15_000;

const NONE: readonly TeamSponsor[] = [];

/** An answer as it came: its names are taken from it in the page's language. */
const asItCame = (body: unknown): Readonly<{ body: unknown }> => ({ body });

/** The event's sponsors, everything they can present by its name, and whether anything can still be changed. */
export function useEventSponsors(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const read = useEventRead(`${api}/sponsors`, readSponsors, api, EVERY_MS);
  const quests = useEventRead(`${api}/quests`, asItCame, api);
  const rewards = useEventRead(`${api}/rewards`, asItCame, api);
  const souvenirs = useEventRead(`${api}/souvenirs`, asItCame, api);
  // The page stands without it: it only brings the ways between a booth and its place on a map.
  const { state: maps } = useEventRead(`${api}/maps`, readMaps, api);
  const [quest, reward, souvenir] = [quests, rewards, souvenirs].map(({ state }) =>
    state.kind === "ready" ? state.value.body : undefined,
  );
  const choices = useMemo<TagChoices>(
    () => ({
      ...questChoices(quest, language),
      reward: rewardChoices(reward, language),
      souvenir: souvenirChoices(souvenir, language),
    }),
    [quest, reward, souvenir, language],
  );
  return {
    api,
    pages: eventPages(place),
    /** The names have to be there too: a deletion says what loses its sponsor. */
    needs: allOf(read, quests, rewards, orNone(souvenirs, asItCame(undefined))),
    sponsors: read.state.kind === "ready" ? read.state.value : NONE,
    choices,
    /** Questify's support is not shown the souvenirs: a sponsor still knows how many it presents. */
    unnamed: (sponsor: TeamSponsor): number => unnamedSouvenirs(sponsor, souvenir !== undefined),
    /** Undefined while nobody knows which booths have a pin. */
    maps: maps.kind === "ready" ? maps.value : undefined,
    /** An archived event is only read. */
    changes: useEventInfo()?.facts?.statusNow !== "archived",
    refresh: read.refresh,
  };
}

export type EventSponsors = ReturnType<typeof useEventSponsors>;
