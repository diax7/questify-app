import { DetailsPage } from "#src/components/event/DetailsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** An event's name, place, times and who can join (FR-1001 to FR-1003). An event out of reach shows the API's answer. */
export default async function EventDetailsPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? <DetailsPage language={page.language} /> : null;
}
