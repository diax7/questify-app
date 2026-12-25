import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SignUpForm } from "#src/components/SignUpForm.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { currentStaff } from "#src/lib/session.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, { path: "/sign-up", title: "staff.signUpTitle" });

/** Organizer sign-up (FR-1401). Someone already signed in creates another organizer from their account instead. */
export default async function SignUpPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  if ((await currentStaff()).kind === "signed_in") {
    redirect(`/${lang}/organizers/new`);
  }
  return (
    <AppShell language={lang} path="/sign-up" entrance>
      <SignUpForm language={lang} />
    </AppShell>
  );
}
