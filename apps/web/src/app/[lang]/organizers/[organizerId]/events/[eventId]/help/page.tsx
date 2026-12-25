import { HelpPage } from "#src/components/inbox/HelpPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/**
 * An event's Help desk: players' questions and problem reports, answered by the team (T-310). `?status=` and `?kind=`
 * open it on one of its lists, and `?edit=` on one request.
 */
export default async function HelpDeskPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <HelpPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
