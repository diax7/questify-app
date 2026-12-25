"use client";

import type { Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import { NewPasswordFields } from "#src/components/NewPasswordFields.tsx";
import { SignTitle } from "#src/components/PasswordStep.tsx";
import { Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { useNewPassword } from "#src/components/use-new-password.ts";
import { tokenFromHash } from "#src/lib/invite-link.ts";
import { translatorFor } from "#src/lib/language.ts";
import { endingOf, keepEnding } from "#src/lib/link-memory.ts";
import { postJson } from "#src/lib/post-json.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Form } from "#src/ui/Field.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Card } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type State =
  | Readonly<{ kind: "ready"; token: string }>
  | Readonly<{ kind: "no_link"; message: string | null }>
  | Readonly<{ kind: "done" }>;

export function ResetPasswordForm({ language }: Readonly<{ language: Language }>) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Skeleton label={translatorFor(language)("common.loading")} shape="form" />
  ) : (
    <ResetLink key={link.id} language={language} link={link} />
  );
}

/** What the link leads to: the form, or how it ended a moment ago in the other language. */
const openedBy = ({ token }: FragmentLink): State =>
  token === undefined
    ? { kind: "no_link", message: null }
    : (endingOf<State>(token) ?? { kind: "ready", token });

/** The link is missing, used or too old: why, and the way to a new one. */
const NoLink = ({ language, why }: Readonly<{ language: Language; why: string | null }>) => {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art="gate-closed"
      title={t("staff.newPasswordTitle")}
      fact={<Said bad>{why ?? t("staff.linkMissing")}</Said>}
      action={
        <ButtonLink variant="primary" href={`/${language}/forgot-password`}>
          {t("staff.requestNewLink")}
        </ButtonLink>
      }
    />
  );
};

/** The new password is saved, so the way on is to sign in with it. */
const Saved = ({ language }: Readonly<{ language: Language }>) => {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art="check"
      tab={t("staff.newPasswordTitle")}
      title={t("office.passwordSaved")}
      said="status"
      action={
        <ButtonLink variant="primary" href={`/${language}/sign-in`}>
          {t("staff.signIn")}
        </ButtonLink>
      }
    />
  );
};

function ResetLink({ language, link }: Readonly<{ language: Language; link: FragmentLink }>) {
  const t = translatorFor(language);
  const [state, setState] = useState<State>(() => openedBy(link));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { errors, read, refused } = useNewPassword(language);
  useFocusNew(state.kind);

  const submit = async (event: FormEvent<HTMLFormElement>, token: string): Promise<void> => {
    event.preventDefault();
    if (!link.isCurrent()) return;
    const form = event.currentTarget;
    const newPassword = read(form);
    setProblem(null);
    if (newPassword === null) return;
    setBusy(true);
    const result = await postJson("/v1/staff/auth/reset/confirm", { token, newPassword });
    if (!link.isCurrent()) return;
    setBusy(false);
    if (result.ok) {
      const done = { kind: "done" } as const;
      keepEnding(token, done);
      setState(done);
      return;
    }
    if (refused(form, result.body)) return;
    const described = describeProblem(result.body, language, t).text;
    if (errorCodeOf(result.body) === "reset_link_invalid") {
      setState({ kind: "no_link", message: described });
      return;
    }
    setProblem(described);
  };

  if (state.kind === "no_link") {
    return <NoLink language={language} why={state.message} />;
  }
  if (state.kind === "done") {
    return <Saved language={language} />;
  }
  return (
    <Card as="section" aria-labelledby="reset-title">
      <Form onSubmit={(event) => void submit(event, state.token)}>
        <SignTitle who={t("trail.teamSignIn")}>
          <PageHeader titleId="reset-title" title={t("staff.newPasswordTitle")} />
        </SignTitle>
        <NewPasswordFields
          language={language}
          disabled={busy}
          problemId={problem === null ? undefined : "reset-problem"}
          errors={errors}
        />
        {problem === null ? null : (
          <Notice id="reset-problem" tone="danger" role="alert">
            {problem}
          </Notice>
        )}
        <WaitButton language={language} variant="primary" wait={null} busy={busy}>
          {t("staff.savePassword")}
        </WaitButton>
      </Form>
    </Card>
  );
}
