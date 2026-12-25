import { notFound } from "next/navigation";
import { PlayerPage } from "#src/components/console/PlayerPage.tsx";
import { isEventId } from "#src/lib/console.ts";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string; playerId: string }> }>;

/** One player in the console: their record and what the Questify team can do (T-704). Platform admins only. */
export default async function ConsolePlayerPage({ params }: Props) {
  const { lang, playerId } = await params;
  const page = await consolePage(lang);
  if (!isEventId(playerId)) {
    notFound();
  }
  return <PlayerPage language={page.language} playerId={playerId} />;
}
