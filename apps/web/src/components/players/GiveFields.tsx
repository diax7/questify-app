"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import type { FocusEvent } from "react";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { PersonPicker } from "#src/components/players/PersonPicker.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { REASON_MAX, readCaps } from "#src/lib/awards.ts";
import {
  GIVE_TO,
  givesPoints,
  readSessions,
  type GiveDraft,
  type GiveField,
  type GiveTo,
} from "#src/lib/give.ts";
import { textFor, type Bilingual, type QuestView } from "#src/lib/quests.ts";
import { Field, FieldGroup, Input, Radio, Select, Textarea } from "#src/ui/Field.tsx";
import { FileButton } from "#src/ui/FileButton.tsx";
import { infoTip } from "#src/ui/info.tsx";

export type GiveForm = Readonly<{
  language: Language;
  api: string;
  draft: GiveDraft;
  change: (draft: GiveDraft) => void;
  /** What is wrong with a field, once the form may say it. */
  problem: (field: GiveField) => string | undefined;
  /** A field's `onBlur`. */
  leave: (field: GiveField) => (blur: FocusEvent) => void;
  disabled: boolean;
  quests: readonly QuestView[];
}>;

const TO = {
  person: "liveOps.onePerson",
  list: "awards.bulkList",
  quest: "awards.bulkQuest",
  session: "awards.bulkSession",
} as const satisfies Record<GiveTo, MessageKey>;

/** One of the event's quests or sessions. Nothing is chosen until somebody chooses. */
function OneOf({
  form: { language, draft, change, problem, disabled },
  field,
  label,
  choices,
}: Readonly<{
  form: GiveForm;
  field: "finished" | "session" | "quest";
  label: MessageKey;
  choices: readonly Readonly<{ id: string; title: Bilingual; points?: number }>[];
}>) {
  const t = useTranslator(language);
  return (
    <Field
      label={t(label)}
      info={field === "session" ? infoTip(t, "awards.bulkSessionLate") : undefined}
      error={problem(field)}
    >
      <Select
        value={draft[field]}
        disabled={disabled}
        onChange={(picked) => change({ ...draft, [field]: picked.target.value })}
      >
        <option value="" disabled>
          {t("liveOps.choose")}
        </option>
        {choices.map(({ id, title, points }) => (
          <option key={id} value={id}>
            {points === undefined
              ? textFor(title, language)
              : `${textFor(title, language)} (${formatNumber(points, language)})`}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** The sessions are read only when they are asked for. */
function SessionField({ form }: Readonly<{ form: GiveForm }>) {
  const { state } = useEventRead(`${form.api}/sessions`, readSessions, form.api);
  return (
    <OneOf
      form={form}
      field="session"
      label="awards.bulkSessionPick"
      choices={state.kind === "ready" ? state.value : []}
    />
  );
}

/** Usernames or mobile numbers, typed, pasted or from a file. */
function ListField({ form }: Readonly<{ form: GiveForm }>) {
  const { language, draft, change, problem, leave, disabled } = form;
  const t = useTranslator(language);
  const read = async (file: File | undefined) => {
    if (file !== undefined) {
      change({ ...draft, lines: await file.text() });
    }
  };
  return (
    <FieldGroup>
      <Field label={t("awards.bulkLines")} error={problem("lines")}>
        <Textarea
          dir="auto"
          rows={5}
          value={draft.lines}
          disabled={disabled}
          onBlur={leave("lines")}
          onChange={(typed) => change({ ...draft, lines: typed.target.value })}
        />
      </Field>
      <FileButton
        language={language}
        label={t("awards.bulkFile")}
        accept=".csv,.txt,text/csv,text/plain"
        disabled={disabled}
        onChange={(picked) => void read(picked.target.files?.[0])}
      />
    </FieldGroup>
  );
}

/** Who gets it. `fixed` is a form that was opened from a person: it is about them and nobody else. */
export function WhoFields({ form, fixed }: Readonly<{ form: GiveForm; fixed: boolean }>) {
  const { language, api, draft, change, problem, disabled, quests } = form;
  const t = useTranslator(language);
  return (
    <>
      {fixed ? null : (
        <Field label={t("liveOps.bulkWho")}>
          <Select
            value={draft.to}
            disabled={disabled}
            onChange={(picked) => change({ ...draft, to: picked.target.value as GiveTo })}
          >
            {GIVE_TO.map((to) => (
              <option key={to} value={to}>
                {t(TO[to])}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {draft.to === "person" && !fixed ? (
        <PersonPicker
          language={language}
          api={api}
          person={draft.person}
          problem={problem("person")}
          disabled={disabled}
          pick={(person) => change({ ...draft, person })}
        />
      ) : null}
      {draft.to === "list" ? <ListField form={form} /> : null}
      {draft.to === "quest" ? (
        <OneOf form={form} field="finished" label="awards.quest" choices={quests} />
      ) : null}
      {draft.to === "session" ? <SessionField form={form} /> : null}
    </>
  );
}

/**
 * What an editor may give: to one person at once and in a day, to many each of them at once (their gift does not count
 * towards the day, FR-1712). The owner has no limit.
 */
function CapNote({
  language,
  api,
  many,
}: Readonly<{ language: Language; api: string; many: boolean }>) {
  const t = useTranslator(language);
  const { state } = useEventRead(`${api}/awards?limit=1`, readCaps, api);
  return state.kind === "ready"
    ? t(many ? "liveOps.capEach" : "awards.capNote", {
        each: formatNumber(state.value.each, language),
        day: formatNumber(state.value.day, language),
      })
    : null;
}

/** What they get: points, or for one person a quest as if they had finished it. */
export function WhatFields({ form, owner }: Readonly<{ form: GiveForm; owner: boolean }>) {
  const { language, api, draft, change, problem, leave, disabled, quests } = form;
  const t = useTranslator(language);
  return (
    <>
      {draft.to === "person" && quests.length > 0 ? (
        <FieldGroup legend={t("awards.what")} layout="choices" disabled={disabled}>
          {(["points", "quest"] as const).map((what) => (
            <Radio
              key={what}
              name="give-what"
              checked={draft.what === what}
              onChange={() => change({ ...draft, what })}
              label={t(what === "points" ? "awards.somePoints" : "awards.aQuest")}
            />
          ))}
        </FieldGroup>
      ) : null}
      {givesPoints(draft) ? (
        <Field
          label={t("awards.amount")}
          help={
            owner ? undefined : (
              <CapNote language={language} api={api} many={draft.to !== "person"} />
            )
          }
          error={problem("points")}
        >
          <Input
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            maxLength={7}
            value={draft.points}
            disabled={disabled}
            onBlur={leave("points")}
            onChange={(typed) => change({ ...draft, points: typed.target.value })}
          />
        </Field>
      ) : (
        <OneOf form={form} field="quest" label="awards.quest" choices={quests} />
      )}
      <Field
        label={t("liveOps.reason")}
        info={infoTip(t, "awards.reasonHelp")}
        error={problem("reason")}
      >
        <Textarea
          dir="auto"
          rows={2}
          maxLength={REASON_MAX}
          value={draft.reason}
          disabled={disabled}
          onBlur={leave("reason")}
          onChange={(typed) => change({ ...draft, reason: typed.target.value })}
        />
      </Field>
    </>
  );
}
