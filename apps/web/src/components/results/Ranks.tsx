"use client";

import type { Language } from "@questify/shared";
import type { FocusEvent } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Field, FieldGroup, Input } from "#src/ui/Field.tsx";

type Places = Readonly<{ from: string; to: string }>;

/** Which places of the ranking something is for: the first and the last, and under them what is wrong with the two. */
export function Ranks({
  language,
  typed: { from, to },
  error,
  busy,
  leave,
  set,
}: Readonly<{
  language: Language;
  typed: Places;
  error: string | undefined;
  busy: boolean;
  leave: (blur: FocusEvent) => void;
  set: (change: Partial<Places>) => void;
}>) {
  const t = useTranslator(language);
  const box = { inputMode: "numeric", autoComplete: "off", disabled: busy } as const;
  return (
    <FieldGroup layout="columns">
      <Field label={t("prizes.from")} error={error}>
        <Input {...box} value={from} onChange={({ target }) => set({ from: target.value })} />
      </Field>
      <Field label={t("prizes.to")}>
        <Input
          {...box}
          value={to}
          aria-invalid={error !== undefined}
          onBlur={leave}
          onChange={({ target }) => set({ to: target.value })}
        />
      </Field>
    </FieldGroup>
  );
}
