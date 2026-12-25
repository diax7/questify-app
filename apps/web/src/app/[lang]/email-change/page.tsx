import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmailChangeConfirm } from "#src/components/EmailChangeForms.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "emailChange.title");

/** Where the owner's email change link lands (T-701b). The token is in the fragment, so the server never sees it. */
export default async function EmailChangePage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} narrow>
      <EmailChangeConfirm language={lang} />
    </AppShell>
  );
}
