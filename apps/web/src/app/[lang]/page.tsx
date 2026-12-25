import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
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

/** Questify's first page: a signed-in person's home, and for anyone else the way into an event. */
export default async function FirstPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_in") {
    return <StaffHome language={lang} me={staff.me} />;
  }
  if (staff.kind === "signed_out" && staff.ended) {
    redirect(signInPath(lang, { ended: true }));
  }
  return (
    <AppShell area="public" language={lang} path="" organizers>
      {/* Only somebody with a session is asked about: a guest sees the page whatever the API does. */}
      {staff.kind === "signed_out" ? <Landing language={lang} /> : <FailedPage language={lang} />}
    </AppShell>
  );
}
