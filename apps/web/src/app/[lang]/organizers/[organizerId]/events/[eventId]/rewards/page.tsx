import { RewardsPage } from "#src/components/rewards/RewardsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's rewards shop. An event out of reach shows the API's answer. */
export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <RewardsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
