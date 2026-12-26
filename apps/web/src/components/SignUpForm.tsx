"use client";

import type { Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import {
  AcceptanceFields,
  acceptedFrom,
  missingConsents,
} from "#src/components/AcceptanceFields.tsx";
import { CodeStep, SIGN_UP } from "#src/components/CodeStep.tsx";
import { EmailField } from "#src/components/EmailField.tsx";
import {
  NEW_PASSWORD_FIELD,
  NewPasswordFields,
  errorsOf,
  newPasswordFaults,
} from "#src/components/NewPasswordFields.tsx";
import { SignTitle } from "#src/components/PasswordStep.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { useFaults } from "#src/components/use-faults.ts";
import { emailFault, organizerFault, typedIn } from "#src/lib/entrance-faults.ts";
import { translatorFor } from "#src/lib/language.ts";
import { refusedPassword } from "#src/lib/new-password.ts";
import { postJson } from "#src/lib/post-json.ts";
import { waitIn, withoutWait } from "#src/lib/retry-after.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Form, Input } from "#src/ui/Field.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Card } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";

type Step =
  | Readonly<{ kind: "form" }>
  | Readonly<{ kind: "code"; email: string; challengeToken: string }>;

/** Sends the form; its answer is the step with the emailed code, or what is wrong and how long to wait. */
function useSignUp(language: Language) {
  const t = translatorFor(language);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState<number | null>(null);
  const { faults, passes, refuse, typed } = useFaults((card) => {
    const form = new FormData(card);
    return {
      ...organizerFault(form, t),
      ...emailFault(form, t),
      ...newPasswordFaults(form, t),
      ...missingConsents(card, t),
    };
  });

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const card = event.currentTarget;
    const form = new FormData(card);
    setProblem(null);
    if (!passes(card)) {
      return;
    }
    const email = typedIn(form, "email").trim();
    setBusy(true);
    const result = await postJson("/v1/staff/auth/sign-up", {
      email,
      password: typedIn(form, NEW_PASSWORD_FIELD),
      organizerName: typedIn(form, "organizerName"),
      accept: acceptedFrom(form),
    });
    setBusy(false);
    setWait(result.ok ? null : waitIn(result.body));
    const body = result.body as { challengeToken?: unknown } | undefined;
    if (result.ok && typeof body?.challengeToken === "string") {
      setStep({ kind: "code", email, challengeToken: body.challengeToken });
      return;
    }
    const weak = refusedPassword(result.body, language, t)?.password;
    if (weak === undefined) {
      setProblem(describeProblem(withoutWait(result.body), language, t).text);
    } else {
      refuse(card, NEW_PASSWORD_FIELD, weak);
    }
  };

  const restart = (reason: string) => {
    setProblem(reason === "" ? null : reason);
    setStep({ kind: "form" });
  };
  return { step, busy, problem, faults, typed, wait, submit, restart };
}

/**
 * Organizer sign-up (FR-1401): email, password, the organizer's name and the three acceptances, then the emailed
 * code. The challenge token lives only here, in memory.
 */
export function SignUpForm({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const { step, busy, problem, faults, typed, wait, submit, restart } = useSignUp(language);

  if (step.kind === "code") {
    return (
      <Card as="section" aria-labelledby="sign-in-title">
        <CodeStep
          language={language}
          email={step.email}
          challengeToken={step.challengeToken}
          purpose={SIGN_UP}
          onRestart={restart}
        />
      </Card>
    );
  }

  return (
    <Card as="section" aria-labelledby="sign-up-title">
      <Form noValidate onInput={typed} onSubmit={(event) => void submit(event)}>
        <SignTitle who={t("visit.organizer")}>
          <PageHeader
            titleId="sign-up-title"
            title={t("visit.createAccount")}
            tab={t("staff.signUpTitle")}
          />
        </SignTitle>
        <Field label={t("staff.organizerName")} error={faults.organizerName}>
          <Input
            name="organizerName"
            autoComplete="organization"
            minLength={2}
            maxLength={80}
            required
            readOnly={busy}
          />
        </Field>
        <EmailField language={language} disabled={busy} error={faults.email} />
        <NewPasswordFields
          language={language}
          newAccount
          disabled={busy}
          problemId={problem === null ? undefined : "sign-up-problem"}
          errors={errorsOf(faults)}
        />
        <AcceptanceFields language={language} faults={faults} />
        {problem === null ? null : (
          <Notice id="sign-up-problem" tone="danger" role="alert">
            {problem}
          </Notice>
        )}
        <WaitButton language={language} variant="primary" wait={wait} busy={busy}>
          {t("staff.createAccount")}
        </WaitButton>
        <TextLink href={`/${language}/sign-in`}>{t("staff.signInLink")}</TextLink>
      </Form>
    </Card>
  );
}
