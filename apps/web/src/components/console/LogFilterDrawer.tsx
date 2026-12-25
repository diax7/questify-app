"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { daysInOrder, type LogFilters } from "#src/lib/console-log.ts";
import { ADMINS_API, readAdminAccounts } from "#src/lib/console-platform.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Checkbox, Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

/** The first day the API's log can be asked for. */
const EARLIEST = "2000-01-01";

/** Whose actions the log shows, from which day to which, and whether it also tells what they only looked at. */
export function LogFilterDrawer({
  language,
  filters,
  close,
  show,
}: Readonly<{
  language: Language;
  filters: LogFilters;
  close: () => void;
  show: (change: LogFilters) => void;
}>) {
  const t = translatorFor(language);
  const read = useConsoleRead(ADMINS_API, readAdminAccounts);
  const [draft, setDraft] = useState(filters);
  const [tried, setTried] = useState(false);
  const wrong = tried && !daysInOrder(draft);
  const change = (part: LogFilters) => setDraft({ ...draft, ...part });
  const day = (name: "from" | "to", error?: string) => (
    <Field label={t(`hq.log.${name}`)} error={error}>
      <DateTimeInput
        language={language}
        day
        min={EARLIEST}
        value={draft[name] ?? ""}
        onChange={({ target }) => change({ [name]: target.value || undefined })}
      />
    </Field>
  );
  return (
    <FormDrawer
      language={language}
      title={t("studio.list.filter")}
      action={t("hq.log.show")}
      busy={false}
      unsaved={false}
      close={close}
      send={(form) => {
        setTried(true);
        if (daysInOrder(draft)) {
          show(draft);
        } else {
          focusFirst(form);
        }
      }}
    >
      <Answer language={language} read={read} shape="form">
        {(admins) => (
          <Field label={t("hq.log.admin")}>
            <Select
              value={draft.admin ?? ""}
              onChange={({ target }) => change({ admin: target.value || undefined })}
            >
              <option value="">{t("hq.log.anyone")}</option>
              {admins.map(({ id, email }) => (
                <option key={id} value={id}>
                  {email}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </Answer>
      <FieldGroup layout="columns">
        {day("from")}
        {day("to", wrong ? t("console.questify.invalid.endsAt") : undefined)}
      </FieldGroup>
      <Checkbox
        label={t("hq.log.views")}
        checked={draft.views === "1"}
        onChange={({ target }) => change({ views: target.checked ? "1" : undefined })}
      />
    </FormDrawer>
  );
}
