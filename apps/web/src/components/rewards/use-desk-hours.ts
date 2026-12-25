"use client";

import type { Language } from "@questify/shared";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime } from "#src/lib/clock.ts";
import { deskOpening } from "#src/lib/reward-shelf.ts";
import type { DeskView } from "#src/lib/rewards.ts";

/** When the prize desk is open, as the team needs it at `now`; empty while the page does not know the time. */
export function useDeskHours(language: Language, desk: DeskView, now: number | null): string {
  const t = useTranslator(language);
  const zone = useEventZone();
  if (now === null) {
    return "";
  }
  const opening = deskOpening(desk, now);
  switch (opening.kind) {
    case "always":
      return t("office.deskAlways");
    case "over":
      return t("office.deskOver");
    case "open":
      return t("office.deskOpenUntil", { time: dayTime(opening.at, now, zone, language) });
    case "later":
      return t("office.deskOpensAt", { time: dayTime(opening.at, now, zone, language) });
  }
}
