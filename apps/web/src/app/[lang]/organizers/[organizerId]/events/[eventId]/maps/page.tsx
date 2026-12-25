import { MapsPage } from "#src/components/maps/MapsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's maps (T-506): each with its picture, the pins on it, and what has no pin yet. */
export default async function EventMapsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <MapsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
