"use client";

import type { Language } from "@questify/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { CodeStep } from "#src/components/CodeStep.tsx";
import {
  NewPasswordFields,
  readNewPassword,
  type NewPasswordErrors,
} from "#src/components/NewPasswordFields.tsx";
import { PasswordStep } from "#src/components/PasswordStep.tsx";
import { ReauthDialog } from "#src/components/ReauthDialog.tsx";
import { DeadInvitation, LinkWaits, Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import {
  useAnswers,
  useLinkedInvite,
  type InviteAnswers,
} from "#src/components/public/use-invite.ts";
import {
  inviteModeOf,
  tokenFromHash,
  type Invite,
  type InviteState,
  type ReadyInvite,
} from "#src/lib/invite-link.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Form } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Whose team, and as what. */
const invitedTo = ({ role, organizerName }: Invite, language: Language): string =>
  translatorFor(language)(role === "owner" ? "staff.invitedOwner" : "staff.invitedEditor", {
    name: organizerName,
  });

/** Someone new: the password of their account, twice. */
function JoinForm({
  language,
  ready,
  answers: { busy, wait, join },
}: Readonly<{ language: Language; ready: ReadyInvite; answers: InviteAnswers }>) {
  const t = translatorFor(language);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = readNewPassword(new FormData(form));
    const weak = password === undefined ? null : await join(ready, password);
    if (password === undefined) setErrors({ confirm: t("staff.passwordsDiffer") });
    else setErrors(weak === null ? {} : { password: weak });
    if (password === undefined || weak !== null) focusFirst(form);
  };
  return (
    <Form onSubmit={(event) => void submit(event)}>
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={ready.invite.email}
        readOnly
        hidden
      />
      <NewPasswordFields language={language} newAccount disabled={busy} errors={errors} />
      <WaitButton language={language} variant="primary" wait={wait} busy={busy}>
        {t("staff.acceptInvite")}
      </WaitButton>
    </Form>
  );
}

/** The invite over the form that answers it: whose team, as what, and the email it is for. */
function InviteHead({ language, invite }: Readonly<{ language: Language; invite: Invite }>) {
  const t = translatorFor(language);
  return (
    <PageHeader
      title={t("staff.inviteTitle")}
      meta={
        <>
          <span dir="auto">{invitedTo(invite, language)}</span>
          <span>{t("staff.inviteFor", { email: isolate(invite.email) })}</span>
        </>
      }
    />
  );
}

/** Someone with an account signs in here, so the link in memory survives; then the invite is accepted. */
function InlineSignIn({
  language,
  invite,
  onSignedIn,
}: Readonly<{
  language: Language;
  invite: Invite;
  onSignedIn: (email: string) => Promise<void>;
}>) {
  const [challenge, setChallenge] = useState<{ email: string; token: string } | null>(null);
  return challenge === null ? (
    <PasswordStep
      language={language}
      title={<InviteHead language={language} invite={invite} />}
      email={invite.email}
      onCodeSent={(email, token) => setChallenge({ email, token })}
    />
  ) : (
    <CodeStep
      language={language}
      email={challenge.email}
      challengeToken={challenge.token}
      onRestart={() => setChallenge(null)}
      onSignedIn={() => onSignedIn(challenge.email)}
    />
  );
}

/** One picture, what it is about, and one button. */
function Ask({
  language,
  art,
  title,
  fact,
  answers: { busy, wait },
  onClick,
  children,
}: Readonly<{
  language: Language;
  art: "guide-wave" | "guide-guard";
  title: string;
  fact: ReactNode;
  answers: InviteAnswers;
  onClick: () => void;
  children: ReactNode;
}>) {
  return (
    <StateView
      size="page"
      art={art}
      title={title}
      fact={fact}
      action={
        <WaitButton language={language} variant="primary" wait={wait} busy={busy} onClick={onClick}>
          {children}
        </WaitButton>
      }
    />
  );
}

/** The invite, and the one thing its reader does next. */
function Invited({
  language,
  reader,
  ready,
  answers,
  acceptAs,
}: Readonly<{
  language: Language;
  reader: string | null;
  ready: ReadyInvite;
  answers: InviteAnswers;
  acceptAs: (email: string, ready: ReadyInvite) => Promise<void>;
}>) {
  const t = translatorFor(language);
  const { invite } = ready;
  switch (inviteModeOf(reader, invite)) {
    case "accept":
      return (
        <Ask
          language={language}
          art="guide-wave"
          title={t("staff.inviteTitle")}
          fact={<span dir="auto">{invitedTo(invite, language)}</span>}
          answers={answers}
          onClick={() => void answers.accept(ready)}
        >
          {t("staff.acceptInvite")}
        </Ask>
      );
    case "otherSignedIn":
      return (
        <Ask
          language={language}
          art="guide-guard"
          title={t("visit.otherAccount")}
          fact={t("staff.inviteFor", { email: isolate(invite.email) })}
          answers={answers}
          onClick={() => void answers.signOut()}
        >
          {t("staff.signOut")}
        </Ask>
      );
    case "signIn":
      return (
        <InlineSignIn
          language={language}
          invite={invite}
          onSignedIn={(email) => acceptAs(email, ready)}
        />
      );
    case "join":
      return (
        <>
          <InviteHead language={language} invite={invite} />
          <JoinForm language={language} ready={ready} answers={answers} />
        </>
      );
  }
}

