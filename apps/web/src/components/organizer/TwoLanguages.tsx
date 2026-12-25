"use client";

import type { Language } from "@questify/shared";
import type { FocusEvent, ReactNode } from "react";
import { directionOf } from "#src/lib/language.ts";
import { Field, FieldGroup, Input, Textarea } from "#src/ui/Field.tsx";

type Texts = Readonly<Record<Language, string>>;

/**
 * One text in both languages, side by side where there is room, the page's own first. Each field reads in the direction
 * of its language. What is wrong with the text stands under the first.
 */
export function TwoLanguages({
  language,
  labels,
  info,
  texts,
  error,
  limit,
  rows,
  disabled,
  change,
  leave,
}: Readonly<{
  language: Language;
  labels: Texts;
  /** An `InfoTip` beside the first label. */
  info?: ReactNode;
  texts: Texts;
  error?: string | undefined;
  /** The most characters of each. */
  limit: number;
  /** Lines of a longer text; left out for one line. */
  rows?: number;
  disabled: boolean;
  change: (language: Language, text: string) => void;
  /** The fields' `onBlur`. */
  leave?: (blur: FocusEvent) => void;
}>) {
  const order: readonly Language[] = language === "ar" ? ["ar", "en"] : ["en", "ar"];
  return (
    <FieldGroup layout="columns">
      {order.map((lang) => {
        const control = {
          lang,
          dir: directionOf(lang),
          autoComplete: "off",
          maxLength: limit,
          value: texts[lang],
          disabled,
          onBlur: leave,
        };
        const first = lang === language;
        return (
          <Field
            key={lang}
            label={labels[lang]}
            info={first ? info : undefined}
            error={first ? error : undefined}
          >
            {rows === undefined ? (
              <Input {...control} onChange={({ target }) => change(lang, target.value)} />
            ) : (
              <Textarea
                {...control}
                rows={rows}
                onChange={({ target }) => change(lang, target.value)}
              />
            )}
          </Field>
        );
      })}
    </FieldGroup>
  );
}
