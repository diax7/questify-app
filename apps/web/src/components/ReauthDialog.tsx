"use client";

import { toWesternDigits, type Language } from "@questify/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Form, Input } from "#src/ui/Field.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

const challengeIn = (body: unknown): string | undefined => {
  const token =
    typeof body === "object" && body !== null && "challengeToken" in body
      ? body.challengeToken
      : undefined;
  return typeof token === "string" ? token : undefined;
};

/** The field for the emailed code. Arabic-Indic digits become 0-9 as they are typed, as at sign-in. */
function CodeForm({
  language,
  busy,
  confirm,
}: Readonly<{ language: Language; busy: boolean; confirm: (code: string) => void }>) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  useEffect(() => field.current?.focus(), []);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    confirm(code);
  };
  return (
    <Form onSubmit={submit}>
      <p>{t("staff.reauth.sent")}</p>
      <Field label={t("staff.reauth.code")}>
        <Input
          ref={field}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          dir="ltr"
          required
          value={code}
          onChange={(event) => setCode(toWesternDigits(event.target.value).replace(/[^0-9]/g, ""))}
        />
      </Field>
      <Toolbar>
        <Button type="submit" variant="primary" disabled={busy}>
          {t("staff.reauth.confirm")}
        </Button>
      </Toolbar>
    </Form>
  );
}

/**
 * The emailed code that makes this session fresh for ten minutes (T-810c, ASVS V7.5.2): shown when the API answered
 * `reauth_required`. After the right code, `confirmed` does once more what was refused.
 */
export function ReauthDialog({
  language,
  why,
  cancel,
  confirmed,
}: Readonly<{
  language: Language;
  /** What the code is for, where the page behind does not show it. */
  why?: string;
  cancel: () => void;
  confirmed: () => Promise<void>;
}>) {
  const t = translatorFor(language);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    const result = await requestJson("POST", "/v1/staff/reauth/code", {});
    setBusy(false);
    const sent = result.ok ? challengeIn(result.body) : undefined;
    setProblem(sent === undefined ? describeProblem(result.body, language, t).text : null);
    if (sent !== undefined) setToken(sent);
  };
  const confirm = async (code: string) => {
    setBusy(true);
    const result = await requestJson(
      "POST",
      "/v1/staff/reauth/verify",
      { challengeToken: token, code },
      { "idempotency-key": crypto.randomUUID() },
    );
    if (result.ok) {
      await confirmed();
      return;
    }
    setBusy(false);
    if (errorCodeOf(result.body) === "challenge_expired") setToken(null);
    setProblem(describeProblem(result.body, language, t).text);
  };
  return (
    <Dialog
      title={t("staff.reauth.title")}
      role="dialog"
      cancel={cancel}
      busy={busy}
      actions={
        <Button variant="quiet" onClick={cancel} disabled={busy}>
          {t("common.cancel")}
        </Button>
      }
    >
      {problem === null ? null : (
        <Notice tone="danger" role="alert">
          {problem}
        </Notice>
      )}
      {token === null ? (
        <>
          {why === undefined ? null : <p>{why}</p>}
          <Button variant="primary" disabled={busy} onClick={() => void send()}>
            {t("staff.reauth.send")}
          </Button>
        </>
      ) : (
        <CodeForm language={language} busy={busy} confirm={(code) => void confirm(code)} />
      )}
    </Dialog>
  );
}
