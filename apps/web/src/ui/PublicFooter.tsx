import type { Language, LegalDocumentId, MessageKey } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { DOCUMENT_NAMES } from "#src/lib/legal-names.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import styles from "#src/ui/shell.module.css";

const legal = (document: LegalDocumentId) => ({
  path: `/legal/${document}`,
  name: DOCUMENT_NAMES[document],
});

/** Every page is called what it calls itself. */
const PAGES: readonly Readonly<{ path: string; name: MessageKey }>[] = [
  { path: "/help", name: "faq.title" },
  { path: "/contact", name: "contact.title" },
  legal("terms_of_use"),
  legal("privacy_policy"),
  legal("community_guidelines"),
  { path: "/delete-account", name: "visit.deleteTitle" },
];

/** Under every public page: help, contact, and the papers anyone may ask for. `path` is the open page's. */
export function PublicFooter({
  language,
  path,
}: Readonly<{ language: Language; path: string | undefined }>) {
  const t = translatorFor(language);
  return (
    <footer className={styles.foot}>
      {PAGES.map((page) => (
        <AppLink
          key={page.path}
          href={`/${language}${page.path}`}
          aria-current={page.path === path ? "page" : undefined}
        >
          {t(page.name)}
        </AppLink>
      ))}
    </footer>
  );
}
