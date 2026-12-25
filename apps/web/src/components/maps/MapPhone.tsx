"use client";

import type { PreviewTeam } from "@questify/shared";
import { useEffect, useMemo } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";

/** The event's map on the live phone, with what is being typed laid over it, and the card of the pin it is about. */
export function MapPhone({
  mapId,
  pinId,
  laid,
  ...place
}: Place &
  Readonly<{
    mapId: string;
    pinId?: string;
    /** Lays the form over the event; the same function as long as nothing in the form has changed. */
    laid: (event: PreviewTeam) => PreviewTeam;
  }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(() => event && laid(event), [event, laid]);
  const phone = usePhone({ ...place, team });
  const { open } = phone;
  useEffect(
    () => open({ screen: "map", mapId, ...(pinId === undefined ? {} : { pinId }) }),
    [open, mapId, pinId],
  );
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}
