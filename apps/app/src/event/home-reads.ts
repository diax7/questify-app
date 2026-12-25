import { useCallback, useEffect, useRef } from "react";
import { api } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { fetchAgenda } from "#src/event/agenda.ts";
import { fetchAnnouncements } from "#src/event/announcements.ts";
import { aroundOf, askAround, noteAround, useKnownAround, type Around } from "#src/event/around.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchHeldPrizes } from "#src/event/held-prizes.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { fetchMaps } from "#src/event/maps.ts";
import type { LiveState } from "#src/event/polls.ts";
import { fetchPhotoWall, keptWall } from "#src/event/photo-wall-api.ts";
import { fetchQuests } from "#src/event/quests-api.ts";
import { questsOf } from "#src/event/quest-list.ts";
import { knowsAll } from "#src/event/running-now.ts";

const NOTHING: Around = { held: null, sessions: null, maps: null, news: [], photos: [] };

/** The quest list has a memory of its own, which `fetchQuests` keeps. */
export type AroundPart = "quests" | keyof Around;
const PARTS: readonly AroundPart[] = ["quests", "held", "sessions", "maps", "news", "photos"];

const NEWS_SHOWN = 2;

/** One read for each part: what it found, or null when it found out nothing and what the phone knew stays. */
const READS: Readonly<Record<AroundPart, (eventId: string) => Promise<Partial<Around> | null>>> = {
  quests: (eventId) => fetchQuests(api.session, eventId).then(() => null),
  held: async (eventId) => {
    const answer = await fetchHeldPrizes(api.session, eventId);
    return answer.kind === "held" ? { held: answer.held } : null;
  },
  sessions: async (eventId) => {
    const answer = await fetchAgenda(api.session, eventId);
    return answer.kind === "agenda" ? { sessions: answer.sessions } : null;
  },
  maps: async (eventId) => {
    const answer = await fetchMaps(api.session, eventId);
    return answer.kind === "maps" ? { maps: answer.data } : null;
  },
  news: async (eventId) => {
    const news = await fetchAnnouncements(api.session, eventId, NEWS_SHOWN);
    return news === null ? null : { news: news.slice(0, NEWS_SHOWN) };
  },
  photos: async (eventId) => {
    const answer = await fetchPhotoWall(api.session, eventId);
    if (answer.kind === "failed") return null;
    const before = { kind: "photos", photos: aroundOf(eventId)?.photos ?? [] } as const;
    const wall = keptWall(before, answer, Date.now());
    return { photos: wall.kind === "photos" ? wall.photos : [] };
  },
};

async function readPart(eventId: string, part: AroundPart): Promise<void> {
  const note = askAround();
  const found = await READS[part](eventId);
  if (found !== null) note(eventId, { ...(aroundOf(eventId) ?? NOTHING), ...found });
}

/** Someone the player just blocked is gone from the wall at once. */
export function dropPhotosOf(eventId: string, username: string): void {
  const known = aroundOf(eventId);
  if (known === null) return;
  noteAround(eventId, {
    ...known,
    photos: known.photos.filter((photo) => photo.username !== username),
  });
}

/**
 * Reads the wanted parts whenever a person looks at Home again. Each part answers for itself: a failed one says nothing
 * here, its own page does. What was read before stands at once. `status` is where the event is, once that is known.
 */
export function useAround(
  eventId: string,
  wanted: readonly AroundPart[],
  status: string | undefined,
) {
  const names = wanted.join();
  const read = useCallback(async () => {
    const parts = PARTS.filter((part) => names.split(",").includes(part));
    await Promise.all(parts.map((part) => readPart(eventId, part)));
  }, [eventId, names]);
  const again = useFresh(read);
  useMoreToKnow(eventId, wanted.includes("quests"), status);
  const known = useKnownAround(eventId) ?? NOTHING;
  const around: Around = {
    held: known.held,
    sessions: wanted.includes("sessions") ? known.sessions : NOTHING.sessions,
    maps: wanted.includes("maps") ? known.maps : null,
    news: wanted.includes("news") ? known.news : NOTHING.news,
    photos: wanted.includes("photos") ? known.photos : NOTHING.photos,
  };
  return { around, again };
}

/** What the live answer names, so that only something new among it is looked at. */
const namesIn = ({ polls, flash, boosts }: LiveState): string =>
  [...polls, ...flash]
    .map((quest) => quest.questId)
    .concat(boosts.map((boost) => boost.boostId))
    .join();

/** What changes over Home while it stands there: a payment, the event opens or ends, a quest or double points begin. */
function useMoreToKnow(eventId: string, quests: boolean, status: string | undefined): void {
  const { paidCount } = useEvent();
  const live = useLive();
  const latest = useRef(live);
  latest.current = live;
  const names = namesIn(live);
  const before = useRef({ paidCount, status });
  useEffect(() => {
    const was = before.current;
    before.current = { paidCount, status };
    const turned = was.status !== undefined && was.status !== status;
    if (was.paidCount === paidCount && !turned) return;
    void readPart(eventId, "held");
    if (quests) void readPart(eventId, "quests");
  }, [eventId, paidCount, quests, status]);
  useEffect(() => {
    const list = questsOf(eventId);
    if (quests && list !== null && !knowsAll(list, latest.current))
      void readPart(eventId, "quests");
  }, [eventId, names, quests]);
}
