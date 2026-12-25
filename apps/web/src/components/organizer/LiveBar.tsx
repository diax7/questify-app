"use client";

import {
  eventPages,
  useEventInfo,
  useEventPage,
  useWaits,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EVENT_PAGES, pagesFor } from "#src/lib/dashboard-nav.ts";
import { linkOf, placesBehind, waitingOn, type Waits } from "#src/lib/menu-rows.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuCount } from "#src/ui/MenuCount.tsx";
import { Waiting } from "#src/ui/PageTabs.tsx";
import { MENU_COUNT_ID } from "#src/ui/ShellFrame.tsx";
import { useShellMenu } from "#src/ui/shell-menu.ts";
import { ShortLine } from "#src/ui/Text.tsx";
import styles from "#src/components/organizer/event-menu.module.css";

/** The four pages someone runs an event from, standing in the crowd with a phone. */
const PAGES = [
  { slug: "", icon: "overview", label: "studio.menu.overview" },
  { slug: "control", icon: "sliders", label: "studio.menu.control" },
  { slug: "inbox", icon: "inbox", label: "inbox.title" },
  { slug: "players", icon: "users", label: "studio.menu.players" },
] as const;

const BAR_COUNT_ID = "bar-count";

const waitingBehind = (info: EventInfo, waits: Waits, slug: string): number =>
  waitingOn(waits, placesBehind(pagesFor(info.gates), slug));

/** What waits behind the live bar's own Menu button: everything that has no button of its own in the bar. */
const waitingElsewhere = (info: EventInfo, waits: Waits): number =>
  waitingOn(waits) - PAGES.reduce((sum, { slug }) => sum + waitingBehind(info, waits, slug), 0);

/** While the event is live, a phone's menu is a bar at the bottom edge: four pages and the whole menu. */
export function LiveBar() {
  const info = useEventInfo();
  return info?.facts?.statusNow === "live" ? <BarOf info={info} /> : null;
}

function BarOf({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  const waits = useWaits();
  const open = linkOf(EVENT_PAGES, useEventPage());
  const menu = useShellMenu();
  const elsewhere = waitingElsewhere(info, waits);
  return (
    <nav className={styles.bar} aria-label={t("studio.rightNow")} data-live-bar="">
      {PAGES.map(({ slug, icon, label }) => {
        const count = waitingBehind(info, waits, slug);
        return (
          <AppLink
            key={slug}
            href={`${eventPages(info)}${slug === "" ? "" : `/${slug}`}`}
            className={styles.place}
            aria-current={slug === open ? "page" : undefined}
          >
            <Icon name={icon} />
            <ShortLine>{t(label)}</ShortLine>
            <Waiting count={count} says={t("studio.menu.waiting", { count })} />
          </AppLink>
        );
      })}
      <button
        type="button"
        className={styles.place}
        aria-expanded={menu.open}
        aria-controls="shell-drawer"
        aria-describedby={BAR_COUNT_ID}
        onClick={(pressed) => menu.toggle(pressed.currentTarget)}
      >
        <Icon name="menu" />
        <ShortLine>{t("dashNav.menu")}</ShortLine>
        <MenuCount
          id={BAR_COUNT_ID}
          count={elsewhere}
          says={t("studio.menu.waiting", { count: elsewhere })}
        />
      </button>
    </nav>
  );
}

/** The same sum on the top bar's Menu button, which has no pages beside it: everything that waits in the event. */
export function EventMenuCount() {
  const info = useEventInfo();
  const t = useTranslator(info?.language ?? "en");
  const waits = useWaits();
  const count = waitingOn(waits);
  return info === null ? null : (
    <MenuCount id={MENU_COUNT_ID} count={count} says={t("studio.menu.waiting", { count })} />
  );
}
