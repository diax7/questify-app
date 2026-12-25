import { ExclusionsPage } from "#src/components/players/ExclusionsPage.tsx";
import { PlayersPage } from "#src/components/players/PlayersPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{
  params: Promise<{ lang: string; organizerId: string; eventId: string }>;
  searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}>;

/**
 * An event's people and who waits to be let in (T-208, T-218), and on the tab `?view=excluded` the phones and domains kept
 * out of its ranking.
 */
export default async function EventPlayersPage({ params, searchParams }: Props) {
  const [{ lang, organizerId, eventId }, query] = await Promise.all([params, searchParams]);
  const page = await organizerPage(lang, organizerId);
  if (page.kind !== "member") {
    return null;
  }
  const Page = query["view"] === "excluded" ? ExclusionsPage : PlayersPage;
  return <Page language={page.language} organizerId={organizerId} eventId={eventId} />;
}
