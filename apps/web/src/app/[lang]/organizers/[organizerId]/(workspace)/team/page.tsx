import { TeamPage } from "#src/components/team/TeamPage.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; organizerId: string }> }>;

/** An organizer's team. A person who is not a member sees "not found", as the API answers. */
export default async function OrganizerTeam({ params }: Props) {
  const { lang, organizerId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <TeamPage
      language={page.language}
      organizerId={organizerId}
      myRole={page.membership.role}
      myEmail={page.me.email}
    />
  ) : null;
}
