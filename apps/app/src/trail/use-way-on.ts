import { playerTabs } from "@questify/shared";
import { useEffect, useMemo, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import type { StateAction } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Home } from "#src/event/home-api.ts";
import { keptHome } from "#src/event/kept-homes.ts";
import { wayFrom, type Moment } from "#src/event/moment.ts";
import { shopClosed } from "#src/event/shop-window.ts";
import { WAY_WORDS, openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** Where a player goes on from a trail with nothing left to start: the place Home leads to at the same moment. */
export function useWayOn(moment: Extract<Moment, "all" | "between" | "over">): StateAction {
  const { t } = useI18n();
  const { eventId, featureOn, layout } = useEvent();
  const [home, setHome] = useState<Home>();
  useEffect(() => {
    void keptHome(keyValueStore, eventId).then(setHome);
  }, [eventId]);
  const shop = playerTabs(featureOn, layout.bar).some((item) => item.tab === "rewards");
  const way = wayFrom(moment, {
    agenda: featureOn("agenda"),
    rewards: shop && !shopClosed(home?.shopWindow ?? null),
    ranking: home?.rankingOn === true,
    recap: moment === "over" && home?.event.rehearsal !== true,
  });
  // The same one as long as it says the same, or every row of the trail would be drawn anew with the page.
  return useMemo(
    () => ({ label: t(WAY_WORDS[way]), onPress: () => openWay(way, eventId) }),
    [t, way, eventId],
  );
}
