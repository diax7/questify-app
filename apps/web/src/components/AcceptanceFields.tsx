"use client";

import type { Acceptance, Language, OrganizerDocument } from "@questify/shared";
import { aroundName, CONSENTS } from "#src/lib/consents.ts";
import { translatorFor } from "#src/lib/language.ts";
import { DOCUMENT_NAMES } from "#src/lib/legal-names.ts";
import { useOrganizerDocuments } from "#src/lib/use-organizer-documents.ts";
import { Button } from "#src/ui/Button.tsx";
import styles from "#src/ui/entrance.module.css";
import { Muted, Notice } from "#src/ui/Feedback.tsx";
import { Checkbox } from "#src/ui/Field.tsx";
import { TextLink } from "#src/ui/Text.tsx";

const FIELDS = ["terms", "dpa", "contentRules"] as const;

/** What the person agrees to. The document's own name in the sentence opens it, in a new tab. */
function Consent({
  document,
  language,
}: Readonly<{ document: OrganizerDocument; language: Language }>) {
  const t = translatorFor(language);
  const [before, name, after] = aroundName(
    t(CONSENTS[document.field]),
    t(DOCUMENT_NAMES[document.id]),
  );
  return (
    <span>
      {before}
      <TextLink href={`/${language}/legal/${document.id}`} target="_blank" rel="noopener">
        {name}
      </TextLink>
      {after}
    </span>
  );
}

/**
 * The three documents an organizer accepts (FR-1726), each with a link to read it in a new tab. The versions in force come
 * from the API; each box carries its version as its value, so a ticked box is the version the person saw.
 */
export function AcceptanceFields({
  language,
  disabled,
}: Readonly<{ language: Language; disabled?: boolean }>) {
  const t = translatorFor(language);
  const state = useOrganizerDocuments();
  if (state.kind === "loading") {
    return <Muted role="status">{t("common.loading")}</Muted>;
  }
  if (state.kind === "failed") {
    return (
      <Notice tone="danger" role="alert">
        {t("error.generic")}{" "}
        <Button size="sm" onClick={state.retry}>
          {t("common.retry")}
        </Button>
      </Notice>
    );
  }
  return (
    <div className={styles.consents}>
      {state.documents.map((document) => (
        <Checkbox
          key={document.id}
          name={`accept-${document.field}`}
          value={document.version}
          required
          disabled={disabled}
          label={<Consent document={document} language={language} />}
        />
      ))}
    </div>
  );
}

/** The version of every box that is ticked (the box's value), empty for the others; the API refuses anything but the versions in force. */
export function acceptedFrom(form: FormData): Acceptance {
  const entries = FIELDS.map((field) => {
    const value = form.get(`accept-${field}`);
    return [field, typeof value === "string" ? value : ""];
  });
  return Object.fromEntries(entries) as Acceptance;
}
