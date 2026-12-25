import { HistoryPage } from "#src/components/history/HistoryPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** Who changed what in the event, and the changes prepared for it (FR-1029, FR-1034, FR-1035). */
export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <HistoryPage
      key={eventId}
      language={page.language}
      organizerId={organizerId}
      eventId={eventId}
    />
  ) : null;
}
