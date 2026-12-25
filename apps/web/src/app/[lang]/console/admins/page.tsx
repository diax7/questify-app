import { AdminsPage } from "#src/components/console/AdminsPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The console's admins, where they are signed in and how to sign them out (T-709, FR-1785). Platform admins only. */
export default async function ConsoleAdminsPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <AdminsPage language={page.language} ownId={page.kind === "admin" ? page.me.id : ""} />;
}
