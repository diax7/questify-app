"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState, type ReactNode } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { translatorFor } from "#src/lib/language.ts";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { onEnded } from "#src/lib/session-ended.ts";
import { hasUnsaved } from "#src/lib/use-leave-guard.ts";
import { useRefresh } from "#src/lib/use-refresh.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How often a page whose session ended looks whether the person has signed in again in another tab. */
const LOOK_MS = 15_000;

/** The page that was open when the session ended, and whether it held edits that would be lost with it. */
type Ended = Readonly<{ from: string; unsaved: boolean }>;

/**
 * Says that the session is over, for every page of the dashboard and the console, whatever call found it out. A page
 * therefore does nothing about it itself.
 *
 * The page gives way to "Your session ended", whose button leads back to it after signing in. A page with unsaved edits
 * stays as it is, under a question that opens the sign-in page in a new tab. Either way it carries on by itself as soon
 * as the person is signed in again.
 */
export function SessionGate({
  language,
  children,
}: Readonly<{ language: Language; children: ReactNode }>) {
  const t = translatorFor(language);
  const { refresh } = useRefresh();
  const [ended, setEnded] = useState<Ended | null>(null);
  /** Closed to copy what was typed, the question comes back with the next thing the person does, not with a timer. */
  const [asking, setAsking] = useState(true);
  useEffect(
    () =>
      onEnded((byTimer) => {
        const { pathname, search } = window.location;
        setEnded((known) => known ?? { from: `${pathname}${search}`, unsaved: hasUnsaved() });
        if (!byTimer) {
          setAsking(true);
        }
      }),
    [],
  );
  const over = ended !== null;
  useEffect(() => {
    if (!over) {
      return undefined;
    }
    let looking = true;
    const stop = startBeat(() => {
      void requestJson("GET", "/v1/staff/me", undefined, FROM_A_TIMER).then(({ ok }) => {
        if (ok && looking) {
          setEnded(null);
          setAsking(true);
          refresh();
        }
      });
    }, LOOK_MS);
    return () => {
      looking = false;
      stop();
    };
  }, [over, refresh]);

  if (ended !== null && !ended.unsaved) {
    return (
      <StateView
        alert
        size="page"
        art="guide-guard"
        title={t("hq.ended")}
        action={
          <ButtonLink variant="primary" href={signInPath(language, { from: ended.from })}>
            {t("staff.signIn")}
          </ButtonLink>
        }
      />
    );
  }
  const close = () => setAsking(false);
  return (
    <>
      {children}
      {over && asking ? (
        <Dialog
          title={t("hq.ended")}
          cancel={close}
          actions={
            <>
              <Button onClick={close}>{t("common.close")}</Button>
              <ButtonLink variant="primary" href={signInPath(language)} target="_blank">
                {t("staff.signIn")}
              </ButtonLink>
            </>
          }
        />
      ) : null}
    </>
  );
}
