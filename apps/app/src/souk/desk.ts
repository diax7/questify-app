import { formatTimeWindow } from "@questify/shared";
import { router } from "expo-router";
import { useCallback } from "react";
import { useEvent } from "#src/event/EventContext.tsx";
import { venuePlaces } from "#src/event/maps.ts";
import type { ShopView } from "#src/event/shop-api.ts";
import { useVenueMaps } from "#src/event/use-venue-maps.ts";
import { deskTime } from "#src/event/waiting.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

export type Desk = ShopView["shop"]["desk"];

/** Where the prize desk stands, whether somebody is there now, and all its hours when there are several (FR-505). */
export function useDeskWords(desk: Desk, now: number) {
  const { t, language } = useI18n();
  const place = desk.location === null ? "" : textIn(desk.location, language);
  const time = deskTime(desk, now);
  const at = "at" in time ? whenText(time.at, now, desk.timeZone, language) : "";
  const open = {
    open: null,
    until: t("town.openUntil", { time: at }),
    opens: t("town.deskOpens", { time: at }),
    closed: t("town.closed"),
  }[time.kind];
  const hours = (desk.hours ?? []).map((window) =>
    formatTimeWindow(new Date(window.opensAt), new Date(window.closesAt), desk.timeZone, language),
  );
  return { place, open, hours: hours.length > 1 ? hours.join("\n") : null };
}

/** Opens the event's map at the desk; undefined while no pin of the map has the desk's name. */
export function useDeskPin(desk: Desk): (() => void) | undefined {
  const { language } = useI18n();
  const { eventId, featureOn } = useEvent();
  const place = desk.location === null ? "" : textIn(desk.location, language);
  const maps = useVenueMaps(eventId, place !== "" && featureOn("maps"));
  const spot = venuePlaces(maps, language).get(place.trim().toLowerCase());
  const map = spot?.map;
  const pin = spot?.pin;
  const show = useCallback(() => {
    if (map === undefined || pin === undefined) return;
    router.push({ pathname: "/event/[eventId]/maps", params: { eventId, map, pin } });
  }, [eventId, map, pin]);
  return map === undefined ? undefined : show;
}
