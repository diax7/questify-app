"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { Field, Input } from "#src/ui/Field.tsx";

const ID = "field-email";

/** The email of whoever signs in, signs up or forgot a password. `problemId` names what the API said about the form. */
export function EmailField({
  language,
  known,
  disabled,
  error,
  problemId,
}: Readonly<{
  language: Language;
  /** The email the page knows already. */
  known?: string | undefined;
  disabled: boolean;
  error: string | undefined;
  problemId?: string | undefined;
}>) {
  const described = [error === undefined ? "" : `${ID}-error`, problemId ?? ""]
    .filter((part) => part !== "")
    .join(" ");
  return (
    <Field id={ID} label={translatorFor(language)("staff.email")} error={error}>
      <Input
        name="email"
        type="email"
        dir="ltr"
        autoComplete="email"
        defaultValue={known}
        required
        readOnly={disabled}
        aria-describedby={described === "" ? undefined : described}
      />
    </Field>
  );
}
