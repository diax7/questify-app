"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { boostStateOf, type Boost, type BoostState } from "#src/lib/boosts.ts";
import { dayTime, shortTime } from "#src/lib/clock.ts";
import { textFor } from "#src/lib/quests.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

const STATUS = {
  scheduled: "boosts.page.status.scheduled",
  running: "boosts.page.status.running",
  ended: "boosts.page.status.ended",
} as const satisfies Record<BoostState, string>;

const TONE = { scheduled: "info", running: "success", ended: "neutral" } as const;

/** One stretch of double points: its category, where it stands, when it runs and how often it has paid. */
export function BoostRow({
  language,
  boost,
  now,
  busy,
  stop,
  href,
  menu,
}: Readonly<{
  language: Language;
  boost: Boost;
  now: number;
  busy: boolean;
  /** Left out where nothing can be changed any more. */
  stop?: ((boost: Boost) => void) | undefined;
  href?: string | undefined;
  menu?: MenuItems;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const state = boostStateOf(boost, now);
  const title = textFor(boost.category, language);
  const start = new Date(boost.startsAt);
  const end = new Date(boost.endsAt);
  const whole = (date: Date) => formatEventTime(date, zone, language);
  return (
    <ListRow
      language={language}
      icon="bolt"
      title={title}
      href={href}
      state={<Badge tone={TONE[state]}>{t(STATUS[state])}</Badge>}
      facts={[
        <span key="runs" title={t("boosts.page.window", { start: whole(start), end: whole(end) })}>
          {t("boosts.page.window", {
            start: dayTime(start, now, zone, language),
            // Told from its start on, so the day they share is named once.
            end: shortTime(end, start.getTime(), zone, language),
          })}
        </span>,
        boost.paid === 0
          ? null
          : t("liveOps.doubled", { count: formatNumber(boost.paid, language) }),
        boost.rehearsal ? t("boosts.page.rehearsal") : null,
      ]}
      action={
        state === "running" && stop !== undefined ? (
          <Button
            changes
            size="sm"
            variant="danger"
            disabled={busy}
            aria-label={t("liveOps.rowAction", { action: t("boosts.page.stop"), name: title })}
            onClick={() => stop(boost)}
          >
            {t("boosts.page.stop")}
          </Button>
        ) : undefined
      }
      {...(menu === undefined ? {} : { menu })}
    />
  );
}
