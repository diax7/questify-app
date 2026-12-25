import { NewEventFlow } from "#src/components/new-event/NewEventFlow.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** A new event, saved as a draft until Questify activates it. */
export default async function NewEventPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <NewEventFlow
      language={page.language}
      organizerId={organizerId}
      canCreate={page.membership.eventScope === null}
    />
  ) : null;
}
