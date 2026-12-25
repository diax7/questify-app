import { SouvenirsPage } from "#src/components/souvenirs/SouvenirsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

export default async function Page({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <SouvenirsPage language={page.language} organizerId={organizerId} eventId={eventId} />
  ) : null;
}
