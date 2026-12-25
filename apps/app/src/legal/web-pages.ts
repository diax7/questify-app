import { browser } from "#src/platform/browser.ts";
import {
  JOIN_LINK_HOST,
  type Language,
  type MessageKey,
  type PlayerDocumentId,
} from "@questify/shared";

/**
 * The pages the web serves for the store's "about and privacy" links (FR-1707, Q-769): the three player documents
 * (`/{lang}/legal/{id}`), the contact page and the account-deletion page. The web player stays on its current origin. Native builds use the join host.
 */
export type WebPage = PlayerDocumentId | "contact" | "delete-account";

export function webPageUrl(language: Language, page: WebPage): string {
  const path = page === "contact" || page === "delete-account" ? page : `legal/${page}`;
  const origin = browser().location?.origin ?? `https://${JOIN_LINK_HOST}`;
  return `${origin}/${language}/${path}`;
}

/** The About and privacy screen's rows, in the order shown; the deletion page stands under them, alone. */
export const ABOUT_PAGES: readonly Readonly<{ page: WebPage; label: MessageKey }>[] = [
  { page: "privacy_policy", label: "signIn.privacy" },
  { page: "terms_of_use", label: "signIn.terms" },
  { page: "community_guidelines", label: "submission.guidelines" },
  { page: "contact", label: "contact.title" },
];
