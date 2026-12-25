"use client";

import type { Language } from "@questify/shared";
import { eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** Nothing waits for the team. While the event is live, the way on is the control room. */
export function AllClear({ language }: Readonly<{ language: Language }>) {
  const t = useTranslator(language);
  const info = useEventInfo();
  return (
    <StateView
      art="guide-coffee"
      title={t("studio.state.clear")}
      action={
        info?.facts?.statusNow === "live" ? (
          <ButtonLink variant="primary" href={`${eventPages(info)}/control`}>
            {t("control.title")}
          </ButtonLink>
        ) : undefined
      }
    />
  );
}
