import { AgendaPage } from "#src/components/agenda/AgendaPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's agenda (T-505): each evening with its hours, its stages and its sessions, and the form of each. */
export default async function SessionsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <AgendaPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
