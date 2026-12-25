"use client";

import { zoneLabel, type Language, type MessageKey } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Segments } from "#src/components/event/Choices.tsx";
import styles from "#src/components/event/event.module.css";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { KINDS } from "#src/lib/events.ts";
import type { Basics, Checked, Problems } from "#src/lib/new-event.ts";
import { useZones } from "#src/lib/use-zones.ts";
import { movedEnd, movedStart } from "#src/lib/wall-clock.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** What the fields of an event's basics are given, in a new event and on its Details page. */
export type BasicFieldsProps = Readonly<{
  language: Language;
  basics: Basics;
  problems: Problems;
  disabled: boolean;
  change: (patch: Partial<Basics>) => void;
  /** The person has moved on from this field: what is wrong with it can be said now. */
  left: (field: Checked) => void;
}>;

/** The id of the name's first field, the one in the dashboard's language: a new event puts the focus there. */
export const NAME_ID = "event-name";

/** The name in both languages; one of the two is enough. */
export function NameFields({
  language,
  basics: { nameAr, nameEn },
  problems: { name: problem },
  disabled,
  change,
  left,
}: BasicFieldsProps) {
  const t = useTranslator(language);
  return (
    <TwoLanguages
      language={language}
      id={NAME_ID}
      labels={{ ar: t("events.field.nameAr"), en: t("events.field.nameEn") }}
      texts={{ ar: nameAr, en: nameEn }}
      error={problem === undefined ? undefined : t(problem)}
      limit={120}
      disabled={disabled}
      change={(lang, text) => change(lang === "ar" ? { nameAr: text } : { nameEn: text })}
      leave={(blur) => {
        if (movedOn(blur)) {
          left("name");
        }
      }}
    />
  );
}

/** Where it is, in both languages; one of the two is enough. */
export function PlaceFields({
  language,
  basics: { venueAr, venueEn },
  disabled,
  change,
}: BasicFieldsProps) {
  const t = useTranslator(language);
  return (
    <TwoLanguages
      language={language}
      labels={{ ar: t("events.field.venueAr"), en: t("events.field.venueEn") }}
      texts={{ ar: venueAr, en: venueEn }}
      limit={200}
      disabled={disabled}
      change={(lang, text) => change(lang === "ar" ? { venueAr: text } : { venueEn: text })}
    />
  );
}

/** When it starts or ends. A new start takes the end along, so the evening keeps its length. */
export function TimeField({
  at,
  language,
  basics,
  problems,
  disabled,
  change,
  left,
}: BasicFieldsProps & Readonly<{ at: "startsAt" | "endsAt" }>) {
  const t = useTranslator(language);
  const problem = problems[at];
  const moved = at === "startsAt" ? movedStart : movedEnd;
  return (
    <Field label={t(`events.field.${at}`)} error={problem === undefined ? undefined : t(problem)}>
      <DateTimeInput
        language={language}
        value={basics[at]}
        disabled={disabled}
        onChange={(typed) => change(moved(basics, typed.currentTarget.value))}
        onBlur={(blur) => {
          if (movedOn(blur)) {
            left(at);
          }
        }}
      />
    </Field>
  );
}

/**
 * By which clock: a word on a button until someone needs another zone; pressed, it becomes the list, in the same place.
 * It is the list too when the server refuses the zone: its `problem` stands under it, and another one is chosen there.
 */
export function ZoneField({
  language,
  basics: { timezone },
  problem,
  disabled,
  change,
}: Pick<BasicFieldsProps, "language" | "basics" | "disabled" | "change"> &
  Readonly<{ problem?: MessageKey | undefined }>) {
  const t = useTranslator(language);
  const zones = useZones(timezone);
  const refused = problem !== undefined;
  const [open, setOpen] = useState(refused);
  const list = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (refused) {
      setOpen(true);
    }
  }, [refused]);
  useEffect(() => {
    if (open) {
      list.current?.focus();
    }
  }, [open]);
  if (!open) {
    return (
      <button
        type="button"
        className={styles.zone}
        disabled={disabled}
        aria-label={`${t("events.field.timezone")}: ${zoneLabel(timezone, language)}`}
        onClick={() => setOpen(true)}
      >
        <Icon name="globe" />
        {zoneLabel(timezone, language)}
      </button>
    );
  }
  return (
    <Field
      label={t("events.field.timezone")}
      error={problem === undefined ? undefined : t(problem)}
    >
      <Select
        ref={list}
        value={timezone}
        disabled={disabled}
        onChange={(chosen) => change({ timezone: chosen.currentTarget.value })}
      >
        {zones.map((one) => (
          <option key={one} value={one}>
            {`${one} (${zoneLabel(one, language)})`}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** In person, online or at a workplace. */
export function KindField({
  language,
  basics,
  disabled,
  change,
}: Pick<BasicFieldsProps, "language" | "basics" | "disabled" | "change">) {
  const t = useTranslator(language);
  return (
    <Segments
      legend={t("events.field.kind")}
      options={KINDS.map((value) => ({ value, label: t(`events.kind.${value}`) }))}
      value={basics.kind}
      disabled={disabled}
      change={(kind) => change({ kind })}
    />
  );
}
