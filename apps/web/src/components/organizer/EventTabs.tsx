"use client";

import { useSearchParams } from "next/navigation";
import {
  eventPages,
  useEventInfo,
  useEventPage,
  useWaits,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { EVENT_PAGES, pagesFor } from "#src/lib/dashboard-nav.ts";
import { linkOf, menuTabs } from "#src/lib/menu-rows.ts";
import { PageTabs } from "#src/ui/PageTabs.tsx";

/** The sister pages of the open page. The event's frame gives them to every page's head, so no page draws its own. */
export function EventTabs() {
  const info = useEventInfo();
  return info === null ? null : <TabsOf info={info} />;
}

function TabsOf({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  const waits = useWaits();
  const open = useEventPage();
  const view = useSearchParams().get("view");
  return (
    <PageTabs
      {...menuTabs({
        rows: pagesFor(info.gates),
        base: eventPages(info),
        t,
        open,
        lit: linkOf(EVENT_PAGES, open),
        view,
        waits,
      })}
    />
  );
}
