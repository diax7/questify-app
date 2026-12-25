"use client";

import {
  useEventInfo,
  useEventPage,
  eventPages,
  useWaits,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { EventSwitcher } from "#src/components/organizer/EventSwitcher.tsx";
import { useOtherEvents, type OtherEvents } from "#src/components/organizer/use-other-events.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EVENT_GROUPS, EVENT_PAGES, OPEN_GROUPS, pagesFor } from "#src/lib/dashboard-nav.ts";
import { nameFor } from "#src/lib/events.ts";
import type { MenuPlace } from "#src/lib/menu-places.ts";
import { linkOf, menuGroups, menuPlaces } from "#src/lib/menu-rows.ts";
import { SideMenu } from "#src/ui/SideMenu.tsx";

/** The menu of one event, in the order of its life (section 4 of the finish program's organizer audit). */
export function EventMenu() {
  const info = useEventInfo();
  return info === null ? null : <MenuOf info={info} />;
}

function MenuOf({ info }: Readonly<{ info: EventInfo }>) {
  const { language, organizerId, eventId, gates, facts } = info;
  const t = useTranslator(language);
  const open = useEventPage();
  const waits = useWaits();
  const others = useOtherEvents(organizerId, eventId);
  const pages = { rows: pagesFor(gates), base: eventPages(info), t };
  return (
    <SideMenu
      language={language}
      top={<EventSwitcher info={info} others={others} />}
      groups={menuGroups({
        ...pages,
        groups: EVENT_GROUPS,
        open,
        lit: linkOf(EVENT_PAGES, open),
        waits,
      })}
      store={`questify:menu:${eventId}`}
      first={OPEN_GROUPS[facts?.statusNow ?? "draft"]}
      search={{
        label: t("studio.menu.search"),
        none: t("studio.list.noMatch"),
        places: [...menuPlaces(pages), ...otherPlaces(info, others)],
        opened: others.ask,
      }}
    />
  );
}

/** The person's other events, found by their name in either language and by their join code. */
function otherPlaces(
  { language, organizerId }: EventInfo,
  { events }: OtherEvents,
): readonly MenuPlace[] {
  return (events ?? []).map((event) => ({
    key: `event ${event.id}`,
    href: `/${language}/organizers/${organizerId}/events/${event.id}`,
    label: nameFor(event, language),
    icon: "switch",
    also: `${event.name.ar ?? ""} ${event.name.en ?? ""} ${event.joinCode}`,
  }));
}
