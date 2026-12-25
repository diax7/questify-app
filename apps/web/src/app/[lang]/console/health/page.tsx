import { HealthPage } from "#src/components/console/HealthPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The console's health view: the state of its six parts (T-709, FR-1783). Platform admins only. */
export default async function ConsoleHealthPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <HealthPage language={page.language} />;
}