/**
 * Where an invite link lands. The token is read from the URL fragment once and kept in memory only (as on the reset
 * page). Someone new chooses a password and enters the emailed sign-in code; someone with an account signs in here and
 * accepts, without leaving the page; someone already signed in with that email accepts at once, and someone signed in with
 * another one signs out here first. An organizer changes hands only with a fresh sign-in (ADR-859): the next owner's new
 * account accepts after its code, and an older sign-in is asked for one first.
 */
export function InviteFlow({
  language,
  signedInEmail,
}: Readonly<{ language: Language; signedInEmail: string | null }>) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Reading language={language} />
  ) : (
    <InviteLink key={link.id} language={language} signedInEmail={signedInEmail} link={link} />
  );
}

const Reading = ({ language }: Readonly<{ language: Language }>) => (
  <Skeleton label={translatorFor(language)("common.loading")} shape="form" />
);

/** The invite was taken with a new password, but its code step ended: the account is there and signs in as any other. */
const Joined = ({ language, why }: Readonly<{ language: Language; why: string }>) => (
  <StateView
    size="page"
    art="check"
    title={translatorFor(language)("staff.inviteTitle")}
    fact={why === "" ? undefined : <Said>{why}</Said>}
    action={
      <ButtonLink variant="primary" href={`/${language}/sign-in`}>
        {translatorFor(language)("staff.signIn")}
      </ButtonLink>
    }
  />
);

/** The emailed code of an account that was made here a moment ago. */
function FirstCode({
  language,
  state: { token, invite, challengeToken },
  show,
  acceptAs,
}: Readonly<{
  language: Language;
  state: Extract<InviteState, { kind: "code" }>;
  show: (state: InviteState) => void;
  acceptAs: (email: string, ready: ReadyInvite) => Promise<void>;
}>) {
  const toast = useToast();
  // A new owner's invite still waits for the sign-in; an editor's was taken with the password.
  const ready: ReadyInvite = { kind: "ready", token, invite: { ...invite, accountExists: true } };
  const restart = (why: string) => {
    show(invite.role === "owner" ? ready : { kind: "joined", why });
    if (invite.role === "owner" && why !== "") toast.failed(why);
  };
  return (
    <CodeStep
      language={language}
      email={invite.email}
      challengeToken={challengeToken}
      onSignedIn={async () => {
        if (invite.role === "owner") await acceptAs(invite.email, ready);
        else window.location.assign(`/${language}`);
      }}
      onRestart={restart}
    />
  );
}

/** What the page is about at the moment, for the focus: the way into the invite counts, not only that it was found. */
const shownBy = (state: InviteState, reader: string | null): string =>
  state.kind === "ready" ? inviteModeOf(reader, state.invite) : state.kind;

/** What the page says while there is no invite to answer: it is read, it has to wait, or it is no good any more. */
function NoInvite({
  language,
  state,
  busy,
  again,
}: Readonly<{
  language: Language;
  state: Exclude<InviteState, { kind: "ready" | "code" }>;
  busy: boolean;
  again: () => void;
}>) {
  const t = translatorFor(language);
  switch (state.kind) {
    case "reading":
      return <Reading language={language} />;
    case "failed":
      return <Failed size="page" language={language} retry={again} busy={busy} />;
    case "throttled":
      return (
        <LinkWaits
          language={language}
          why={state.why}
          wait={state.wait}
          busy={busy}
          again={again}
        />
      );
    case "lost":
      return (
        <DeadInvitation
          language={language}
          tab={t("staff.inviteTitle")}
          title={t("visit.inviteGone")}
          why={state.why}
        />
      );
    case "joined":
      return <Joined language={language} why={state.why} />;
  }
}

function InviteLink({
  language,
  signedInEmail,
  link,
}: Readonly<{ language: Language; signedInEmail: string | null; link: FragmentLink }>) {
  const [reader, setReader] = useState(signedInEmail);
  const { state, show, busy, again } = useLinkedInvite(language, link);
  const answers = useAnswers(language, link, show, setReader);
  // The code step puts the focus into its own field.
  useFocusNew(shownBy(state, reader), state.kind === "code" ? "#sign-in-code" : "#main h1");
  /** Signed in on this page: from here it shows what a signed-in reader sees, and accepts for them. */
  const acceptAs = async (email: string, ready: ReadyInvite): Promise<void> => {
    setReader(email.trim().toLowerCase());
    show(ready);
    await answers.accept(ready);
  };
  if (state.kind === "code") {
    return <FirstCode language={language} state={state} show={show} acceptAs={acceptAs} />;
  }
  if (state.kind !== "ready") {
    return <NoInvite language={language} state={state} busy={busy} again={again} />;
  }
  return (
    <>
      <Invited
        language={language}
        reader={reader}
        ready={state}
        answers={answers}
        acceptAs={acceptAs}
      />
      {answers.asking ? (
        <ReauthDialog
          language={language}
          cancel={() => answers.setAsking(false)}
          confirmed={async () => {
            answers.setAsking(false);
            await answers.accept(state);
          }}
        />
      ) : null}
    </>
  );
}
