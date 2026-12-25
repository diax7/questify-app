import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AccountPage } from "#src/components/account/AccountPage.tsx";
import { UNKNOWN_ACCOUNT, accountOf } from "#src/lib/account.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { askedAddress, currentStaff } from "#src/lib/session.ts";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "staff.account");

/** The signed-in person's own account: who they are, a password change (T-020) and their sessions (T-810c). */
export default async function OwnAccount({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_out") {
    redirect(signInPath(lang, { ended: staff.ended, from: await askedAddress() }));
  }
  if (staff.kind === "unavailable") {
    return (
      <AppShell language={lang} account={UNKNOWN_ACCOUNT}>
        <FailedPage language={lang} />
      </AppShell>
    );
  }
  return (
    <AppShell language={lang} account={accountOf(staff.me)}>
      <AccountPage language={lang} email={staff.me.email} />
    </AppShell>
  );
}
