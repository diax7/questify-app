"use client";

import type { Language } from "@questify/shared";
import type { ComponentProps, FocusEvent, KeyboardEvent } from "react";
import { directionOf, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { onlyIn, type Texts } from "#src/lib/two-languages.ts";
import { Input } from "#src/ui/Field.tsx";

/**
 * A short text in both languages as one line of a list (an answer, a step), the page's own language first: `TwoLanguages`
 * without labels of its own. An empty field says its language, or that the text stands in the other one only. `neither`
 * is the id of the sentence that is said when it is in neither language.
 */
export function PairRow({
  language,
  className,
  nameOf,
  texts,
  neither,
  limit,
  disabled,
  readOnly,
  change,
  leave,
  press,
}: Readonly<{
  language: Language;
  className: string;
  /** What a field is called for a screen reader. */
  nameOf: (language: Language) => string;
  texts: Texts;
  neither?: string | undefined;
  limit: number;
  disabled?: boolean;
  readOnly?: boolean;
  change: (language: Language, text: string) => void;
  /** The fields' `onBlur`. */
  leave?: (blur: FocusEvent) => void;
  press?: (language: Language) => (pressed: KeyboardEvent) => void;
}>) {
  const t = translatorFor(language);
  const only = onlyIn(texts);
  const wrong: Partial<ComponentProps<"input">> =
    neither === undefined ? {} : { "aria-invalid": true, "aria-describedby": neither };
  return (
    <div className={className}>
      {[language, otherLanguage(language)].map((lang) => (
        <Input
          key={lang}
          lang={lang}
          dir={directionOf(lang)}
          aria-label={nameOf(lang)}
          placeholder={
            only === otherLanguage(lang)
              ? t(`studio.pair.only.${only}`)
              : t(`layout.language.${lang}`)
          }
          autoComplete="off"
          maxLength={limit}
          value={texts[lang]}
          disabled={disabled}
          readOnly={readOnly}
          {...wrong}
          onBlur={leave}
          onKeyDown={press?.(lang)}
          onChange={({ target }) => change(lang, target.value)}
        />
      ))}
    </div>
  );
}
