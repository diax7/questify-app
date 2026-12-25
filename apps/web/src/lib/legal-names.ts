import type { LegalDocumentId, MessageKey } from "@questify/shared";

/** What each legal document is called, wherever it is linked or listed. */
export const DOCUMENT_NAMES = {
  terms_of_use: "console.legal.doc.termsOfUse",
  privacy_policy: "console.legal.doc.privacyPolicy",
  community_guidelines: "console.legal.doc.communityGuidelines",
  organizer_terms: "console.legal.doc.organizerTerms",
  organizer_dpa: "console.legal.doc.organizerDpa",
  organizer_content_rules: "console.legal.doc.organizerContentRules",
} as const satisfies Record<LegalDocumentId, MessageKey>;
