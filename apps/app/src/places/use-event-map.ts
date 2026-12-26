import type { MemberMaps, MemberSession } from "@questify/shared";
import { useEffect, useMemo } from "react";
import { api } from "#src/api/app-session.ts";
import { fetchAgenda } from "#src/event/agenda.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchMaps } from "#src/event/maps.ts";
import { questsOf, useQuestList } from "#src/event/quest-list.ts";
import { fetchQuests, type QuestsView } from "#src/event/quests-api.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { useZone } from "#src/event/use-zone.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { toHome, useAgain } from "#src/places/again.ts";
import { disagrees, nextPlaced, type Told } from "#src/places/spots.ts";
import { useRead } from "#src/questify/use-read.ts";
import { useSpeech } from "#src/trail/use-speech.ts";

/** The event's maps: read when the tab is looked at, every half minute there, and once more when a quest has paid. */
function useMaps(eventId: string) {
  const { paidCount } = useEvent();
  const turn = useAgain();
  return useRead<MemberMaps>(async () => {
    const answer = await fetchMaps(api.session, eventId);
    if (answer.kind === "signed_out") return toHome();
    return answer.kind === "maps" ? answer.data : null;
  }, [eventId, paidCount, turn]);
}

const NONE: readonly MemberSession[] = [];

/** The sessions, for what is on at a place. Without them the map is whole all the same. */
function useSessions(eventId: string): readonly MemberSession[] {
  const { featureOn } = useEvent();
  const on = featureOn("agenda");
  const { data } = useRead(async () => {
    if (!on) return NONE;
    const answer = await fetchAgenda(api.session, eventId);
    return answer.kind === "agenda" ? answer.sessions : null;
  }, [eventId, on]);
  return on ? (data ?? NONE) : NONE;
}

/** The quests as this phone holds them, and what their words are made with; null until they have been read. */
export function useTrail(eventId: string): Told["trail"] {
  const timezone = useZone();
  const list = useQuestList(eventId);
  const none = useMemo<QuestsView>(
    () => ({
      event: { statusNow: "live", timezone, startsAt: null, endsAt: null },
      categories: [],
    }),
    [timezone],
  );
  const speech = useSpeech(list ?? none);
  return useMemo(() => (list === null ? null : { view: list, speech }), [list, speech]);
}

/** Everything the map page is made of: the maps, and what the trail, the agenda and the sponsors say of their places. */
export function useEventMap(eventId: string) {
  const { t, language } = useI18n();
  const maps = useMaps(eventId);
  const sessions = useSessions(eventId);
  const { sponsors } = useSponsors();
  const trail = useTrail(eventId);
  // The trail reads its own list. Only a map that was opened before it, or that knows better, asks for one.
  const { data } = maps;
  useEffect(() => {
    const held = questsOf(eventId);
    if (held === null || (data !== null && disagrees(data, held)))
      void fetchQuests(api.session, eventId);
  }, [eventId, data]);
  const told = useMemo<Told>(() => {
    const next = data === null || trail === null ? null : nextPlaced(data, trail.view);
    return { t, language, trail, next, sponsors };
  }, [t, language, trail, data, sponsors]);
  return { maps, sessions, told };
}
