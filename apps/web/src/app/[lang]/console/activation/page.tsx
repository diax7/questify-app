import { ActivationPage } from "#src/components/console/ActivationPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{
  params: Promise<{ lang: string }>;
  searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}>;

/** What organizers ask Questify for: events to open, and with `?view=addons` features to allow. Platform admins only. */
export default async function ConsoleActivationPage({ params, searchParams }: Props) {
  const { lang } = await params;
  const { language } = await consolePage(lang);
  const { view } = await searchParams;
  return <ActivationPage language={language} addons={view === "addons"} />;
}
