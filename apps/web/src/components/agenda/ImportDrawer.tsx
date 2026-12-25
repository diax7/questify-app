"use client";

import { SESSION_LIMITS, formatNumber, type Language, type SessionImport } from "@questify/shared";
import { useMemo, useState } from "react";
import styles from "#src/components/agenda/agenda.module.css";
import type { Agenda } from "#src/components/agenda/use-agenda.ts";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { downloadText } from "#src/lib/download-text.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { readRows } from "#src/lib/session-import.ts";
import { sessionIssueKey, sessionTemplateCsv } from "#src/lib/sessions.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";
import { FileButton } from "#src/ui/FileButton.tsx";
import { infoTip } from "#src/ui/info.tsx";

/** A file past this size is not read: 500 rows of sessions come to a fraction of it. */
const MOST_BYTES = 1_000_000;
/** Rows that are named one by one; the others are counted, so a wrong file cannot fill the drawer. */
const NAMED = 10;

/** What could not be read, row by row with its reason, and what was left out. */
function Unread({
  language,
  read: { failed, skipped },
}: Readonly<{ language: Language; read: SessionImport }>) {
  const t = useTranslator(language);
  const number = (count: number) => formatNumber(count, language);
  const more = failed.length - NAMED;
  return (
    <>
      {failed.length === 0 ? null : (
        <DrawerPart title={t("program.agenda.unread", { count: number(failed.length) })}>
          <ul className={styles.unread}>
            {failed.slice(0, NAMED).map(({ line, issue }) => (
              <li key={line}>
                {t("sessions.page.importFailedRow", {
                  line: number(line),
                  reason: t(sessionIssueKey(issue)),
                })}
              </li>
            ))}
            {more > 0 ? (
              <li>{t("sessions.page.importMoreFailed", { count: number(more) })}</li>
            ) : null}
          </ul>
        </DrawerPart>
      )}
      {skipped === 0 ? null : (
        <Notice tone="warning">
          {t("sessions.page.importSkipped", {
            limit: number(SESSION_LIMITS.importRows),
            count: number(skipped),
          })}
        </Notice>
      )}
    </>
  );
}

const createdIn = (answer: unknown): number =>
  isRecord(answer) && typeof answer["created"] === "number" ? answer["created"] : 0;

/**
 * Many sessions at once: rows pasted out of a spreadsheet, or a file whose rows then stand in the same box to be put
 * right. What cannot be read is named line by line, and the rest goes in together or not at all.
 */
export function ImportDrawer({
  language,
  agenda: { api, clock },
  close,
  done,
}: Readonly<{
  language: Language;
  agenda: Agenda;
  close: () => void;
  /** Hears when the first of them starts, so the page can show that day. */
  done: (says: string, startsAt: string) => void;
}>) {
  const t = useTranslator(language);
  const number = (count: number) => formatNumber(count, language);
  const [text, setText] = useState("");
  const [tooBig, setTooBig] = useState(false);
  const read = useMemo(() => readRows(text, clock), [text, clock]);
  const rows = read?.rows ?? [];
  const first = rows.map(({ startsAt }) => startsAt).toSorted()[0] ?? clock.startsAt;
  const { busy, taken, decide } = useDecision(language, api, (says) => done(says, first));
  const take = async (file: File | undefined) => {
    const big = file !== undefined && file.size > MOST_BYTES;
    setTooBig(big);
    if (file !== undefined && !big) {
      setText(await file.text());
    }
  };
  const send = () =>
    void decide({ method: "POST", path: "/sessions/import", payload: { rows } }, (answer) =>
      t("sessions.page.importDone", { count: number(createdIn(answer)) }),
    );
  return (
    <FormDrawer
      language={language}
      title={t("program.agenda.paste")}
      action={
        rows.length === 0
          ? undefined
          : t("sessions.page.importSend", { count: number(rows.length) })
      }
      busy={busy}
      unsaved={text.trim() !== "" && !taken}
      close={close}
      send={send}
    >
      <Field
        label={t("program.agenda.rows")}
        info={infoTip(t, "sessions.page.importInfo")}
        error={
          tooBig
            ? t("sessions.page.importTooBig", { size: number(MOST_BYTES / 1_000_000) })
            : undefined
        }
      >
        <Textarea
          rows={10}
          dir="ltr"
          wrap="off"
          spellCheck={false}
          value={text}
          disabled={busy}
          onChange={({ target }) => {
            setTooBig(false);
            setText(target.value);
          }}
        />
      </Field>
      <div className={styles.rows}>
        <FileButton
          language={language}
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          disabled={busy}
          aria-label={t("sessions.page.importFile")}
          onChange={({ target }) => void take(target.files?.[0])}
        />
        <Button onClick={() => downloadText("sessions-template.csv", sessionTemplateCsv())}>
          {t("sessions.page.template")}
        </Button>
      </div>
      <div role="status">{read === null ? null : <Unread language={language} read={read} />}</div>
    </FormDrawer>
  );
}
