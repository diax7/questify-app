import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Landing } from "#src/components/public/Landing.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, { path: "", title: "visit.headline" });

/**
 * The first page (`/ar`, `/en`) for a browser without a session: `proxy.ts` leads there, and the address stays. It is a
 * page of its own because a browser fetches the code of everything a page may draw, and `../page.tsx` may draw the home
 * of somebody who runs events. Nothing on it may read the open address: the server sees this folder's.
 */
export default async function WelcomePage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} path="" organizers>
      <Landing language={lang} />
    </AppShell>
  );
}
