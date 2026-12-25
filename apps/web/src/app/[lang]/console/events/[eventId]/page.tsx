import { notFound } from "next/navigation";
import { EventPage } from "#src/components/console/EventPage.tsx";
import { webConfig } from "#src/lib/config.ts";
import { dashboardHref } from "#src/lib/console-host.ts";
import { isEventId } from "#src/lib/console.ts";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; eventId: string }> }>;

/** One event in the console: what Questify decided about it, support access and suspension (T-210, T-701). Platform admins only. */
export default async function ConsoleEventPage({ params }: Props) {
  const { lang, eventId } = await params;
  const page = await consolePage(lang);
  if (!isEventId(eventId)) {
    notFound();
  }
  return (
    <EventPage
      language={page.language}
      eventId={eventId}
      dashboardBase={dashboardHref(webConfig(), "")}
    />
  );
}
