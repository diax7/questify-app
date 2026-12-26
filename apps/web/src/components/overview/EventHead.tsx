"use client";

import type { Language } from "@questify/shared";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import styles from "#src/components/overview/overview.module.css";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import type { EventFacts } from "#src/lib/event-frame.ts";
import { nameFor } from "#src/lib/events.ts";
import type { Step } from "#src/lib/overview.ts";
import { untilFacts, whenFacts } from "#src/lib/spans.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Button, ButtonLink, type ButtonVariant } from "#src/ui/Button.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** The event as its own page knows it: who looks at it, and its name, state and times. */
export type Own = Readonly<{ info: EventInfo; facts: EventFacts }>;

/** The steps that are done on this very page, by their address: pressing one does it, or goes to it. */
export type HereSteps = Readonly<Partial<Record<string, () => void>>>;

/** A step as a button. Most lead to the page where the thing is done. */
export function StepButton({
  info,
  step,
  here = {},
  busy = false,
  variant,
  size,
  icon,
  name,
  label,
}: Readonly<{
  info: EventInfo;
  step: Step;
  here?: HereSteps;
  busy?: boolean;
  variant?: ButtonVariant;
  size?: "sm";
  icon?: IconName;
  /** What it is about, for a screen reader, where the button alone would not say it. */
  name?: string;
  /** Shorter words than the step's own, where its row says the rest. */
  label?: string | undefined;
}>) {
  const t = useTranslator(info.language);
  const says = label ?? t(step.says);
  const act = here[step.path];
  const look = { variant, size, "aria-label": name === undefined ? undefined : `${says}: ${name}` };
  const inside = (
    <>
      {icon === undefined ? null : <Icon name={icon} />}
      {says}
    </>
  );
  return act === undefined ? (
    <ButtonLink {...look} href={`${eventPages(info)}${step.path}`}>
      {inside}
    </ButtonLink>
  ) : (
    <Button {...look} disabled={busy} aria-busy={busy} onClick={act}>
      {inside}
    </Button>
  );
}

/**
 * To end a running event before its time, for a menu: only its owner can, and it asks first. The same line and the same
 * question on the event's own page and in the control room.
 */
export function useEndEvent(
  info: EventInfo,
): Readonly<{ line: MenuItems[number]; dialog: ReactNode }> {
  const { language, owner, facts } = info;
  const t = useTranslator(language);
  const { change } = useChange(language, eventApi(info));
  const { ask, dialog } = useConfirmation(language);
  const readOnly = useReadOnly();
  if (readOnly || !owner || facts?.statusNow !== "live") return { line: false, dialog };
  const line = {
    label: t("events.end"),
    icon: "clock",
    danger: true,
    select: () =>
      ask({
        title: t("events.endTitle"),
        body: t("events.endBody", { name: nameFor(facts, language) }),
        confirmLabel: t("events.end"),
        tone: "danger",
        run: () =>
          change({ method: "POST", path: "/end", payload: { confirm: true } }, t("events.ended")),
      }),
  } as const;
  return { line, dialog };
}

/** What else can be done with the event, each only where the API takes it from this person; what is harmful asks first. */
export function useEventMenu({ info, facts }: Own) {
  const { language, organizerId, eventId, canCreate } = info;
  const t = useTranslator(language);
  const router = useRouter();
  const { change } = useChange(language, eventApi(info));
  const { ask, dialog } = useConfirmation(language);
  const end = useEndEvent(info);
  const readOnly = useReadOnly();
  const name = nameFor(facts, language);
  const list = `/${language}/organizers/${organizerId}/events`;
  const copy = {
    label: t("studio.row.copy"),
    icon: "copy",
    href: `${list}/new?step=basics&copy=${eventId}`,
  } as const;
  const remove = {
    label: t("events.delete"),
    icon: "trash",
    danger: true,
    select: () =>
      ask({
        title: t("events.deleteTitle"),
        body: t("events.deleteBody", { name }),
        confirmLabel: t("events.delete"),
        tone: "danger",
        run: async () => {
          const gone = await change({ method: "DELETE", path: "" }, t("studio.toast.deleted"));
          if (gone !== null) {
            router.replace(list);
          }
        },
      }),
  } as const;
  const items: MenuItems = readOnly
    ? []
    : [canCreate && copy, facts.statusNow === "draft" && remove, end.line];
  return {
    items,
    dialog: (
      <>
        {dialog}
        {end.dialog}
      </>
    ),
  };
}

/** When the event runs. The small head of a running event says on a phone only what still matters: until when. */
function When({ facts, language }: Readonly<{ facts: EventFacts; language: Language }>) {
  const now = useNow();
  const whole = <Facts facts={whenFacts(facts, now, language)} />;
  return facts.statusNow === "live" ? (
    <>
      <span className={styles.wide}>{whole}</span>
      <span className={styles.narrow}>
        <Facts facts={untilFacts(facts, now, language)} />
      </span>
    </>
  ) : (
    whole
  );
}

/**
 * The top of the event's own page: its cover, name and state, when it runs, the one thing to do next, the rest in a menu.
 * While the event runs it is small on a phone, so what waits for somebody stands on the first screen.
 */
export function EventHead({
  info,
  facts,
  primary,
  primaryReads = false,
  menu,
}: Own & Readonly<{ primary?: ReactNode; primaryReads?: boolean; menu: MenuItems }>) {
  const { language, organizerId, eventId } = info;
  const name = nameFor(facts, language);
  return (
    <PageHeader
      compact={facts.statusNow === "live"}
      picture={
        <EventCover
          organizerId={organizerId}
          eventId={eventId}
          name={facts.name}
          banner={facts.banner}
        />
      }
      titleId="event-title"
      title={<bdi>{name}</bdi>}
      meta={<When facts={facts} language={language} />}
      primary={primary}
      primaryReads={primaryReads}
      menu={
        menu.length === 0 ? undefined : <RowMenu language={language} title={name} items={menu} />
      }
    />
  );
}
