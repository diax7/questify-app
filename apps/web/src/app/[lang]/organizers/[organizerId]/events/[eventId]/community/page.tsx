import { CommunityPage } from "#src/components/community/CommunityPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's community goals (T-306b): what runs, what comes next and what is over, and the form of each. */
export default async function EventCommunityPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <CommunityPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
