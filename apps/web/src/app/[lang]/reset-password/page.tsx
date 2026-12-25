import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResetPasswordForm } from "#src/components/ResetPasswordForm.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "staff.newPasswordTitle");

/** Where the emailed link lands (T-020). The token is in the fragment, so the server never sees it. */
export default async function ResetPasswordPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell language={lang} entrance>
      <ResetPasswordForm language={lang} />
    </AppShell>
  );
}
