"use client";

import { zoneLabel, type Language, type MessageKey } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Segments } from "#src/components/event/Choices.tsx";
import styles from "#src/components/event/event.module.css";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { KINDS } from "#src/lib/events.ts";
import type { Basics, Checked, Problems } from "#src/lib/new-event.ts";
import { useZones } from "#src/lib/use-zones.ts";
import { movedEnd, movedStart } from "#src/lib/wall-clock.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, FieldGroup, Input, Select } from "#src/ui/Field.tsx";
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

type TextKey = "nameAr" | "nameEn" | "venueAr" | "venueEn";

/** One text in one language, written in that language's direction. */
function TextIn({
  id,
  at,
  label,
  error,
  limit,
  basics,
  disabled,
  change,
  done,
}: Pick<BasicFieldsProps, "basics" | "disabled" | "change"> &
  Readonly<{
    id?: string;
    at: TextKey;
    label: string;
    error?: string | undefined;
    limit: number;
    done?: () => void;
  }>) {
  const arabic = at.endsWith("Ar");
  return (
    <Field label={label} error={error} {...(id === undefined ? {} : { id })}>
      <Input
        dir={arabic ? "rtl" : "ltr"}
        lang={arabic ? "ar" : "en"}
        autoComplete="off"
        maxLength={limit}
        value={basics[at]}
        disabled={disabled}
        onChange={(typed) => change({ [at]: typed.currentTarget.value })}
        onBlur={(blur) => {
          if (movedOn(blur)) {
            done?.();
          }
        }}
      />
    </Field>
  );
}

/** The ids of the name's fields, the dashboard's language first: a new event puts the focus there. */
export const NAME_ID = "event-name";
export const OTHER_NAME_ID = "event-name-other";

const ORDER = {
  ar: { names: ["nameAr", "nameEn"], venues: ["venueAr", "venueEn"] },
  en: { names: ["nameEn", "nameAr"], venues: ["venueEn", "venueAr"] },
} as const;

/** The name, in the dashboard's language and, with `both`, in the other one beside it. */
export function NameFields({
  language,
  basics,
  problems,
  disabled,
  change,
  left,
  both,
}: BasicFieldsProps & Readonly<{ both: boolean }>) {
  const t = useTranslator(language);
  const [mine, other] = ORDER[language].names;
  const field = (at: "nameAr" | "nameEn", first: boolean) => (
    <TextIn
      id={first ? NAME_ID : OTHER_NAME_ID}
      at={at}
      label={t(both ? `events.field.${at}` : "studio.new.name")}
      error={first && problems.name !== undefined ? t(problems.name) : undefined}
      limit={120}
      basics={basics}
      disabled={disabled}
      change={change}
      done={() => left("name")}
    />
  );
  return (
    <FieldGroup layout={both ? "columns" : "stack"}>
      {field(mine, true)}
      {both ? field(other, false) : null}
    </FieldGroup>
  );
}

/** Where it is, in the languages the name has. */
export function PlaceFields({
  language,
  basics,
  disabled,
  change,
  both,
}: BasicFieldsProps & Readonly<{ both: boolean }>) {
  const t = useTranslator(language);
  const [mine, other] = ORDER[language].venues;
  const field = (at: "venueAr" | "venueEn") => (
    <TextIn
      at={at}
      label={t(both ? `events.field.${at}` : "events.section.place")}
      limit={200}
      basics={basics}
      disabled={disabled}
      change={change}
    />
  );
  return (
    <FieldGroup layout={both ? "columns" : "stack"}>
      {field(mine)}
      {both ? field(other) : null}
    </FieldGroup>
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
