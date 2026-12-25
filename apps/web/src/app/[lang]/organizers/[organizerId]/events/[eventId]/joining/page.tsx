import { JoiningPage as Joining } from "#src/components/joining/JoiningPage.tsx";
import { eventLink } from "#src/lib/event-link.ts";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/**
 * How people come into an event: its link, code and poster, who can join and what they are asked (T-212), the guest list,
 * and who sees which category and reward (T-220).
 */
export default async function JoiningPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <Joining
      language={page.language}
      organizerId={organizerId}
      eventId={eventId}
      origin={new URL(eventLink("code", page.language)).origin}
    />
  ) : null;
}
