"use client";

import type { Language } from "@questify/shared";
import { ReasonDialog } from "#src/components/console/ActionDialog.tsx";
import styles from "#src/components/console/console.module.css";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { clockOf } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import type { Suspension } from "#src/lib/staff-api.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";

/** What is suspended or comes back (T-701, ADR-406). */
export type Subject = Readonly<{ kind: "organizer" | "event"; id: string; name: string }>;

const pathOf = ({ kind, id }: Subject, step: "suspend" | "reactivate"): string =>
  `/v1/admin/${kind}s/${id}/${step}`;

/** Suspends an organizer or one event, with a reason the organizer will read (Q-372). */
export function SuspendDialog({
  language,
  subject,
  close,
  done,
}: Readonly<{
  language: Language;
  subject: Subject;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const suspend = async (reason: string) => {
    const answer = await send({
      method: "POST",
      path: pathOf(subject, "suspend"),
      payload: { reason },
    });
    if (answer !== null) {
      done(t("suspend.done"));
    }
  };
  return (
    <ReasonDialog
      language={language}
      title={t("hq.suspend.title", { name: isolate(subject.name) })}
      body={t(`hq.suspend.${subject.kind}`)}
      info={infoTip(t, "hq.suspend.reader")}
      action={t(`suspend.${subject.kind}`)}
      danger
      busy={busy}
      cancel={close}
      send={(reason) => void suspend(reason)}
    />
  );
}

/** That it is suspended, since when and why, with the way back beside it. */
export function SuspendedNote({
  language,
  subject,
  suspension,
  done,
}: Readonly<{
  language: Language;
  subject: Subject;
  suspension: Suspension;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { send } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const reactivate = async () => {
    const answer = await send({
      method: "POST",
      path: pathOf(subject, "reactivate"),
      payload: {},
    });
    if (answer !== null) {
      done(t("suspend.reactivated"));
    }
  };
  return (
    <>
      <Notice tone="danger" as="div">
        <div className={styles.standing}>
          <p>
            {t("suspend.since", {
              time: clockOf(suspension.since, language),
              reason: isolate(suspension.reason),
            })}
          </p>
          <Button
            onClick={() =>
              ask({
                title: t("hq.reactivate.title", { name: isolate(subject.name) }),
                body: t("hq.reactivate.body"),
                confirmLabel: t("suspend.reactivate"),
                run: reactivate,
              })
            }
          >
            {t("suspend.reactivate")}
          </Button>
        </div>
      </Notice>
      {dialog}
    </>
  );
}
