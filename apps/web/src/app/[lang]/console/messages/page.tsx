import { MessagesPage } from "#src/components/console/MessagesPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** Pushes to a group of players and the contact details (T-706, T-706b, FR-1777, FR-1780, FR-1731). Platform admins only. */
export default async function ConsoleMessagesPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <MessagesPage language={page.language} />;
}
