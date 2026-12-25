"use client";

import { formatNumber, type Language, type TuningRow } from "@questify/shared";
import { useState } from "react";
import { useSaving } from "#src/components/console/use-saving.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { nameKeyOf, numberFor, tuningPath } from "#src/lib/console-switches.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

function nameOf({ key }: TuningRow, language: Language): string {
  const known = nameKeyOf("number", key);
  return known === undefined ? key : translatorFor(language)(known);
}

/** One number with the range it may have; its menu brings back the one the app ships with. */
function NumberDrawer({
  language,
  row,
  close,
  done,
}: Readonly<{ language: Language; row: TuningRow; close: () => void; done: () => void }>) {
  const t = translatorFor(language);
  const [text, setText] = useState(String(row.value));
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const path = tuningPath(row.key);
  const value = numberFor(row, text);
  const count = (of: number) => formatNumber(of, language);
  const range = { min: count(row.min), max: count(row.max) };
  return (
    <FormDrawer
      language={language}
      title={nameOf(row, language)}
      menu={[
        row.changed && {
          label: t("hq.settings.original", { value: count(row.default) }),
          icon: "undo",
          select: () => void save([{ method: "DELETE", path }]),
        },
      ]}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && text.trim() !== String(row.value)}
      close={close}
      send={(form) => {
        setTried(true);
        if (value === undefined) {
          focusFirst(form);
        } else {
          void save([{ method: "PUT", path, payload: { value } }]);
        }
      }}
    >
      <Field
        label={t("hq.settings.number", range)}
        error={tried && value === undefined ? t("hq.settings.range", range) : undefined}
      >
        <Input
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          maxLength={9}
          value={text}
          readOnly={busy}
          onChange={(typed) => setText(typed.target.value)}
        />
      </Field>
    </FormDrawer>
  );
}

/** The numbers the app and the server read (T-703, FR-1770); a row opens one. */
export function TuningNumbers({
  language,
  rows,
  reload,
}: Readonly<{ language: Language; rows: readonly TuningRow[]; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { editing, editHref, close } = useDrawerAddress();
  const { saved } = useToast();
  const opened = rows.find(({ key }) => key === editing);
  return (
    <>
      <List label={t("console.switches.tab.numbers")}>
        {rows.map((row) => (
          <ListRow
            key={row.key}
            language={language}
            title={nameOf(row, language)}
            href={editHref(row.key)}
            state={
              row.changed ? <Badge tone="info">{t("console.catalog.changed")}</Badge> : undefined
            }
            figure={<strong>{formatNumber(row.value, language)}</strong>}
            current={row.key === editing}
          />
        ))}
      </List>
      {opened === undefined ? null : (
        <NumberDrawer
          key={opened.key}
          language={language}
          row={opened}
          close={close}
          done={() => {
            close();
            saved();
            void reload();
          }}
        />
      )}
    </>
  );
}
