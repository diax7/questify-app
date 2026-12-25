import { ResultsPage } from "#src/components/results/ResultsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** The winners of an event: its prizes and rules, and the results from confirming to handing over (T-214). */
export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <ResultsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
