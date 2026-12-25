import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OperatorInvite } from "#src/components/public/OperatorInvite.tsx";
import { Stores } from "#src/components/public/Stores.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The invite token rides in the fragment and makes its holder an operator: never indexed, never a referrer. */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "invitePage.title");

/**
 * What an operator invite opens outside the app (T-204): a personal QR scanned by a phone camera, or the link in an
 * invite email. The server never sees the token (it is in the fragment); the page offers to open it in the app,
 * where the person signs in and confirms (FR-903).
 */
export default async function OperatorInvitePage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} path="/op" narrow>
      <OperatorInvite language={lang} stores={<Stores language={lang} />} />
    </AppShell>
  );
}
