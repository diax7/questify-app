"use client";

import type { Language } from "@questify/shared";
import { useRef, useState, type ReactNode } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";

type Props = Readonly<{
  language: Language;
  title: string;
  /** What will happen, in one or two sentences: the one place where a sentence stays (FR-1032). */
  body: string;
  confirmLabel: string;
  /** The word of the way out, when "Cancel" would be read as the action itself. */
  cancelLabel?: string | undefined;
  /**
   * `danger` for what cannot be taken back (delete, ban, end, discard): the action is red and the focus starts on
   * Cancel, so a hurried Enter changes nothing.
   */
  tone?: "danger" | undefined;
  /** The label of an optional note field (at most 300 characters), or null for none. */
  noteLabel: string | null;
  busy: boolean;
  /** A refusal of the action, shown inside the dialog so assistive technology announces it where focus is. */
  problem?: string | undefined;
  cancel: () => void;
  confirm: (note: string) => void;
  /** Facts the choice needs, under the sentence: who, how many, which prizes. */
  children?: ReactNode;
}>;

/**
 * A confirmation for one team action: what happens, an optional note, Cancel and the action, in the shared modal
 * `Dialog` (focus on its heading, Escape cancels, the page behind it shut out).
 */
export function ConfirmDialog({
  language,
  title,
  body,
  confirmLabel,
  cancelLabel,
  tone,
  noteLabel,
  busy,
  problem,
  cancel,
  confirm,
  children,
}: Props) {
  const t = translatorFor(language);
  const [note, setNote] = useState("");
  const wayOut = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      titleId="confirm-title"
      describedById="confirm-body"
      title={title}
      busy={busy}
      cancel={cancel}
      first={tone === "danger" ? wayOut : undefined}
      actions={
        <>
          <Button ref={wayOut} variant="secondary" disabled={busy} onClick={cancel}>
            {cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            disabled={busy}
            aria-busy={busy}
            onClick={() => confirm(note.trim())}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p id="confirm-body">{body}</p>
      {children}
      {problem === undefined ? null : (
        <Notice tone="danger" role="alert">
          {problem}
        </Notice>
      )}
      {noteLabel === null ? null : (
        <Field label={noteLabel}>
          <Textarea
            dir="auto"
            maxLength={300}
            value={note}
            onChange={(changed) => setNote(changed.target.value)}
          />
        </Field>
      )}
    </Dialog>
  );
}
