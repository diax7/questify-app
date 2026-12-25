import { OperatorsPage } from "#src/components/onsite/OperatorsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** The people at an event's stations, with the codes and invites that bring them there (T-204). */
export default async function EventOperatorsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <OperatorsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
