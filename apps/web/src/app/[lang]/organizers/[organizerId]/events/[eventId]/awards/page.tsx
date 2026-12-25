import { GivePage } from "#src/components/players/GivePage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** Points given by hand (T-207): giving them, every gift so far, and the owner's limits. */
export default async function AwardsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <GivePage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
