"use client";

import { toWesternDigits, type Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import { DeadLink, LinkWaits, Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { clockOf } from "#src/lib/console-organizers.ts";
import { tokenFromHash } from "#src/lib/invite-link.ts";
import { translatorFor } from "#src/lib/language.ts";
import { endingOf, keepEnding } from "#src/lib/link-memory.ts";
import { linkTrouble } from "#src/lib/link-trouble.ts";
import { postJson, type PostResult } from "#src/lib/post-json.ts";
import { waitIn, withoutWait } from "#src/lib/retry-after.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, useReadLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Checkbox, Field, Form, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const API = "/v1/staff/auth/email-change";

type View = Readonly<{ organizerName: string; newEmailMasked: string }>;
type Done = Readonly<{ kind: "confirmed"; email: string } | { kind: "held"; appliesAt: string }>;

/** A confirm's answer: the change applied, or held until a time; undefined for anything else. */
function doneOf(body: unknown): Done | undefined {
  const value = body as Record<string, unknown> | undefined;
  if (value?.["outcome"] === "confirmed")
    return { kind: "confirmed", email: String(value["email"]) };
  if (value?.["outcome"] === "held") return { kind: "held", appliesAt: String(value["appliesAt"]) };
  return undefined;
}

/** What the page shows: the request behind the link, what came of it, or why there is nothing to confirm. */
type State =
  | Readonly<{ kind: "reading" | "lost" | "failed" }>
  | Readonly<{ kind: "throttled"; why: string; wait: number | null }>
  | Readonly<{ kind: "found"; view: View }>
  | Readonly<{ kind: "done"; done: Done }>;

/** A refusal's words beside a button that counts its wait down. */
const refusalOf = (body: unknown, language: Language) => ({
  why: describeProblem(withoutWait(body), language, translatorFor(language)).text,
  wait: waitIn(body),
});

/** What the link opens, or what stands in its way. */
function openedBy(result: PostResult, language: Language): State {
  const body = result.body as Record<string, unknown> | undefined;
  if (result.ok && typeof body?.["organizerName"] === "string") {
    return {
      kind: "found",
      view: {
        organizerName: body["organizerName"],
        newEmailMasked: String(body["newEmailMasked"]),
      },
    };
  }
  const kind = linkTrouble(result.status);
  return kind === "throttled" ? { kind, ...refusalOf(result.body, language) } : { kind };
}

const Reading = ({ language }: Readonly<{ language: Language }>) => (
  <Skeleton label={translatorFor(language)("common.loading")} shape="form" />
);

/** What the page says once the confirm went through. */
function Changed({ language, done }: Readonly<{ language: Language; done: Done }>) {
  const t = translatorFor(language);
  if (done.kind === "held") {
    return (
      <StateView
        size="page"
        art="guide-wait"
        title={t("emailChange.title")}
        fact={<Said>{t("emailChange.held", { time: clockOf(done.appliesAt, language) })}</Said>}
        action={
          <ButtonLink variant="primary" href={`/${language}`}>
            {t("visit.home")}
          </ButtonLink>
        }
      />
    );
  }
  return (
    <StateView
      size="page"
      art="check"
      title={t("emailChange.title")}
      fact={<Said>{t("emailChange.done", { email: done.email })}</Said>}
      action={
        <ButtonLink variant="primary" href={`/${language}/sign-in`}>
          {t("staff.signIn")}
        </ButtonLink>
      }
    />
  );
}

type ConfirmProps = Readonly<{
  language: Language;
  link: FragmentLink;
  show: (state: State) => void;
}>;

/** Sends the code and the password. What changes the page goes to `show`; a wrong field and a refusal stay here. */
function useConfirm({ language, link, show }: ConfirmProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const refused = (form: HTMLFormElement, body: unknown) => {
    const refusal = refusalOf(body, language);
    setWait(refusal.wait);
    if (errorCodeOf(body) === "wrong_code_or_password") {
      setWrong(refusal.why);
      focusFirst(form);
    } else toast.failed(refusal.why);
  };
  const confirm = async (form: HTMLFormElement, code: string, noPassword: boolean) => {
    if (!link.isCurrent()) return;
    setBusy(true);
    setWrong(null);
    const password = noPassword ? null : String(new FormData(form).get("password") ?? "");
    const result = await postJson(`${API}/confirm`, { token: link.token, code, password });
    if (!link.isCurrent()) return;
    setBusy(false);
    const done = result.ok ? doneOf(result.body) : undefined;
    if (done !== undefined) show({ kind: "done", done });
    else if (errorCodeOf(result.body) === "email_change_link_invalid") show({ kind: "lost" });
    else refused(form, result.body);
  };
  return { busy, wait, wrong, confirm };
}

/** The confirm form: the code, the current password or "I don't know my password". */
function ConfirmForm(props: ConfirmProps) {
  const t = translatorFor(props.language);
  const { busy, wait, wrong, confirm } = useConfirm(props);
  const [code, setCode] = useState("");
  const [noPassword, setNoPassword] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void confirm(event.currentTarget, code, noPassword);
  };
  return (
    <Form onSubmit={submit}>
      <Field label={t("emailChange.code")} help={t("signIn.codeNeverShare")} error={wrong}>
        <Input
          code
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          required
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(toWesternDigits(event.target.value).replace(/[^0-9]/g, ""))}
        />
      </Field>
      {noPassword ? null : (
        <Field label={t("emailChange.password")}>
          <Input
            name="password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            required
          />
        </Field>
      )}
      <Checkbox
        label={t("emailChange.noPassword")}
        help={t("emailChange.noPasswordHelp")}
        checked={noPassword}
        onChange={(event) => setNoPassword(event.target.checked)}
      />
      <WaitButton language={props.language} variant="primary" wait={wait} busy={busy}>
        {t("emailChange.submit")}
      </WaitButton>
    </Form>
  );
}

