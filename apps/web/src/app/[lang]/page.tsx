import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AllTexts } from "#src/components/AllTexts.tsx";
import { StaffHome } from "#src/components/organizer/StaffHome.tsx";
import { Landing } from "#src/components/public/Landing.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { currentStaff } from "#src/lib/session.ts";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ lang }, staff] = await Promise.all([params, currentStaff()]);
  // A signed-in person's home names itself.
  return openPage(lang, {
    path: "",
    ...(staff.kind === "signed_in" ? {} : { title: "visit.headline" }),
  });
}

/**
 * Questify's first page for a browser with a session: the home of whoever is signed in, and the way into an event for
 * anyone else. A browser without one gets `welcome/page.tsx` at this address.
 */
export default async function FirstPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_in") {
    return (
      <AllTexts>
        <StaffHome language={lang} me={staff.me} />
      </AllTexts>
    );
  }
  if (staff.kind === "signed_out" && staff.ended) {
    redirect(signInPath(lang, { ended: true }));
  }
  return (
    <AllTexts>
      <AppShell area="public" language={lang} path="" organizers>
        {/* Only somebody with a session is asked about: a guest sees the page whatever the API does. */}
        {staff.kind === "signed_out" ? <Landing language={lang} /> : <FailedPage language={lang} />}
      </AppShell>
    </AllTexts>
  );
}
