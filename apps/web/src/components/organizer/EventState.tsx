"use client";

import type { Language, MessageKey } from "@questify/shared";
import {
  eventPages,
  useEventInfo,
  useEventPage,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { STATUS_TONE } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import styles from "#src/ui/surface.module.css";

type Standing = Readonly<{
  says: MessageKey;
  tone: "neutral" | "info" | "success" | "warning";
  /** Nobody can join yet: the chip leads to the card that asks Questify to open the event. */
  closed: boolean;
}>;

/** Where the event stands, in one word; null when it could not be read. */
function standingOf({ facts, activation, suspended }: EventInfo): Standing | null {
  if (facts === null) {
    return null;
  }
  if (suspended) {
    return { says: "studio.state.suspended", tone: "warning", closed: false };
  }
  const { statusNow } = facts;
  if (statusNow !== "draft" || activation === null || activation === "activated") {
    return { says: `events.status.${statusNow}`, tone: STATUS_TONE[statusNow], closed: false };
  }
  return activation === "requested"
    ? { says: "studio.state.waitingQuestify", tone: "info", closed: true }
    : { says: "studio.state.notActivated", tone: "warning", closed: true };
}

/**
 * The state chip of the surrounding event. It stands with the event's name, over the menu and in a phone's top bar, so
 * nobody edits a draft wondering why no player can join it. The chip of an event that is not open yet leads to what is
 * needed; `plain` is for a place that is itself a control, `bare` for one with no room for a chip.
 */
export function EventState({
  language,
  plain = false,
  bare = false,
}: Readonly<{ language: Language; plain?: boolean; bare?: boolean }>) {
  const info = useEventInfo();
  const standing = info === null ? null : standingOf(info);
  if (info === null || standing === null) {
    return null;
  }
  const chip = (
    <Badge tone={standing.tone} bare={bare}>
      {translatorFor(language)(standing.says)}
    </Badge>
  );
  return standing.closed && !plain ? (
    <AppLink className={styles.badgeLink} href={`${eventPages(info)}#activation-title`}>
      {chip}
    </AppLink>
  ) : (
    chip
  );
}

/**
 * Beside the title of the event's own page, and only while it leads on: to what opens an event that is not open yet. How an
 * event stands is said once, with its name over the menu.
 */
export function TitleState({ language }: Readonly<{ language: Language }>) {
  const info = useEventInfo();
  const own = useEventPage() === "";
  const closed = info !== null && standingOf(info)?.closed === true;
  return own && closed ? <EventState language={language} /> : null;
}
