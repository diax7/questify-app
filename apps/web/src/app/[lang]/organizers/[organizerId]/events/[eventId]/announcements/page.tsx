import { HoldsScope } from "#src/components/HeldNotice.tsx";
import { AnnouncementsPage } from "#src/components/run/AnnouncementsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** The event's announcements (T-502), with what Questify unpublished of them. */
export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <HoldsScope organizerId={organizerId} eventId={eventId}>
      <AnnouncementsPage language={page.language} organizerId={organizerId} eventId={eventId} />
    </HoldsScope>
  ) : null;
}
