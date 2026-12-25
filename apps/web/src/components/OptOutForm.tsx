"use client";

import type { Language, MarketingChannel } from "@questify/shared";
import { useState } from "react";
import { DeadLink, Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { endingOf, keepEnding } from "#src/lib/link-memory.ts";
import { optOutResult } from "#src/lib/opt-out.ts";
import { postJson } from "#src/lib/post-json.ts";
import { waitIn } from "#src/lib/retry-after.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Props = Readonly<{
  language: Language;
  /** The signed token from the link; the API checks it. Null when the link cannot be read at all. */
  token: string | null;
  channel: MarketingChannel | null;
}>;

type Shows = "ask" | "done" | "invalid";

/**
 * The page an opt-out link opens (T-407, FR-1114). Opening the link changes nothing: mail programs and link scanners
 * open links, so the person confirms with a button, which posts the token. No sign-in is needed.
 */
export function OptOutForm({ language, token, channel }: Props) {
  const t = translatorFor(language);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const [shows, setShows] = useState(endingOf<Shows>(token ?? undefined) ?? "ask");
  useFocusNew(shows);
  if (token === null || channel === null || shows === "invalid") {
    return <DeadLink language={language} title={t("optOut.title")} why={t("optOut.invalid")} />;
  }
  const name = t(`optOut.channel.${channel}`);
  if (shows === "done") {
    return (
      <StateView
        size="page"
        art="check"
        title={t("optOut.title")}
        fact={<Said>{t("optOut.done", { channel: name })}</Said>}
        action={
          <ButtonLink variant="primary" href={`/${language}`}>
            {t("visit.home")}
          </ButtonLink>
        }
      />
    );
  }
  const turnOff = async () => {
    setBusy(true);
    const answer = await postJson("/v1/public/marketing/opt-out", { token });
    setBusy(false);
    const result = optOutResult(answer);
    if (result === "done" || result === "invalid") {
      keepEnding(token, result);
      setShows(result);
      return;
    }
    setWait(waitIn(answer.body));
    toast.failed(t(result === "too_many" ? "optOut.tooMany" : "error.network"));
  };
  return (
    <StateView
      size="page"
      art="horn"
      title={t("optOut.title")}
      fact={t("optOut.ask", { channel: name })}
      action={
        <WaitButton
          language={language}
          variant="primary"
          wait={wait}
          busy={busy}
          onClick={() => void turnOff()}
        >
          {t("optOut.confirm")}
        </WaitButton>
      }
    />
  );
}
