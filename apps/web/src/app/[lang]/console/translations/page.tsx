import { TextsPage } from "#src/components/console/TextsPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** Every text of the product in Arabic and English, changed live (T-702). Platform admins only. */
export default async function ConsoleTranslationsPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <TextsPage language={page.language} />;
}
