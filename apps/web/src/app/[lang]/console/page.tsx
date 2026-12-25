import { ConsoleToday } from "#src/components/console/ConsoleToday.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The console's first page: the Questify team's day (CP7). Platform admins only. */
export default async function ConsoleHome({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <ConsoleToday language={page.language} />;
}
