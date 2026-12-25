import { SettingsPage } from "#src/components/console/SettingsPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** Platform settings: the features, the numbers, the pauses and the banner (T-703, T-703b). Platform admins only. */
export default async function ConsoleSwitchesPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <SettingsPage language={page.language} />;
}
