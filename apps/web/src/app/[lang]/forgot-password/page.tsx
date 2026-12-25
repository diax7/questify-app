import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForgotPasswordForm } from "#src/components/ForgotPasswordForm.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "staff.forgotTitle");

/** Asks for a password reset link (T-020). Open to anyone; the answer never says whether the email has an account. */
export default async function ForgotPasswordPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell language={lang} path="/forgot-password" entrance>
      <ForgotPasswordForm language={lang} />
    </AppShell>
  );
}
