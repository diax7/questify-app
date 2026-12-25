"use client";

import type { Language } from "@questify/shared";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import styles from "#src/components/public/invitation.module.css";
import { appLink } from "#src/lib/app-link.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useReadAgain } from "#src/lib/use-read-again.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ language: Language; code: string }>;

/** An event that could not be read. The app is the other way in, on a phone: a computer has none to open. */
export const EventUnread = ({ language, code }: Props) => (
  <FailedPage
    language={language}
    second={
      <ButtonLink className={styles.onPhone} href={appLink(code, language)}>
        {translatorFor(language)("invitePage.open")}
      </ButtonLink>
    }
  />
);

/**
 * Too many wrong codes came from this network, not from this guest. The app lets them in at once; the page can be read
 * again when the time that counts down is over.
 */
export function TooManyCodes({ language, code, wait }: Props & Readonly<{ wait: number | null }>) {
  const t = translatorFor(language);
  const { busy, again } = useReadAgain(false);
  return (
    <StateView
      size="page"
      art="guide-wait"
      title={t("visit.wait")}
      fact={t("eventPage.throttled")}
      action={
        <ButtonLink className={styles.onPhone} variant="primary" href={appLink(code, language)}>
          {t("invitePage.open")}
        </ButtonLink>
      }
      second={
        <WaitButton language={language} wait={wait} busy={busy} onClick={again}>
          {t("common.retry")}
        </WaitButton>
      }
    />
  );
}
