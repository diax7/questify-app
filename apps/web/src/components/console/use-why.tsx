"use client";

import { PLAYER_NOTE_MAX, isUsableActionNote, type Language } from "@questify/shared";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { Field, Select, Textarea } from "#src/ui/Field.tsx";

export type Reason = Readonly<{ reasonCode: string; note: string }>;

/**
 * Why an admin acts: a reason from the action's own list, and a note. `take` gives both, or marks what is missing and
 * gives null.
 */
export function useWhy({
  language,
  reasons,
  noteLabel,
  busy,
}: Readonly<{
  language: Language;
  /** The codes of the list with their words. */
  reasons: readonly Readonly<{ code: string; label: string }>[];
  /** The note's name, which says who reads it. */
  noteLabel: string;
  busy: boolean;
}>): Readonly<{
  first: RefObject<HTMLSelectElement | null>;
  fields: ReactNode;
  take: () => Reason | null;
}> {
  const t = translatorFor(language);
  const [code, setCode] = useState("");
  const [typed, setTyped] = useState("");
  const [sent, setSent] = useState(false);
  const first = useRef<HTMLSelectElement>(null);
  // The API takes a note of one line.
  const note = typed.replace(/\s+/g, " ").trim();
  const usable = isUsableActionNote(note);
  const take = (): Reason | null => {
    setSent(true);
    return code !== "" && usable ? { reasonCode: code, note } : null;
  };
  const fields = (
    <>
      <Field
        label={t("console.player.reason")}
        error={sent && code === "" ? t("console.player.reason.choose") : undefined}
      >
        <Select
          ref={first}
          value={code}
          disabled={busy}
          onChange={(chosen) => setCode(chosen.target.value)}
        >
          <option value="">{t("console.player.reason.choose")}</option>
          {reasons.map((reason) => (
            <option key={reason.code} value={reason.code}>
              {reason.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={noteLabel} error={sent && !usable ? t("suspend.reasonHint") : undefined}>
        <Textarea
          dir="auto"
          rows={3}
          maxLength={PLAYER_NOTE_MAX}
          value={typed}
          readOnly={busy}
          onChange={(changed) => setTyped(changed.target.value)}
        />
      </Field>
    </>
  );
  return { first, fields, take };
}
