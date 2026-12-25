"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { CodeStep } from "#src/components/CodeStep.tsx";
import { PasswordStep } from "#src/components/PasswordStep.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { Card } from "#src/ui/Section.tsx";

/** The challenge token lives only here, in memory: never in the URL or browser storage (a refresh starts over). */
type Step =
  | Readonly<{ kind: "password" }>
  | Readonly<{ kind: "code"; email: string; challengeToken: string }>;

export function SignInForm({
  language,
  sessionEnded,
  onward,
}: Readonly<{
  language: Language;
  sessionEnded: boolean;
  /** Where the person goes once signed in: a page of ours that `returnPath` has let through, or home. */
  onward: string;
}>) {
  const t = translatorFor(language);
  const [step, setStep] = useState<Step>({ kind: "password" });
  const [notice, setNotice] = useState<string | null>(
    sessionEnded ? t("staff.sessionEnded") : null,
  );

  return (
    <Card as="section" aria-labelledby="sign-in-title">
      {notice === null ? null : (
        <Notice role="status" tone="info">
          {notice}
        </Notice>
      )}
      {step.kind === "password" ? (
        <PasswordStep
          language={language}
          onCodeSent={(email, challengeToken) => {
            setNotice(null);
            setStep({ kind: "code", email, challengeToken });
          }}
        />
      ) : (
        <CodeStep
          language={language}
          email={step.email}
          challengeToken={step.challengeToken}
          onSignedIn={async () => window.location.assign(onward)}
          onRestart={(reason) => {
            setNotice(reason === "" ? null : reason);
            setStep({ kind: "password" });
          }}
        />
      )}
    </Card>
  );
}
