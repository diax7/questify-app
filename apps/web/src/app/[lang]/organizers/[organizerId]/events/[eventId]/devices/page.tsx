import { DevicesPage } from "#src/components/onsite/DevicesPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's stations, kiosks and big screens (T-309): the pages they open, those that are paired, and pairing one. */
export default async function EventDevicesPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DevicesPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
