"use client";

import { zoneLabel, type Language } from "@questify/shared";
import { useId, type FocusEvent, type ReactNode } from "react";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, FieldGroup, Radio } from "#src/ui/Field.tsx";

/** Now, or a clock time of the event: `local` is what a `datetime-local` field holds, in the event's zone. */
export type When = Readonly<{ later: boolean; local: string }>;

export const NOW: When = { later: false, local: "" };

/** When something of the event starts or goes out: now, or at a time on the event's own clock. */
export function WhenFields({
  language,
  zone,
  legend,
  field,
  info,
  notNow,
  when,
  error,
  disabled,
  change,
  leave,
}: Readonly<{
  language: Language;
  zone: string;
  /** What the choice is about: "When to send". */
  legend: string;
  /** The name of the time: "Send at". */
  field: string;
  info?: ReactNode;
  /** Why it cannot be now; then only a time can be chosen. */
  notNow?: string | undefined;
  when: When;
  /** What is wrong with the time. */
  error?: string | undefined;
  disabled: boolean;
  change: (when: When) => void;
  /** The field's `onBlur`. */
  leave: (blur: FocusEvent) => void;
}>) {
  const t = useTranslator(language);
  const name = useId();
  return (
    <>
      <FieldGroup legend={legend} info={info} layout="choices" disabled={disabled}>
        <Radio
          name={name}
          label={t("announcements.page.now")}
          help={notNow}
          disabled={notNow !== undefined}
          checked={!when.later}
          onChange={() => change({ ...when, later: false })}
        />
        <Radio
          name={name}
          label={t("announcements.page.later")}
          checked={when.later}
          onChange={() => change({ ...when, later: true })}
        />
      </FieldGroup>
      {when.later ? (
        <Field label={field} help={zoneLabel(zone, language)} error={error}>
          <DateTimeInput
            language={language}
            value={when.local}
            disabled={disabled}
            onBlur={leave}
            onChange={(typed) => change({ ...when, local: typed.target.value })}
          />
        </Field>
      ) : null}
    </>
  );
}
