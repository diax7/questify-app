import type { MemberSponsor } from "@questify/shared";
import { useMemo } from "react";
import { api } from "#src/api/app-session.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchQuests, type QuestsView } from "#src/event/quests-api.ts";
import { fetchShop, type ShopReward } from "#src/event/shop-api.ts";
import { fetchSponsors, lookupOf } from "#src/event/sponsors.ts";
import { useVenueMaps } from "#src/event/use-venue-maps.ts";
import { toHome } from "#src/places/again.ts";
import { boothOn, questsOfSponsor } from "#src/places/spots.ts";
import { useTrail } from "#src/places/use-event-map.ts";
import { useRead } from "#src/questify/use-read.ts";

const NOTHING: readonly ShopReward[] = [];

/** The event's rewards, to show the ones a sponsor gives. Without them the page is whole all the same. */
function useRewards(eventId: string) {
  const { featureOn } = useEvent();
  const on = featureOn("shop");
  return useRead(async () => {
    if (!on) return NOTHING;
    const answer = await fetchShop(api.session, eventId);
    return answer.kind === "shop" ? answer.view.rewards : null;
  }, [eventId, on]);
}

/** The event's sponsors: what the event knows of them already, then what the server says when this page is looked at. */
function useLookup(eventId: string) {
  const { sponsors: held } = useEvent();
  const read = useRead(async () => {
    const answer = await fetchSponsors(api.session, eventId);
    if (answer.kind === "signed_out") return toHome();
    return answer.kind === "sponsors" ? answer.data : null;
  }, [eventId]);
  const { data } = read;
  const lookup = useMemo(() => (data === null ? held : lookupOf(data)), [data, held]);
  return { read, lookup };
}

/** Everything a sponsor's own page is made of: who it is, what it presents and gives, and where its booth stands. */
export function useSponsor(eventId: string, sponsorId: string) {
  const { featureOn } = useEvent();
  const { read, lookup } = useLookup(eventId);
  const quests = useRead<QuestsView>(async () => {
    const answer = await fetchQuests(api.session, eventId);
    if (answer.kind === "signed_out") return toHome();
    return answer.kind === "quests" ? answer.view : null;
  }, [eventId]);
  const rewards = useRewards(eventId);
  const maps = useVenueMaps(eventId, featureOn("maps"));
  // The list the trail holds is the newest there is: a quest that was finished a moment ago is finished here as well.
  const trail = useTrail(eventId);
  const sponsor = lookup.byId(sponsorId);
  return {
    /** Null for one that is no longer among the event's sponsors. */
    sponsor: { ...read, data: lookup.read ? { is: sponsor ?? null } : null },
    quests: {
      ...quests,
      data: trail === null ? null : questsOfSponsor(sponsorId, lookup, trail),
    },
    rewards: {
      ...rewards,
      data: rewards.data?.filter(({ id }) => lookup.of("reward", id)?.id === sponsorId) ?? null,
    },
    boothOf: (one: MemberSponsor) => (maps === undefined ? null : boothOn(maps, one)),
    pull: {
      pulling: read.pulling,
      pull: () => {
        read.pull();
        quests.pull();
        rewards.pull();
      },
    },
  };
}

export type SponsorPageData = ReturnType<typeof useSponsor>;