/**
 * Where the owner's link lands (T-701b, ADR-490): the organizer and the masked new address, then the code and the
 * current password, or a 24-hour wait without it.
 */
export function EmailChangeConfirm({ language }: Readonly<{ language: Language }>) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Reading language={language} />
  ) : (
    <ConfirmLink key={link.id} language={language} link={link} />
  );
}

/** The request behind the link: whose organizer, and the new address with only its ends shown. */
function Request({ language, link, show, view }: ConfirmProps & Readonly<{ view: View }>) {
  const t = translatorFor(language);
  return (
    <>
      <PageHeader
        title={t("emailChange.title")}
        meta={
          <span dir="auto">
            {t("emailChange.request", {
              organizer: view.organizerName,
              email: view.newEmailMasked,
            })}
          </span>
        }
      />
      <ConfirmForm language={language} link={link} show={show} />
    </>
  );
}

/** What the link leads to, and the way to ask again when there was no answer. */
function useRequest(language: Language, link: FragmentLink) {
  const { token } = link;
  const [state, setState] = useState<State>(endingOf<State>(token) ?? { kind: "reading" });
  const [busy, setBusy] = useState(false);
  const show = (next: State) => {
    if (next.kind === "done" && token !== undefined) keepEnding(token, next);
    setState(next);
  };
  const read = async () => {
    if (token === undefined) {
      show({ kind: "lost" });
      return;
    }
    setBusy(true);
    const result = await postJson(`${API}/view`, { token });
    if (!link.isCurrent()) return;
    setBusy(false);
    show(openedBy(result, language));
  };
  useReadLink(link, () => {
    if (state.kind === "reading") void read();
  });
  return { state, show, busy, again: () => void read() };
}

function ConfirmLink({ language, link }: Readonly<{ language: Language; link: FragmentLink }>) {
  const t = translatorFor(language);
  const { state, show, busy, again } = useRequest(language, link);
  useFocusNew(state.kind);
  switch (state.kind) {
    case "reading":
      return <Reading language={language} />;
    case "found":
      return <Request language={language} link={link} show={show} view={state.view} />;
    case "done":
      return <Changed language={language} done={state.done} />;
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
    case "failed":
      return <Failed size="page" language={language} retry={again} busy={busy} />;
    case "lost":
      return (
        <DeadLink
          language={language}
          title={t("emailChange.title")}
          why={t("emailChange.noLink")}
        />
      );
  }
}

/** The old address's Stop page (T-701b, ADR-491): one button; the answer says whether it stopped or told support. */
export function EmailChangeStop({ language }: Readonly<{ language: Language }>) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Reading language={language} />
  ) : (
    <StopLink key={link.id} language={language} link={link} />
  );
}

/** What came of the press: stopped in time, or too late and support knows. */
function Stopped({ language, inTime }: Readonly<{ language: Language; inTime: boolean }>) {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art={inTime ? "check" : "service-bell"}
      title={t("emailStop.title")}
      fact={<Said>{t(inTime ? "emailStop.stopped" : "emailStop.reported")}</Said>}
      action={
        <ButtonLink variant="primary" href={`/${language}/contact`}>
          {t("contact.title")}
        </ButtonLink>
      }
    />
  );
}

function StopLink({ language, link }: Readonly<{ language: Language; link: FragmentLink }>) {
  const t = translatorFor(language);
  const toast = useToast();
  const { token } = link;
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const [outcome, setOutcome] = useState(endingOf<string>(token) ?? null);
  useFocusNew(outcome ?? "ask");
  if (token === undefined || (outcome !== null && !["stopped", "reported"].includes(outcome))) {
    return (
      <DeadLink
        language={language}
        title={t("emailStop.title")}
        why={t(token === undefined ? "emailChange.noLink" : "emailStop.none")}
      />
    );
  }
  if (outcome !== null) return <Stopped language={language} inTime={outcome === "stopped"} />;
  const stop = async () => {
    if (!link.isCurrent()) return;
    setBusy(true);
    const result = await postJson(`${API}/stop`, { token });
    if (!link.isCurrent()) return;
    setBusy(false);
    const body = result.body as Record<string, unknown> | undefined;
    if (result.ok && typeof body?.["outcome"] === "string") {
      keepEnding(token, body["outcome"]);
      setOutcome(body["outcome"]);
      return;
    }
    const refusal = refusalOf(result.body, language);
    setWait(refusal.wait);
    toast.failed(refusal.why);
  };
  return (
    <StateView
      size="page"
      art="guide-guard"
      title={t("emailStop.title")}
      fact={t("emailStop.body")}
      action={
        <WaitButton
          language={language}
          variant="danger"
          wait={wait}
          busy={busy}
          onClick={() => void stop()}
        >
          {t("emailStop.submit")}
        </WaitButton>
      }
    />
  );
}
