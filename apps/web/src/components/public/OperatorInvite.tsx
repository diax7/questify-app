"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { DeadInvitation } from "#src/components/public/LinkStates.tsx";
import { isCodeShape } from "#src/lib/code-shape.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useFragmentLink } from "#src/lib/use-fragment-link.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The invite's token in the page's fragment, or undefined when there is none. */
function tokenFrom(hash: string): string | undefined {
  const token = hash.slice(1);
  return isCodeShape(token) ? token : undefined;
}

/**
 * The way into the app for the operator invite in this page's fragment (T-204). The token stays there, so a reload and
 * the other language still have it, and no server is ever told it.
 */
export function OperatorInvite({
  language,
  stores,
}: Readonly<{
  language: Language;
  /** For a phone without the app, where the link into it does nothing. */
  stores: ReactNode;
}>) {
  const t = translatorFor(language);
  const link = useFragmentLink(tokenFrom, "retain");
  if (link === null) {
    return <Skeleton label={t("common.loading")} shape="form" />;
  }
  if (link.token === undefined) {
    return (
      <DeadInvitation
        language={language}
        tab={t("invitePage.title")}
        title={t("visit.operatorLink")}
      />
    );
  }
  return (
    <StateView
      size="page"
      art="op-tools"
      title={t("invitePage.title")}
      action={
        <ButtonLink variant="primary" href={`questify://operator-invite/${link.token}`}>
          {t("invitePage.open")}
        </ButtonLink>
      }
      second={stores}
    />
  );
}
