"use client";

import type { Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import { SignTitle } from "#src/components/PasswordStep.tsx";
import { Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Field, Form, Input } from "#src/ui/Field.tsx";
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
  useFocusNew(sent ? "sent" : "form");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setProblem(null);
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
      <Form onSubmit={(event) => void submit(event)}>
        <SignTitle who={t("trail.teamSignIn")}>
          <PageHeader titleId="forgot-title" title={t("staff.forgotTitle")} />
        </SignTitle>
        <Field label={t("staff.email")}>
          <Input
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            readOnly={busy}
            aria-describedby={problem === null ? undefined : "forgot-problem"}
          />
        </Field>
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
