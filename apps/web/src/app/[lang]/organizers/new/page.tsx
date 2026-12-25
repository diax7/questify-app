import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NewOrganizerForm } from "#src/components/NewOrganizerForm.tsx";
import { UNKNOWN_ACCOUNT, accountOf } from "#src/lib/account.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { askedAddress, currentStaff } from "#src/lib/session.ts";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "staff.newOrganizer");

/** A signed-in person creates another organizer they own. */
export default async function NewOrganizerPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_out") {
    redirect(signInPath(lang, { ended: staff.ended, from: await askedAddress() }));
  }
  return (
    <AppShell
      language={lang}
      account={staff.kind === "unavailable" ? UNKNOWN_ACCOUNT : accountOf(staff.me)}
      entrance
    >
      {staff.kind === "unavailable" ? (
        <FailedPage language={lang} />
      ) : (
        <NewOrganizerForm language={lang} />
      )}
    </AppShell>
  );
}
