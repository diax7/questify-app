"use client";

import { formatEventTime, type Language } from "@questify/shared";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import { dateAndTime, shortTime } from "#src/lib/clock.ts";

/** How long something has waited ("5 minutes ago"); the moment itself, in the event's zone, is its tooltip. */
export function Ago({
  iso,
  language,
  says = (time) => time,
}: Readonly<{
  iso: string;
  language: Language;
  /** The words around it: "Oldest: 5 minutes ago". */
  says?: (time: string) => string;
}>) {
  const zone = useEventZone();
  return (
    <time dateTime={iso} title={formatEventTime(new Date(iso), zone, language)}>
      {says(agoText(minutesSince(iso, Date.now()), language))}
    </time>
  );
}

/** A moment that is over, told in the event's zone. */
export function Moment({ iso, language }: Readonly<{ iso: string; language: Language }>) {
  const zone = useEventZone();
  return <time dateTime={iso}>{formatEventTime(new Date(iso), zone, language)}</time>;
}

/** The same moment in a list, where every row has one: "18:57", "Wed 18:57". The whole date is its tooltip. */
export function ShortMoment({ iso, language }: Readonly<{ iso: string; language: Language }>) {
  const zone = useEventZone();
  const at = new Date(iso);
  return (
    <time dateTime={iso} title={formatEventTime(at, zone, language)}>
      {shortTime(at, Date.now(), zone, language)}
    </time>
  );
}

/** The same in a list that goes back for weeks: "24 Dec · 18:57", so one stands under the other. */
export function DatedMoment({ iso, language }: Readonly<{ iso: string; language: Language }>) {
  const zone = useEventZone();
  const at = new Date(iso);
  return (
    <time dateTime={iso} title={formatEventTime(at, zone, language)}>
      {dateAndTime(at, zone, language)}
    </time>
  );
}
