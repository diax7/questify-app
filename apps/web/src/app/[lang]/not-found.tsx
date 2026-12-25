import type { Metadata } from "next";
import { translatorFor } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { askedLanguage } from "#src/lib/session.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

export const generateMetadata = async (): Promise<Metadata> =>
  closedPage(await askedLanguage(), "visit.lost");

/** A page that is not there, or not this person's to know about (a console page for anyone but an admin). */
export default async function NotFoundPage() {
  const language = await askedLanguage();
  const t = translatorFor(language);
  return (
    <AppShell area="public" language={language}>
      <StateView
        size="page"
        art="guide-lost"
        title={t("visit.lost")}
        action={
          <ButtonLink variant="primary" href={`/${language}`}>
            {t("visit.home")}
          </ButtonLink>
        }
      />
    </AppShell>
  );
}
