"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { isFinalAnswer, useRequestKey } from "#src/lib/use-request-key.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** Where a form is saved, how the answer is read, and what the API's refusal means to the form. */
type SaveTo<Saved, Refused extends object> = Readonly<{
  method: "PATCH" | "PUT";
  path: string;
  read: (body: unknown) => Saved | undefined;
  /** What a refusal says about fields of the form; undefined when it is about none of them. */
  refusedIn: (body: unknown) => Refused | undefined;
  keep: (saved: Saved) => void;
  /** It has moved on meanwhile (409): read it again. What was typed stays. */
  again: () => Promise<void>;
}>;

/**
 * A form's save: what is on its way, when the last one arrived, and what the API refused, under the field it is about.
 * The same press after a dropped answer is the same request.
 */
export function useFormSave<Saved, Refused extends object>(
  language: Language,
  { method, path, read, refusedIn, keep, again }: SaveTo<Saved, Refused>,
) {
  const { saved: said } = useToast();
  const refuse = useRefusal(language);
  const keys = useRequestKey();
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const pressed = useFocusBack(saving);
  const save = async (form: HTMLFormElement, body: object): Promise<void> => {
    pressed();
    setSaving(true);
    const result = await requestJson(method, path, body, {
      "idempotency-key": keys.keyFor(JSON.stringify(body)),
    });
    if (isFinalAnswer(result)) {
      keys.forget();
    }
    setSaving(false);
    const saved = result.ok ? read(result.body) : undefined;
    if (saved !== undefined) {
      keep(saved);
      setSavedAt(new Date());
      said();
      return;
    }
    const fields = refusedIn(result.body);
    if (fields !== undefined) {
      setRefused(fields);
      focusFirst(form);
      return;
    }
    refuse(result);
    if (result.status === 409) {
      await again();
    }
  };
  return { saving, savedAt, refused, forget: () => setRefused(null), save };
}
