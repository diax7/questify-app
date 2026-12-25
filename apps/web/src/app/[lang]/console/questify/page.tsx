import { QuestifyPage } from "#src/components/console/QuestifyPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** Questify's own quests and campaigns (T-403c). Platform admins only; the API checks again on every call. */
export default async function ConsoleQuestifyPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <QuestifyPage language={page.language} />;
}
