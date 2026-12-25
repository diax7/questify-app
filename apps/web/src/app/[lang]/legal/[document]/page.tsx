import { isLegalDocumentId, type Language, type LegalDocumentId } from "@questify/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalDocument } from "#src/components/public/LegalDocument.tsx";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { fetchLegalText } from "#src/lib/legal-api.ts";
import { DOCUMENT_NAMES } from "#src/lib/legal-names.ts";
import { shownLegal } from "#src/lib/legal.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { TextLink } from "#src/ui/Text.tsx";

type Props = Readonly<{ params: Promise<{ lang: string; document: string }> }>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, document } = await params;
  return isLegalDocumentId(document)
    ? openPage(lang, {
        path: `/legal/${document}`,
        title: DOCUMENT_NAMES[document],
        says: "visit.meta.legal",
      })
    : {};
}

/** What an admin published (FR-1781), and never a draft: the app stores open these pages. */
async function Published({
  language,
  document,
}: Readonly<{ language: Language; document: LegalDocumentId }>) {
  const t = translatorFor(language);
  const legal = await fetchLegalText({ apiOrigin: webConfig().apiOrigin }, document);
  if (legal === undefined) {
    return <FailedPage language={language} />;
  }
  const shown = shownLegal(legal, language);
  const name = t(DOCUMENT_NAMES[document]);
  return shown === null ? (
    <StateView
      size="page"
      art="guide-read"
      title={t("visit.unpublished")}
      tab={name}
      fact={name}
      action={
        <ButtonLink variant="primary" href={`/${language}/contact`}>
          {t("contact.title")}
        </ButtonLink>
      }
    />
  ) : (
    <LegalDocument language={language} name={name} legal={legal} shown={shown}>
      {document === "privacy_policy" ? (
        <TextLink href={`/${language}/delete-account`}>{t("visit.deleteTitle")}</TextLink>
      ) : null}
    </LegalDocument>
  );
}

/**
 * A legal document in force, in the page's language: the organizer's three and the player's three (the app's Settings →
 * Legal opens these, FR-1707). Only the six known ids are served.
 */
export default async function LegalPage({ params }: Props) {
  const { lang, document } = await params;
  if (!isLanguage(lang) || !isLegalDocumentId(document)) {
    notFound();
  }
  return (
    <AppShell area="public" language={lang} path={`/legal/${document}`}>
      <Published language={lang} document={document} />
    </AppShell>
  );
}
