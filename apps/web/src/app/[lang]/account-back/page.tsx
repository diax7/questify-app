import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountBackLink } from "#src/components/public/AccountBack.tsx";
import { Stores } from "#src/components/public/Stores.tsx";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "visit.back.title");

/**
 * Where the link to an earlier contact of a player's account lands (ADR-859). The token is in the fragment, so the
 * server never sees it.
 */
export default async function AccountBackPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} narrow>
      <AccountBackLink
        language={lang}
        withoutApp={
          webConfig().playerWebSession ? (
            <ButtonLink href={`/play?lang=${lang}`}>
              {translatorFor(lang)("staff.signIn")}
            </ButtonLink>
          ) : (
            <Stores language={lang} />
          )
        }
      />
    </AppShell>
  );
}
