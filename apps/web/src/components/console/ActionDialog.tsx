"use client";

import type { Language } from "@questify/shared";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Field, Form, Textarea } from "#src/ui/Field.tsx";

/** The shortest and the longest reason the API takes, once trimmed. */
const REASON = { min: 10, max: 300 } as const;

/** What every action of an admin says and does. */
type Asked = Readonly<{
  language: Language;
  title: string;
  /** What happens, in one sentence. */
  body?: string | undefined;
  /** An `InfoTip` right after the sentence, for a rule the admin has to know. */
  rule?: ReactNode;
  /** The word on the button. */
  action: string;
  /** It takes something away from somebody. */
  danger?: boolean;
  busy: boolean;
  cancel: () => void;
}>;

/**
 * One thing an admin does to somebody: the sentence that says what happens, the fields it needs, and its button. It is
 * the asking itself, so nothing asks a second time. The button is never grey for what is missing: pressing it says so,
 * under the field.
 */
export function ActionDialog({
  language,
  title,
  body,
  rule,
  action,
  danger = false,
  busy,
  held = false,
  first,
  cancel,
  send,
  children,
}: Asked &
  Readonly<{
    /** What the action needs to know first is not there (yet): only its button is off, Cancel and Escape are not. */
    held?: boolean;
    /** The field that has the focus when it opens. */
    first?: RefObject<HTMLElement | null>;
    /** Hears the form, so that what is wrong in it can take the focus. */
    send: (form: HTMLFormElement) => void;
    children: ReactNode;
  }>) {
  const id = useId();
  return (
    <Dialog
      title={title}
      role={danger ? "alertdialog" : "dialog"}
      {...(body === undefined ? {} : { describedById: `${id}-body` })}
      busy={busy}
      cancel={cancel}
      first={first}
      actions={
        <>
          <Button disabled={busy} onClick={cancel}>
            {translatorFor(language)("common.cancel")}
          </Button>
          <Button
            type="submit"
            form={id}
            variant={danger ? "danger" : "primary"}
            disabled={busy || held}
            aria-busy={busy}
          >
            {action}
          </Button>
        </>
      }
    >
      {body === undefined ? null : (
        <p>
          <span id={`${id}-body`}>{body}</span> {rule}
        </p>
      )}
      <Form
        id={id}
        noValidate
        onSubmit={(sent) => {
          sent.preventDefault();
          if (!busy && !held) {
            send(sent.currentTarget);
          }
        }}
      >
        {children}
      </Form>
    </Dialog>
  );
}

/**
 * The reason an admin gives, kept beside the action in the Admin log. `take` gives the words, or says under the field
 * that they are too short and gives null.
 */
export function useReason({
  language,
  label,
  info,
  busy,
}: Readonly<{
  language: Language;
  /** "Reason" when left out. */
  label?: string;
  /** Who else reads it (`InfoTip`). */
  info?: ReactNode;
  busy: boolean;
}>): Readonly<{
  field: ReactNode;
  ref: RefObject<HTMLTextAreaElement | null>;
  take: () => string | null;
}> {
  const t = translatorFor(language);
  const [reason, setReason] = useState("");
  const [short, setShort] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const take = () => {
    // A line break is refused by the API, so a reason written on several lines is sent as one.
    const words = reason.replace(/\s+/g, " ").trim();
    if (words.length >= REASON.min) {
      return words;
    }
    setShort(true);
    ref.current?.focus();
    return null;
  };
  const field = (
    <Field
      label={label ?? t("console.player.reason")}
      info={info}
      error={short ? t("suspend.reasonHint") : undefined}
    >
      <Textarea
        ref={ref}
        dir="auto"
        rows={3}
        maxLength={REASON.max}
        value={reason}
        readOnly={busy}
        onChange={(typed) => {
          setReason(typed.target.value);
          setShort(false);
        }}
      />
    </Field>
  );
  return { field, ref, take };
}

/** An action that needs nothing but its reason. */
export function ReasonDialog({
  label,
  info,
  send,
  ...asked
}: Asked & Readonly<{ label?: string; info?: ReactNode; send: (reason: string) => void }>) {
  const { language, busy } = asked;
  const reason = useReason({ language, busy, info, ...(label === undefined ? {} : { label }) });
  return (
    <ActionDialog
      {...asked}
      first={reason.ref}
      send={() => {
        const words = reason.take();
        if (words !== null) {
          send(words);
        }
      }}
    >
      {reason.field}
    </ActionDialog>
  );
}
