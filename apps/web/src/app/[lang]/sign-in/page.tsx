import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SignInForm } from "#src/components/SignInForm.tsx";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { returnPath, signInPath } from "#src/lib/return-path.ts";
import { currentStaff } from "#src/lib/session.ts";
import { AppShell } from "#src/ui/Shell.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import styles from "#src/ui/entrance.module.css";

type Props = Readonly<{
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, {
    path: "/sign-in",
    title: "staff.signIn",
    says: "visit.meta.signIn",
  });

/**
 * Staff sign-in. Someone whose session the API confirms goes on at once; anything else sees the form. Both lead to the
 * page that sent the person here (`next`, only ever one of our own pages) or home.
 */
export default async function SignInPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const query = await searchParams;
  const next = returnPath(query["next"], lang);
  const onward = next ?? `/${lang}`;
  if ((await currentStaff()).kind === "signed_in") {
    redirect(onward);
  }
  const ended = query["ended"] === "1";
  const own = signInPath(lang, { ended, from: next }).slice(`/${lang}`.length);
  return (
    <AppShell language={lang} path={own} entrance>
      <SignInForm language={lang} sessionEnded={ended} onward={onward} />
      {webConfig().playerWebSession ? (
        <div className={styles.forPlayers}>
          <strong>{translatorFor(lang)("trail.playAccess")}</strong>
          <ButtonLink href={`/play?lang=${lang}`}>
            <img alt="" src="/expedition/v3-compass.webp" width={28} height={28} />
            {translatorFor(lang)("eventPage.browser")}
          </ButtonLink>
        </div>
      ) : null}
    </AppShell>
  );
}
