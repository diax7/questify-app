"use client";

import { toWesternDigits, type Language, type MessageKey } from "@questify/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { RESEND_SPACING_SECONDS, describeProblem, formatWait } from "#src/lib/sign-in-errors.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Form, Input } from "#src/ui/Field.tsx";
import { Toolbar } from "#src/ui/Section.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";

/** Seconds until another code may be asked for, counted down once a second. */
function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(RESEND_SPACING_SECONDS);
  useEffect(() => {
    if (left <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
}

/** The code field's id, fixed so its own `aria-describedby` can name the "never share" line `Field` draws under it. */
const CODE_FIELD_ID = "sign-in-code";
const CODE_HELP_ID = `${CODE_FIELD_ID}-help`;

/** What the emailed code is for: where it and its resend go, and what the step, its field and its button are called. */
export type CodePurpose = Readonly<{
  code: string;
  resend: string;
  title: MessageKey;
  field: MessageKey;
  submit: MessageKey;
}>;

const SIGN_IN: CodePurpose = {
  code: "/v1/staff/auth/code",
  resend: "/v1/staff/auth/resend",
  title: "staff.codeTitle",
  field: "staff.code",
  submit: "staff.signIn",
};
/** Whoever makes an account is not signing in yet: the code shows that the email is theirs. */
export const SIGN_UP: CodePurpose = {
  code: "/v1/staff/auth/sign-up/code",
  resend: "/v1/staff/auth/sign-up/resend",
  title: "office.checkEmail",
  field: "staff.reauth.code",
  submit: "staff.createAccount",
};

/**
 * Step 2: the six-digit code from the email. Arabic-Indic digits typed on an Arabic keyboard become 0-9. After a right
 * code the person goes home, unless the page has something to finish first (accepting an invite).
 */
export function CodeStep({
  language,
  email,
  challengeToken,
  onRestart,
  purpose = SIGN_IN,
  onSignedIn,
}: Readonly<{
  language: Language;
  email: string;
  challengeToken: string;
  onRestart: (reason: string) => void;
  purpose?: CodePurpose;
  onSignedIn?: () => Promise<void>;
}>) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useCountdown();
  const { busy, problem, notice, submit, resend } = useCodeRequests({
    language,
    challengeToken,
    code,
    purpose,
    setWait,
    onRestart,
    onSignedIn,
  });

  useEffect(() => {
    if (!busy) {
      field.current?.focus();
      if (problem !== null) field.current?.select();
    }
  }, [problem, busy]);

  return (
    <Form onSubmit={(event) => void submit(event)}>
      <PageHeader
        titleId="sign-in-title"
        title={t(purpose.title)}
        meta={t("staff.codeSent", { email: isolate(email) })}
      />
      <Field id={CODE_FIELD_ID} label={t(purpose.field)} help={t("signIn.codeNeverShare")}>
        <Input
          ref={field}
          code
          name="code"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(event) => setCode(toWesternDigits(event.target.value).replace(/[^0-9]/g, ""))}
          readOnly={busy}
          aria-describedby={problem === null ? CODE_HELP_ID : `${CODE_HELP_ID} code-problem`}
        />
      </Field>
      <CodeNotices problem={problem} notice={notice} />
      <Button type="submit" variant="primary" disabled={busy || code.length !== 6} aria-busy={busy}>
        {t(purpose.submit)}
      </Button>
      <CodeActions
        language={language}
        busy={busy}
        wait={wait}
        onResend={() => void resend()}
        onRestart={() => onRestart("")}
      />
    </Form>
  );
}

/** What the last request left behind: the refusal, then the "sent again" line. */
function CodeNotices({
  problem,
  notice,
}: Readonly<{ problem: string | null; notice: string | null }>) {
  return (
    <>
      {problem === null ? null : (
        <Notice id="code-problem" role="alert" tone="danger">
          {problem}
        </Notice>
      )}
      {notice === null ? null : (
        <Notice role="status" tone="success">
          {notice}
        </Notice>
      )}
    </>
  );
}

/** Ask for a new code once the wait is over, or start again with another account. */
function CodeActions({
  language,
  busy,
  wait,
  onResend,
  onRestart,
}: Readonly<{
  language: Language;
  busy: boolean;
  wait: number;
  onResend: () => void;
  onRestart: () => void;
}>) {
  const t = translatorFor(language);
  return (
    <Toolbar align="between">
      <Button variant="quiet" onClick={onResend} disabled={busy || wait > 0}>
        {wait > 0 ? t("staff.resendIn", { time: formatWait(wait) }) : t("staff.resend")}
      </Button>
      <Button variant="quiet" onClick={onRestart} disabled={busy}>
        {t("staff.otherAccount")}
      </Button>
    </Toolbar>
  );
}

type CodeRequests = Readonly<{
  language: Language;
  challengeToken: string;
  code: string;
  purpose: CodePurpose;
  setWait: (seconds: number) => void;
  onRestart: (reason: string) => void;
  onSignedIn: (() => Promise<void>) | undefined;
}>;

/** The two requests of this step, the code and its resend, with the busy flag and the words they leave behind. */
function useCodeRequests({
  language,
  challengeToken,
  code,
  purpose,
  setWait,
  onRestart,
  onSignedIn,
}: CodeRequests) {
  const t = translatorFor(language);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fail = (body: unknown): void => {
    const described = describeProblem(body, language, t);
    if (described.resendWaitSeconds !== undefined) {
      setWait(described.resendWaitSeconds);
    }
    if (described.restart) {
      onRestart(described.text);
    } else {
      setProblem(described.text);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    setNotice(null);
    const result = await postJson(purpose.code, { challengeToken, code });
    if (result.ok) {
      if (onSignedIn === undefined) {
        window.location.assign(`/${language}`);
      } else {
        await onSignedIn();
      }
      return;
    }
    setBusy(false);
    fail(result.body);
  };

  const resend = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    const result = await postJson(purpose.resend, { challengeToken });
    setBusy(false);
    if (result.ok) {
      setNotice(t("staff.resent"));
      setWait(RESEND_SPACING_SECONDS);
      return;
    }
    fail(result.body);
  };

  return { busy, problem, notice, submit, resend };
}
