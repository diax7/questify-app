"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { NewPasswordFields } from "#src/components/NewPasswordFields.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { PasswordInput } from "#src/components/PasswordInput.tsx";
import { useNewPassword } from "#src/components/use-new-password.ts";
import { translatorFor } from "#src/lib/language.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { focusFirst } from "#src/ui/focus-first.ts";

const CURRENT = "currentPassword";

/** Changes the reader's password (T-020). Their other devices are signed out with it; this one stays. */
export function PasswordDrawer({
  language,
  email,
  close,
  done,
}: Readonly<{
  language: Language;
  email: string;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const [typed, setTyped] = useState(false);
  const [current, setCurrent] = useState<string | undefined>(undefined);
  const fresh = useNewPassword(language);
  const [sheet, setSheet] = useState<HTMLFormElement | null>(null);
  const { busy, taken, save } = useSteps(language, "/v1/staff", done, (body) => {
    if (errorCodeOf(body) === "current_password_wrong") {
      setCurrent(describeProblem(body, language, t).text);
      return null;
    }
    return sheet !== null && fresh.refused(sheet, body) ? null : undefined;
  });
  const send = async (form: HTMLFormElement) => {
    setSheet(form);
    const currentPassword = String(new FormData(form).get(CURRENT) ?? "");
    setCurrent(currentPassword === "" ? t("office.writePassword") : undefined);
    const newPassword = fresh.read(form);
    if (currentPassword === "" || newPassword === null) {
      focusFirst(form);
      return;
    }
    const steps = async (step: SendStep) => {
      const payload = { currentPassword, newPassword };
      const answer = await step({ method: "POST", path: "/password", payload });
      return answer === null ? null : t("staff.passwordChanged");
    };
    if (!(await save(steps))) {
      focusFirst(form);
    }
  };
  const hear = () => setTyped(true);
  return (
    <FormDrawer
      language={language}
      title={t("staff.changePassword")}
      action={t("staff.savePassword")}
      busy={busy}
      unsaved={typed && !taken}
      close={close}
      send={(form) => void send(form)}
    >
      {/* Lets a password manager file the new password under the right account. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordInput
        language={language}
        name={CURRENT}
        label={t("staff.currentPassword")}
        autoComplete="current-password"
        disabled={busy}
        error={current}
        typed={hear}
      />
      <NewPasswordFields language={language} disabled={busy} errors={fresh.errors} typed={hear} />
    </FormDrawer>
  );
}
