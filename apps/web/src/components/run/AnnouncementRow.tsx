"use client";

import {
  formatEventTime,
  formatNumber,
  type AnnouncementState,
  type AnnouncementView,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { useHold } from "#src/components/HeldNotice.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLanguage } from "#src/lib/announcements.ts";
import { dayTime } from "#src/lib/clock.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";

const NOT_SENT = {
  event_closed: "announcements.page.skip.eventClosed",
  not_live: "announcements.page.skip.notLive",
  late: "announcements.page.skip.late",
  held: "announcements.page.skip.held",
} as const satisfies Record<NonNullable<AnnouncementView["skipReason"]>, MessageKey>;

/** One that went out gets no chip: that is as usual, and its time says it. */
const CHIP: Readonly<Partial<Record<AnnouncementState, "info" | "neutral" | "warning">>> = {
  scheduled: "info",
  cancelled: "neutral",
  skipped: "warning",
};

const ICON = {
  scheduled: "clock",
  sent: "check",
  cancelled: "blocked",
  skipped: "alert",
} as const satisfies Record<AnnouncementState, IconName>;

type About = Readonly<{ language: Language; one: AnnouncementView }>;

/** Where an announcement stands, when it did not simply go out. */
export function AnnouncementChips({ language, one }: About) {
  const t = useTranslator(language);
  const held = useHold("announcement", one.id) !== undefined;
  const tone = CHIP[one.status];
  return (
    <>
      {held ? <Badge tone="danger">{t("liveOps.unpublished")}</Badge> : null}
      {tone === undefined ? null : (
        <Badge tone={tone}>{t(`announcements.page.status.${one.status}`)}</Badge>
      )}
      {one.rehearsal ? <Badge tone="info">{t("announcements.page.rehearsal")}</Badge> : null}
    </>
  );
}

/** When it went out or will, how many it has reached, and why it did not go. `whole` gives the time with its date. */
export function useAnnouncementFacts(language: Language, whole = false) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return ({ status, sendAt, sentAt, delivered, delivering, skipReason }: AnnouncementView) => {
    const at = new Date(sentAt ?? sendAt);
    const time = whole
      ? formatEventTime(at, zone, language)
      : dayTime(at, Date.now(), zone, language);
    return [
      status === "sent"
        ? t("announcements.page.sentAt", { time })
        : status === "scheduled"
          ? t("announcements.page.scheduledFor", { time })
          : time,
      delivered === null
        ? null
        : t("announcements.page.delivered", { count: formatNumber(delivered, language) }),
      delivering ? t("announcements.page.delivering") : null,
      skipReason === null ? null : t(NOT_SENT[skipReason]),
    ];
  };
}

/** One announcement in the list. */
export function AnnouncementRow({
  language,
  one,
  href,
  cancel,
}: About &
  Readonly<{
    href: string;
    /** Left out where nothing can be cancelled any more. */
    cancel?: ((one: AnnouncementView) => void) | undefined;
  }>) {
  const t = useTranslator(language);
  const facts = useAnnouncementFacts(language);
  return (
    <ListRow
      language={language}
      icon={ICON[one.status]}
      title={inLanguage(one, language).title}
      href={href}
      state={<AnnouncementChips language={language} one={one} />}
      facts={facts(one)}
      menu={[
        cancel !== undefined && {
          label: t("announcements.page.cancel"),
          icon: "blocked",
          danger: true,
          select: () => cancel(one),
        },
      ]}
    />
  );
}
