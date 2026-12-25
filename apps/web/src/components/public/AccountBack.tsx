"use client";

import { accountBackSchema, type AccountBack, type Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { LinkWaits, Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { tokenFromHash } from "#src/lib/invite-link.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { postJson, type PostResult } from "#src/lib/post-json.ts";
import { waitIn, withoutWait } from "#src/lib/retry-after.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { useFragmentLink, useReadLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const API = "/v1/account-back";

/** What the link gives back, or why there is nothing to press now. */
type Answered =
  | AccountBack
  | Readonly<{ state: "failed" | "none" }>
  | Readonly<{ state: "waits"; why: string }>;

type Shown = Answered | Readonly<{ state: "reading" }>;

const Reading = ({ language }: Readonly<{ language: Language }>) => (
  <Skeleton label={translatorFor(language)("common.loading")} shape="form" />
);

/** What reading the link shows. Only the server's own word closes it: after a lost connection it is read again. */
function shownBy(result: PostResult, why: string): Answered {
  if (result.ok) {
    const link = accountBackSchema.safeParse(result.body);
    return link.success ? link.data : { state: "failed" };
  }
  if (result.status === 429) return { state: "waits", why };
  const code = errorCodeOf(result.body);
  return { state: code === "account_link_invalid" ? "none" : "failed" };
}

/** Reads the link once, again when the person asks, and gives the contact back when they press. */
function useAccountBack(language: Language, link: FragmentLink) {
  const t = translatorFor(language);
  const toast = useToast();
  const [shown, setShown] = useState<Shown>({
    state: link.token === undefined ? "none" : "reading",
  });
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<number | null>(null);

  const ask = async (step: "view" | "confirm", payload: object) => {
    if (!link.isCurrent() || link.token === undefined) return null;
    setBusy(true);
    const result = await postJson(`${API}/${step}`, { token: link.token, ...payload });
    if (!link.isCurrent()) return null;
    setBusy(false);
    setWait(waitIn(result.body));
    return { result, why: describeProblem(withoutWait(result.body), language, t).text };
  };
  const read = async () => {
    const answer = await ask("view", {});
    if (answer !== null) setShown(shownBy(answer.result, answer.why));
  };
  const confirm = async (open: AccountBack) => {
    const answer = await ask("confirm", { lang: language });
    if (answer === null) return;
    const code = errorCodeOf(answer.result.body);
    if (answer.result.ok) setShown({ ...open, state: "done" });
    else if (code === "contact_in_use") setShown({ ...open, state: "taken" });
    else if (code === "account_link_invalid") setShown({ state: "none" });
    else toast.failed(answer.why);
  };

  useReadLink(link, () => void read());
  return { shown, busy, wait, read, confirm };
}

type WayProps = Readonly<{
  language: Language;
  /** For a phone or a computer without the app, where the link into it does nothing. */
  withoutApp: ReactNode;
}>;

/** What the link gives back, by where it stands: to confirm, held by another account, or back already. */
function Contact({
  language,
  withoutApp,
  link,
  confirm,
}: WayProps & Readonly<{ link: AccountBack; confirm: ReactNode }>) {
  const t = translatorFor(language);
  if (link.state === "done") {
    return (
      <StateView
        size="page"
        art="check"
        title={t("visit.back.done")}
        action={
          <ButtonLink variant="primary" href="questify://">
            {t("visit.back.open")}
          </ButtonLink>
        }
        second={withoutApp}
      />
    );
  }
  const contact = isolate(link.contact ?? "");
  return link.state === "taken" ? (
    <StateView
      size="page"
      art="guide-lost"
      title={t("visit.back.title")}
      fact={<Said bad>{t("visit.back.taken", { contact })}</Said>}
      action={
        <ButtonLink variant="primary" href={`/${language}/delete-account`}>
          {t("deletion.title")}
        </ButtonLink>
      }
    />
  ) : (
    <StateView
      size="page"
      art="guide-guard"
      title={t("visit.back.title")}
      fact={t("visit.back.what", { contact })}
      action={confirm}
    />
  );
}

/** A link that opens nothing any more. Support opens a new way, so that is where the page leads. */
function NoLink({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art="guide-lost"
      title={t("visit.back.title")}
      fact={<Said bad>{t("visit.back.noLink")}</Said>}
      action={
        <ButtonLink variant="primary" href={`/${language}/contact`}>
          {t("contact.title")}
        </ButtonLink>
      }
    />
  );
}

/** What stands behind the link, once the server said so. The focus moves only when a press changes it. */
function Answer({
  language,
  withoutApp,
  shown,
  busy,
  wait,
  read,
  confirm,
}: WayProps & Omit<ReturnType<typeof useAccountBack>, "shown"> & Readonly<{ shown: Answered }>) {
  const again = () => void read();
  useFocusNew(shown.state);
  switch (shown.state) {
    case "failed":
      return <Failed language={language} size="page" busy={busy} retry={again} />;
    case "waits":
      return (
        <LinkWaits language={language} why={shown.why} wait={wait} busy={busy} again={again} />
      );
    case "none":
      return <NoLink language={language} />;
    default:
      return (
        <Contact
          language={language}
          withoutApp={withoutApp}
          link={shown}
          confirm={
            <WaitButton
              language={language}
              variant="primary"
              wait={wait}
              busy={busy}
              onClick={() => void confirm(shown)}
            >
              {translatorFor(language)("visit.back.button")}
            </WaitButton>
          }
        />
      );
  }
}

function Way({ link, ...page }: WayProps & Readonly<{ link: FragmentLink }>) {
  const { shown, ...way } = useAccountBack(page.language, link);
  return shown.state === "reading" ? (
    <Reading language={page.language} />
  ) : (
    <Answer {...page} {...way} shown={shown} />
  );
}

/**
 * The way back to an account, after support opened it (ADR-859): the masked contact, what giving it back does, and the
 * one button that does it. Reading the link changes nothing, so a mail scanner that opens it cannot use it up.
 */
export function AccountBackLink({ language, withoutApp }: WayProps) {
  const link = useFragmentLink(tokenFromHash);
  return link === null ? (
    <Reading language={language} />
  ) : (
    <Way key={link.id} language={language} withoutApp={withoutApp} link={link} />
  );
}
