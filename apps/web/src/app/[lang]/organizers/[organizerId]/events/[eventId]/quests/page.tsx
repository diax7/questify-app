import { QuestsPage } from "#src/components/quests/QuestsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's quests, stage by stage. An event out of reach shows the API's answer. */
export default async function EventQuestsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <QuestsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
