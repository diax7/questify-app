"use client";

import { formatNumber } from "@questify/shared";
import { eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { questsDone, type ControlView } from "#src/lib/control-room.ts";
import { infoTip } from "#src/ui/info.tsx";

/** The evening in five numbers (FR-1028): who joined, who plays, what they did, then the two that lead to what waits. */
export function LiveNumbers({
  info,
  view,
}: Readonly<{ info: Pick<EventInfo, "language" | "organizerId" | "eventId">; view: ControlView }>) {
  const { language } = info;
  const { counts, limit } = view;
  // The Inbox holds the flagged cases too, so its number is the same wherever it stands.
  const inbox = counts.inbox + counts.flags;
  const t = useTranslator(language);
  const pages = eventPages(info);
  const number = (value: number) => formatNumber(value, language);
  return (
    <NumberStrip
      label={t("control.counters")}
      numbers={[
        {
          label: t("studio.menu.players"),
          value: number(counts.players),
          most: limit === null ? undefined : number(limit),
          href: `${pages}/players`,
        },
        {
          label: t("studio.playing"),
          value: number(counts.online),
          info: infoTip(t, "control.online"),
        },
        { label: t("studio.done"), value: number(questsDone(view)) },
        {
          label: t("inbox.title"),
          value: number(inbox),
          href: `${pages}/inbox`,
          waits: inbox > 0,
        },
        {
          label: t("studio.low"),
          value: number(counts.lowStock),
          href: `${pages}/rewards`,
          waits: counts.lowStock > 0,
        },
      ]}
    />
  );
}
