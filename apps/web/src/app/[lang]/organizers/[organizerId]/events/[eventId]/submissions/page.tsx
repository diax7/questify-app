import { SubmissionsPage } from "#src/components/inbox/SubmissionsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/**
 * An event's submissions: the review queue, removals and the auto-approved ones to read (T-301). `?show=` opens it on one
 * of its queues, and `?edit=` on one submission.
 */
export default async function EventSubmissionsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <SubmissionsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
