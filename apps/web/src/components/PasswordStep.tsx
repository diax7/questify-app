"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Form, InlineControls, Input } from "#src/ui/Field.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import styles from "#src/ui/entrance.module.css";
import { PageHeader } from "#src/ui/PageHeader.tsx";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The title of an organizer's card, beside the lantern: who the card is for stands small over it. */
export function SignTitle({ who, children }: Readonly<{ who: string; children: ReactNode }>) {
  return (
    <div className={styles.signTitle}>
      <img alt="" src={smallArt("lantern-lit")} width={52} height={52} />
      <div>
        <strong>{who}</strong>
        {children}
      </div>
    </div>
  );
}

/** The ways on for somebody who cannot sign in here. An invite makes its own account, so it offers no sign-up. */
function OtherWays({ language, signUp }: Readonly<{ language: Language; signUp: boolean }>) {
  const t = translatorFor(language);
  const ways = [
    { path: "/forgot-password", name: "staff.forgotPassword" },
    ...(signUp ? [{ path: "/sign-up", name: "visit.createAccount" } as const] : []),
  ] as const;
  return (
    <div className={styles.ways}>
      {ways.map(({ path, name }) => (
        <AppLink key={path} href={`/${language}${path}`}>
          {t(name)}
          <Icon name="chevron" />
        </AppLink>
      ))}
    </div>
  );
}

/** Step 1: email and password. On success the API emails a code and answers with the challenge token. */
export function PasswordStep({
  language,
  title,
  email: known,
  onCodeSent,
}: Readonly<{
  language: Language;
  /** The page's own header, where signing in to an account that is there is only a part of what it is about (an invite). */
  title?: ReactNode;
  /** The email this sign-in is for, when the page knows it. */
  email?: string;
  onCodeSent: (email: string, challengeToken: string) => void;
}>) {
  const t = translatorFor(language);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (problem !== null) {
      passwordField.current?.focus();
      passwordField.current?.select();
    }
  }, [problem]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setShown(false);
    setProblem(null);
    const result = await postJson("/v1/staff/auth/password", { email, password });
    setBusy(false);
    const token = isRecord(result.body) ? result.body["challengeToken"] : undefined;
    if (result.ok && typeof token === "string") {
      onCodeSent(email, token);
      return;
    }
    setProblem(describeProblem(result.body, language, t).text);
  };

  const describedBy = problem === null ? undefined : "password-problem";
  return (
    <Form onSubmit={(event) => void submit(event)} noValidate={false}>
      {title ?? (
        <SignTitle who={t("trail.teamSignIn")}>
          <PageHeader titleId="sign-in-title" title={t("staff.signIn")} />
        </SignTitle>
      )}
      <Field label={t("staff.email")}>
        <Input
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          defaultValue={known}
          required
          readOnly={busy}
          aria-describedby={describedBy}
        />
      </Field>
      <Field id="staff-password" label={t("staff.password")}>
        <InlineControls>
          <Input
            ref={passwordField}
            name="password"
            type={shown ? "text" : "password"}
            dir="ltr"
            autoComplete="current-password"
            required
            readOnly={busy}
            aria-describedby={describedBy}
          />
          <IconButton
            icon={shown ? "eyeOff" : "eye"}
            label={t(shown ? "trail.hide" : "trail.show")}
            aria-controls="staff-password"
            aria-describedby="password-action"
            disabled={busy}
            onClick={() => setShown((old) => !old)}
          />
          <span hidden id="password-action">
            {t("staff.password")}
          </span>
        </InlineControls>
      </Field>
      {problem === null ? null : (
        <Notice id="password-problem" role="alert" tone="danger">
          {problem}
        </Notice>
      )}
      <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
        <Icon name="mail" />
        {t("visit.emailCode")}
      </Button>
      <OtherWays language={language} signUp={title === undefined} />
    </Form>
  );
}
