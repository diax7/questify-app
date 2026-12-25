import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InviteFlow } from "#src/components/InviteFlow.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { currentStaff } from "#src/lib/session.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "staff.inviteTitle");

/** Where an invite link lands (FR-1012, FR-1723). The token is in the fragment, so the server never sees it. */
export default async function InvitePage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  return (
    <AppShell area="public" language={lang} narrow>
      <InviteFlow
        language={lang}
        signedInEmail={staff.kind === "signed_in" ? staff.me.email : null}
      />
    </AppShell>
  );
}
