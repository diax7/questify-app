"use client";

import { EventState } from "#src/components/organizer/EventState.tsx";
import { useEventInfo, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useOtherEvents, type OtherEvents } from "#src/components/organizer/use-other-events.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { STATUS_TONE, nameFor, type EventView } from "#src/lib/events.ts";
import type { Translate } from "#src/lib/language.ts";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuPanel, useMenu, type MenuHandle, type MenuItem } from "#src/ui/Menu.tsx";
import { ShortLine } from "#src/ui/Text.tsx";
import styles from "#src/components/organizer/event-menu.module.css";

/** The events someone moves between; the rest are one press further. */
const RECENT = 5;

const nameOf = ({ facts, language }: EventInfo, t: Translate): string =>
  facts === null ? t("events.title") : nameFor(facts, language);

/** The open event's name and state over its menu. It opens the organizer's other events, all of them, and a new one. */
export function EventSwitcher({
  info,
  others,
}: Readonly<{ info: EventInfo; others: OtherEvents }>) {
  const t = useTranslator(info.language);
  const { menu, trigger } = useMenu();
  return (
    <div className={styles.over}>
      <button type="button" className={styles.switcher} {...trigger}>
        <ScreenReaderOnly>{t("studio.menu.switchEvent")}: </ScreenReaderOnly>
        <span className={styles.event}>
          <bdi className={styles.eventName}>{nameOf(info, t)}</bdi>
          <EventState language={info.language} plain />
        </span>
        <Icon name="switch" />
      </button>
      <EventsPanel info={info} others={others} menu={menu} />
    </div>
  );
}

/**
 * The same switcher in the top bar, for a window with no room for the column: which event is open and how it stands, on
 * every page of it. The bar stays in sight over drawers and questions (`data-event-bar`, `shell.module.css`), so nobody
 * writes to one event and means another.
 */
export function EventInBar() {
  const info = useEventInfo();
  return info === null ? null : <InBar info={info} />;
}

function InBar({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  const others = useOtherEvents(info.organizerId, info.eventId);
  const { menu, trigger } = useMenu();
  return (
    <div className={styles.here} data-event-bar="">
      <button type="button" className={styles.hereSwitch} {...trigger}>
        <ScreenReaderOnly>{t("studio.menu.switchEvent")}: </ScreenReaderOnly>
        <span className={styles.hereName}>
          <ShortLine>{nameOf(info, t)}</ShortLine>
          <Icon name="switch" />
        </span>
        <EventState language={info.language} plain bare />
      </button>
      <EventsPanel info={info} others={others} menu={menu} />
    </div>
  );
}

function EventsPanel({
  info: { language, organizerId, canCreate },
  others,
  menu,
}: Readonly<{ info: EventInfo; others: OtherEvents; menu: MenuHandle }>) {
  const t = useTranslator(language);
  const events = `/${language}/organizers/${organizerId}/events`;
  const line = (event: EventView): MenuItem => ({
    label: nameFor(event, language),
    href: `${events}/${event.id}`,
    state: (
      <Badge tone={STATUS_TONE[event.statusNow]}>{t(`events.status.${event.statusNow}`)}</Badge>
    ),
  });
  return (
    <MenuPanel
      menu={menu}
      name={t("studio.menu.switchEvent")}
      title={t("studio.menu.switchEvent")}
      side="start"
      opened={others.ask}
      sections={[
        {
          items: (others.events ?? []).slice(0, RECENT).map(line),
          note: others.events === null ? waitNote(others, t) : undefined,
        },
        {
          items: [
            { label: t("events.all"), icon: "list", href: events },
            canCreate && { label: t("events.new"), icon: "plus", href: `${events}/new` },
          ],
        },
      ]}
    />
  );
}

const waitNote = ({ failed }: OtherEvents, t: Translate): string =>
  t(failed ? "state.failed" : "common.loading");
