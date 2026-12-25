"use client";

import { formatNumber, type AnnouncementField, type Language } from "@questify/shared";
import type { ChangeEvent, FocusEvent } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { announcementMax, announcementOrder } from "#src/lib/announcements.ts";
import { Field, FieldGroup, Input, Textarea } from "#src/ui/Field.tsx";

type Texts = Readonly<Record<AnnouncementField, string>>;

/** The four texts of a message: a title and a text in each language, the dashboard's own language first. */
export function AnnouncementFields<Draft extends Texts>({
  language,
  draft,
  disabled,
  change,
  max = announcementMax,
  problem,
  leave,
}: Readonly<{
  language: Language;
  draft: Draft;
  disabled: boolean;
  change: (draft: Draft) => void;
  /** The most characters a field takes, when that is not an announcement's. */
  max?: (field: AnnouncementField) => number;
  /** What is wrong with a field, once the form may say it. */
  problem?: (field: AnnouncementField) => string | undefined;
  /** A field's `onBlur`. */
  leave?: (field: AnnouncementField) => (blur: FocusEvent) => void;
}>) {
  const t = useTranslator(language);
  const text = (field: AnnouncementField) => {
    const props = {
      value: draft[field],
      disabled,
      dir: field.endsWith("Ar") ? ("rtl" as const) : ("ltr" as const),
      lang: field.endsWith("Ar") ? "ar" : "en",
      required: true,
      onChange: (typed: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change({ ...draft, [field]: typed.target.value }),
      ...(leave === undefined ? {} : { onBlur: leave(field) }),
    };
    return (
      <Field
        id={field}
        label={t(`announcements.page.${field}`)}
        help={t("announcements.page.counter", {
          count: formatNumber(Array.from(draft[field]).length, language),
          max: max(field),
        })}
        error={problem?.(field)}
      >
        {field.startsWith("title") ? <Input {...props} /> : <Textarea {...props} rows={3} />}
      </Field>
    );
  };
  return (
    <FieldGroup layout="columns">
      {announcementOrder(language).map(([title, body]) => (
        <FieldGroup key={title}>
          {text(title)}
          {text(body)}
        </FieldGroup>
      ))}
    </FieldGroup>
  );
}
