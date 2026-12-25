import { SponsorsPage } from "#src/components/sponsors/SponsorsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's sponsors (T-507): each under its tier with what it presents, and the form of each. */
export default async function EventSponsorsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <SponsorsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
