import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Questions } from "#src/components/public/Questions.tsx";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { fetchHelp } from "#src/lib/legal-api.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, {
    path: "/help",
    title: "faq.title",
    says: "visit.meta.questions",
  });

/** The common questions (FR-1782), the published articles in the reader's language. */
export default async function HelpPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const t = translatorFor(lang);
  const articles = (await fetchHelp({ apiOrigin: webConfig().apiOrigin }))?.articles;
  return (
    <AppShell area="public" language={lang} path="/help" narrow>
      {articles === undefined ? (
        <FailedPage language={lang} />
      ) : articles.length === 0 ? (
        <StateView
          size="page"
          art="help-question"
          title={t("visit.noQuestions")}
          action={
            <ButtonLink variant="primary" href={`/${lang}/contact`}>
              {t("contact.title")}
            </ButtonLink>
          }
        />
      ) : (
        <>
          <PageHeader title={t("faq.title")} />
          <Questions language={lang} articles={articles} />
          <ButtonLink href={`/${lang}/contact`}>
            <Icon name="chat" />
            {t("contact.title")}
          </ButtonLink>
        </>
      )}
    </AppShell>
  );
}
