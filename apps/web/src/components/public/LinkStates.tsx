"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The one line of a state that a screen reader hears at once, and nothing around it. */
export const Said = ({
  bad = false,
  children,
}: Readonly<{ bad?: boolean; children: ReactNode }>) => (
  <span role={bad ? "alert" : "status"}>{children}</span>
);

/** Questify's support, for whoever a link has left without another way on. */
const Support = ({ language }: Readonly<{ language: Language }>) => (
  <ButtonLink variant="primary" href={`/${language}/contact`}>
    {translatorFor(language)("visit.support")}
  </ButtonLink>
);

/** A private link that is incomplete, used up or too old: the page's own name, why, and who can help. */
export const DeadLink = ({
  language,
  title,
  why,
}: Readonly<{ language: Language; title: string; why: string }>) => (
  <StateView
    size="page"
    art="gate-closed"
    title={title}
    fact={<Said bad>{why}</Said>}
    action={<Support language={language} />}
  />
);

/** An invitation that cannot be used: what is wrong with it stands in the title, and one way on under it. */
export const DeadInvitation = ({
  language,
  tab,
  title,
  why = null,
  action = <Support language={language} />,
}: Readonly<{
  language: Language;
  /** The page's own name, which the browser's tab keeps. */
  tab: string;
  title: string;
  /** What the title leaves open. */
  why?: string | null;
  /** The way on, when the page has a better one than support. */
  action?: ReactNode;
}>) => (
  <StateView
    size="page"
    art="invitation-void"
    tab={tab}
    title={<Said bad>{title}</Said>}
    fact={why === null ? null : <Said bad>{why}</Said>}
    action={action}
  />
);

/** Too many tries from this network: the same link opens once the time that counts down is over. */
export function LinkWaits({
  language,
  why,
  wait,
  busy,
  again,
}: Readonly<{
  language: Language;
  why: string;
  wait: number | null;
  busy: boolean;
  again: () => void;
}>) {
  const t = translatorFor(language);
  return (
    <StateView
      size="page"
      art="guide-wait"
      title={t("visit.wait")}
      fact={<Said bad>{why}</Said>}
      action={
        <WaitButton language={language} wait={wait} busy={busy} onClick={again}>
          {t("common.retry")}
        </WaitButton>
      }
    />
  );
}
