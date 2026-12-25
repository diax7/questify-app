"use client";

import type { AnnouncementField, Language } from "@questify/shared";
import type { FocusEvent } from "react";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { announcementMax } from "#src/lib/announcements.ts";
import { onlyIn } from "#src/lib/two-languages.ts";
import { FieldGroup } from "#src/ui/Field.tsx";

type Texts = Readonly<Record<AnnouncementField, string>>;

const PAIRS = [
  { ar: "titleAr", en: "titleEn" },
  { ar: "bodyAr", en: "bodyEn" },
] as const satisfies readonly Readonly<Record<Language, AnnouncementField>>[];

/** What a message says: its title and its text, each in both languages, of which one is enough. */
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
  problem: (field: AnnouncementField) => string | undefined;
  /** A field's `onBlur`. */
  leave: (field: AnnouncementField) => (blur: FocusEvent) => void;
}>) {
  const t = useTranslator(language);
  return (
    <FieldGroup>
      {PAIRS.map((pair) => {
        const texts = { ar: draft[pair.ar], en: draft[pair.en] };
        const errors = { ar: problem(pair.ar), en: problem(pair.en) };
        return (
          <TwoLanguages
            key={pair.ar}
            language={language}
            labels={{
              ar: t(`announcements.page.${pair.ar}`),
              en: t(`announcements.page.${pair.en}`),
            }}
            texts={texts}
            {...(onlyIn(texts) === "none" ? { error: errors.ar ?? errors.en } : { errors })}
            limit={max(pair.ar)}
            counts
            {...(pair.ar === "bodyAr" ? { rows: 3 } : {})}
            disabled={disabled}
            change={(lang, text) => change({ ...draft, [pair[lang]]: text })}
            leave={(blur) => {
              leave(pair.ar)(blur);
              leave(pair.en)(blur);
            }}
          />
        );
      })}
    </FieldGroup>
  );
}
