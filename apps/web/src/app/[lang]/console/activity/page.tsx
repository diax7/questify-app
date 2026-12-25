import { LogPage } from "#src/components/console/LogPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The Admin log (C-08): what Questify's admins did. Platform admins only; the API checks again on every read. */
export default async function ConsoleActivityPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <LogPage language={page.language} />;
}
