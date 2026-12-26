"use client";

import type { Language } from "@questify/shared";
import { PasswordInput } from "#src/components/PasswordInput.tsx";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import type { Faults } from "#src/lib/entrance-faults.ts";
import { passwordErrors, type NewPasswordErrors } from "#src/lib/new-password.ts";

export type { NewPasswordErrors } from "#src/lib/new-password.ts";

export const NEW_PASSWORD_FIELD = "newPassword";
export const CONFIRM_PASSWORD_FIELD = "confirmPassword";

/**
 * The new password twice. The length rule stands under the first field (it is the API's: password.ts), until something is
 * wrong with what was typed there: that says it better.
 */
export function NewPasswordFields({
  language,
  newAccount = false,
  disabled,
  problemId,
  errors,
  typed,
}: Readonly<{
  language: Language;
  /** An account that is being made has no old password, so this one is not called new. */
  newAccount?: boolean;
  disabled: boolean;
  problemId?: string | undefined;
  errors?: NewPasswordErrors;
  /** Hears that something was typed, for a form that asks before it is left. */
  typed?: (() => void) | undefined;
}>) {
  const t = translatorFor(language);
  return (
    <>
      <PasswordInput
        language={language}
        name={NEW_PASSWORD_FIELD}
        label={t(newAccount ? "staff.password" : "staff.newPassword")}
        autoComplete="new-password"
        disabled={disabled}
        describedBy={problemId}
        help={errors?.password === undefined ? t("staff.passwordRules") : undefined}
        error={errors?.password}
        typed={typed}
      />
      <PasswordInput
        language={language}
        name={CONFIRM_PASSWORD_FIELD}
        label={t(newAccount ? "office.passwordAgain" : "staff.confirmPassword")}
        autoComplete="new-password"
        disabled={disabled}
        describedBy={problemId}
        error={errors?.confirm}
        typed={typed}
      />
    </>
  );
}

type PasswordFaults = Faults<typeof NEW_PASSWORD_FIELD | typeof CONFIRM_PASSWORD_FIELD>;

/** What the page itself can say about the two typed passwords, by the names of their fields. */
export function newPasswordFaults(form: FormData, t: Translate): PasswordFaults {
  const [password = "", again = ""] = [NEW_PASSWORD_FIELD, CONFIRM_PASSWORD_FIELD].map((name) =>
    String(form.get(name) ?? ""),
  );
  const { password: weak, confirm } = passwordErrors(password, again, t) ?? {};
  return {
    ...(weak === undefined ? {} : { [NEW_PASSWORD_FIELD]: weak }),
    ...(confirm === undefined ? {} : { [CONFIRM_PASSWORD_FIELD]: confirm }),
  };
}

/** The same as these fields take it. */
export const errorsOf = (faults: PasswordFaults): NewPasswordErrors => {
  const { [NEW_PASSWORD_FIELD]: password, [CONFIRM_PASSWORD_FIELD]: confirm } = faults;
  return {
    ...(password === undefined ? {} : { password }),
    ...(confirm === undefined ? {} : { confirm }),
  };
};
