"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { CONFIRM_PASSWORD_FIELD, NEW_PASSWORD_FIELD } from "#src/components/NewPasswordFields.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { passwordErrors, refusedPassword, type NewPasswordErrors } from "#src/lib/new-password.ts";
import { focusFirst } from "#src/ui/focus-first.ts";

/**
 * The new password of a form with `NewPasswordFields`: whatever is wrong with it, before or after it was sent, stands
 * under its own field, which takes the focus.
 */
export function useNewPassword(language: Language) {
  const t = translatorFor(language);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const tell = (form: HTMLFormElement, wrong: NewPasswordErrors | null): boolean => {
    setErrors(wrong ?? {});
    if (wrong !== null) {
      focusFirst(form);
    }
    return wrong !== null;
  };
  return {
    errors,
    /** The password to send, or null once the form says what is wrong with it. */
    read: (form: HTMLFormElement): string | null => {
      const typed = new FormData(form);
      const [password = "", again = ""] = [NEW_PASSWORD_FIELD, CONFIRM_PASSWORD_FIELD].map((name) =>
        String(typed.get(name) ?? ""),
      );
      return tell(form, passwordErrors(password, again, t)) ? null : password;
    },
    /** Whether the API's refusal is about the password, which the form then says. */
    refused: (form: HTMLFormElement, body: unknown): boolean =>
      tell(form, refusedPassword(body, language, t)),
  };
}
