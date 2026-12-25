import { InboxPage } from "#src/components/inbox/InboxPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** The event's Inbox (T-616): everything that waits for the team in one queue; `?edit=ticket-12` opens one request. */
export default async function InboxRoute({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <InboxPage
      language={page.language}
      organizerId={organizerId}
      eventId={eventId}
      owner={page.membership.role === "owner"}
    />
  ) : null;
}
