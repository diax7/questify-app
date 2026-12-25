import { EventHome } from "#src/components/overview/EventHome.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** One event: what it needs before it starts (T-618), how it goes while it runs, what is left after it. */
export default async function EventPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? <EventHome /> : null;
}
