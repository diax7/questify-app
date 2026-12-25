import { CodesPage } from "#src/components/codes/CodesPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's printed codes. An event out of reach shows the API's answer. */
export default async function EventCodesPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <CodesPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
