import { BoostsPage } from "#src/components/run/BoostsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's double points (T-307): what runs, what is to come and what is over. */
export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <BoostsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
