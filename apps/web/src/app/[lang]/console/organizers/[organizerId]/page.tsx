import { notFound } from "next/navigation";
import { OrganizerPage } from "#src/components/console/OrganizerPage.tsx";
import { isEventId } from "#src/lib/console.ts";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** One organizer in the console: its events, team, features and history (T-701). Platform admins only. */
export default async function ConsoleOrganizerPage({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await consolePage(lang);
  if (!isEventId(organizerId)) {
    notFound();
  }
  const ownId = page.kind === "admin" ? page.me.id : "";
  return <OrganizerPage language={page.language} organizerId={organizerId} ownId={ownId} />;
}
