"use client";

import { useCallback, useEffect, useState } from "react";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { requestJson } from "#src/lib/post-json.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { useRefresh } from "#src/lib/use-refresh.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** What the API says to somebody who opens an event that is not there for them. */
const NOT_THEIRS: ReadonlySet<number | undefined> = new Set([400, 403, 404]);

/**
 * The event could not be read with the page. The browser asks once: an event out of reach gives the API's own answer and
 * the way to the ones that are; one that can be read after all has the server draw the page again. Anything else can be
 * tried again, and `EventScope` tries as well while the page is looked at.
 */
export function NotRead({ info }: Readonly<{ info: EventInfo }>) {
  const { language, organizerId } = info;
  const t = useTranslator(language);
  const { busy: drawing, refresh } = useRefresh();
  // The address alone: `info` is a new one each time the server draws the page, and must not start the next question.
  const api = eventApi(info);
  const [refused, setRefused] = useState<Readonly<{ body: unknown }> | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const ask = useCallback(() => {
    // Outside a transition, which the way to another page would have to wait for.
    setBusy(true);
    void requestJson("GET", api).then(({ ok, status, body }) => {
      setBusy(false);
      setRefused(NOT_THEIRS.has(status) ? { body } : null);
      if (ok) {
        refresh();
      }
    });
  }, [api, refresh]);
  useEffect(() => {
    ask();
  }, [ask]);
  if (refused === undefined) {
    return <Skeleton label={t("common.loading")} />;
  }
  return refused === null ? (
    <Failed language={language} size="page" retry={ask} busy={busy || drawing} />
  ) : (
    <StateView
      size="page"
      art="guide-lost"
      title={describeProblem(refused.body, language, t).text}
      action={
        <ButtonLink variant="primary" href={`/${language}/organizers/${organizerId}/events`}>
          {t("events.all")}
        </ButtonLink>
      }
    />
  );
}
