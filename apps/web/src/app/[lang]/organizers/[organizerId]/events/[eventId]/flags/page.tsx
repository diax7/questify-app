import { FlagsPage } from "#src/components/inbox/FlagsPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string; eventId: string }> }>;

/** An event's flagged activity (T-209): `?show=closed` lists the closed cases, `?edit=` opens one of them. */
export default async function EventFlagsPage({ params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <FlagsPage
      language={page.language}
      organizerId={organizerId}
      eventId={eventId}
      owner={page.membership.role === "owner"}
    />
  ) : null;
}
