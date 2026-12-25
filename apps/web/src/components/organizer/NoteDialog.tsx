"use client";

import type { Language } from "@questify/shared";
import { useId, useRef, useState, type ReactNode } from "react";
import styles from "#src/components/organizer/page-part.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";

/** Words people mostly send: one press puts them into the field, where they can still be changed; another takes them out. */
function Usual({
  label,
  words,
  note,
  busy,
  put,
}: Readonly<{
  label: string;
  words: readonly string[];
  note: string;
  busy: boolean;
  put: (words: string) => void;
}>) {
  return words.length === 0 ? null : (
    <div role="group" aria-label={label} className={styles.usual}>
      {words.map((one) => (
        <Button
          key={one}
          size="sm"
          disabled={busy}
          aria-pressed={note === one}
          onClick={() => put(note === one ? "" : one)}
        >
          {one}
        </Button>
      ))}
    </div>
  );
}

/** Cancel, and the one button that runs the action. */
function Answers({
  language,
  action,
  danger,
  busy,
  cancel,
  press,
}: Readonly<{
  language: Language;
  action: string;
  danger: boolean;
  busy: boolean;
  cancel: () => void;
  press: () => void;
}>) {
  const t = useTranslator(language);
  return (
    <>
      <Button disabled={busy} onClick={cancel}>
        {t("common.cancel")}
      </Button>
      <Button
        variant={danger ? "danger" : "primary"}
        disabled={busy}
        aria-busy={busy}
        onClick={press}
      >
        {action}
      </Button>
    </>
  );
}

const NONE: readonly string[] = [];

/**
 * A question that needs a few words before its action runs: why an answer is rejected, what was tried. It is the asking
 * itself, so nothing happens until its own button is pressed. The button is never grey for a missing text: pressing it
 * says what is missing, under the field. With `usual` words to press, no keyboard comes up before somebody asks for it.
 */
export function NoteDialog({
  language,
  title,
  body,
  label,
  info,
  missing,
  max,
  action,
  danger = false,
  usual = NONE,
  busy,
  cancel,
  send,
}: Readonly<{
  language: Language;
  title: string;
  /** What will happen, when the title does not say it all. */
  body?: string | undefined;
  label: string;
  /** The `?` beside the label: who reads the words. */
  info?: ReactNode;
  /** What is said under the field when it was left empty. */
  missing: string;
  /** The most characters the API takes. */
  max: number;
  /** The word on the button. */
  action: string;
  /** The action takes something away. */
  danger?: boolean;
  /** Words people mostly send, each a small button over the field. */
  usual?: readonly string[];
  busy: boolean;
  cancel: () => void;
  send: (note: string) => void;
}>) {
  const [note, setNote] = useState("");
  const [empty, setEmpty] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const bodyId = useId();
  const write = (words: string) => {
    setNote(words);
    setEmpty(false);
  };
  const press = () => {
    const words = note.trim();
    if (words === "") {
      setEmpty(true);
      field.current?.focus();
      return;
    }
    send(words);
  };
  return (
    <Dialog
      title={title}
      role={danger ? "alertdialog" : "dialog"}
      {...(body === undefined ? {} : { describedById: bodyId })}
      busy={busy}
      cancel={cancel}
      first={usual.length === 0 ? field : undefined}
      actions={<Answers {...{ language, action, danger, busy, cancel, press }} />}
    >
      {body === undefined ? null : <p id={bodyId}>{body}</p>}
      <Field label={label} info={info} error={empty ? missing : undefined}>
        <Usual label={label} words={usual} note={note} busy={busy} put={write} />
        <Textarea
          ref={field}
          dir="auto"
          rows={3}
          maxLength={max}
          value={note}
          readOnly={busy}
          onChange={(typed) => write(typed.target.value)}
        />
      </Field>
    </Dialog>
  );
}
