"use client";

import type { Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import { EmailField } from "#src/components/EmailField.tsx";
import { SignTitle } from "#src/components/PasswordStep.tsx";
import { Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { useFaults } from "#src/components/use-faults.ts";
import { emailFault, typedIn } from "#src/lib/entrance-faults.ts";
import { translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Form } from "#src/ui/Field.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Card } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** After the form is sent. The answer is the same for every email, so the page says "if an account uses it". */
const LinkSent = ({ language }: Readonly<{ language: Language }>) => {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art="guide-wait"
      tab={t("staff.forgotTitle")}
      title={t("office.checkEmail")}
      fact={<Said>{t("staff.linkSent")}</Said>}
      action={<ButtonLink href={`/${language}/sign-in`}>{t("staff.backToSignIn")}</ButtonLink>}
    />
  );
};

/** Asks for a reset link (T-020). */
export function ForgotPasswordForm({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { faults, passes, typed } = useFaults((card) => emailFault(new FormData(card), t));
  useFocusNew(sent ? "sent" : "form");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const email = typedIn(new FormData(event.currentTarget), "email").trim();
    setProblem(null);
    if (!passes(event.currentTarget)) return;
    setBusy(true);
    const result = await postJson("/v1/staff/auth/reset/request", { email, lang: language });
    setBusy(false);
    if (result.ok) {
      setSent(true);
      return;
    }
    setProblem(describeProblem(result.body, language, t).text);
  };

  if (sent) {
    return <LinkSent language={language} />;
  }
  return (
    <Card as="section" aria-labelledby="forgot-title">
      <Form noValidate onInput={typed} onSubmit={(event) => void submit(event)}>
        <SignTitle who={t("trail.teamSignIn")}>
          <PageHeader titleId="forgot-title" title={t("staff.forgotTitle")} />
        </SignTitle>
        <EmailField
          language={language}
          disabled={busy}
          error={faults.email}
          problemId={problem === null ? undefined : "forgot-problem"}
        />
        {problem === null ? null : (
          <Notice id="forgot-problem" tone="danger" role="alert">
            {problem}
          </Notice>
        )}
        <WaitButton language={language} variant="primary" wait={null} busy={busy}>
          {t("staff.sendLink")}
        </WaitButton>
        <TextLink href={`/${language}/sign-in`}>{t("staff.backToSignIn")}</TextLink>
      </Form>
    </Card>
  );
}
