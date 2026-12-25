import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteAccountForm } from "#src/components/DeleteAccountForm.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, {
    path: "/delete-account",
    title: "visit.deleteTitle",
    says: "visit.meta.delete",
  });

/**
 * The account deletion page (T-217, FR-127): open to anyone, no app needed. The stores' deletion URL points here.
 */
export default async function DeleteAccountPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} path="/delete-account" narrow>
      <DeleteAccountForm language={lang} />
    </AppShell>
  );
}
