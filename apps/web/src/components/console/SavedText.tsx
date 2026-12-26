"use client";

import type { Language, MessageTemplateAdmin } from "@questify/shared";
import { useState } from "react";
import { Answer, type Read } from "#src/components/console/Answer.tsx";
import { PushText } from "#src/components/console/PushText.tsx";
import { useDocument } from "#src/components/console/use-document.ts";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  TEMPLATES_API,
  checkTemplate,
  isTemplateDirty,
  readSavedText,
  readTemplates,
  templateDraftOf,
} from "#src/lib/console-messaging.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { Drawer } from "#src/ui/Drawer.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

type Speaks = Readonly<{ language: Language }>;

type Rows = readonly MessageTemplateAdmin[];

const textOf = (key: string | undefined) => (rows: Rows) => rows.find((row) => row.key === key);

function TextForm({
  language,
  row,
  source,
  close,
  done,
  back,
}: Speaks &
  Readonly<{
    row: MessageTemplateAdmin;
    source: Source<Rows>;
    close: () => void;
    done: (last: PostResult | null) => void;
    /** Puts back what the last change replaced; left out when nothing was changed yet. */
    back: (() => void) | undefined;
  }>) {
  const t = translatorFor(language);
  const { draft, put } = useDraft(row, templateDraftOf);
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const checked = checkTemplate(row.key, draft);
  const problem = (field: string): string | undefined =>
    tried
      ? checked.problems
          .get(field)
          ?.map((code) => t(`console.messages.issue.${code}`))
          .join(" ")
      : undefined;
  return (
    <FormDrawer
      language={language}
      title={t("hq.push.saved")}
      menu={[back !== undefined && { label: t("hq.goBack"), icon: "undo" as const, select: back }]}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && isTemplateDirty(row, draft)}
      close={close}
      send={(form) => {
        setTried(true);
        if (!checked.ok) {
          focusFirst(form);
          return;
        }
        const { doc } = checked;
        const path = `${TEMPLATES_API}/${row.key}`;
        void save(async () =>
          (await unchanged(source, textOf(row.key))) === null
            ? null
            : [{ method: "PUT", path, payload: doc }],
        );
      }}
    >
      <PushText
        language={language}
        value={draft}
        problem={problem}
        busy={busy}
        change={(part) => put({ ...draft, ...part })}
      />
    </FormDrawer>
  );
}

/** The text a new push starts from (T-706, FR-1780), kept so nobody types the same words twice. */
export function SavedText({
  language,
  row,
  read,
  close,
}: Speaks &
  Readonly<{
    row: MessageTemplateAdmin | undefined;
    read: Read<Rows> & Readonly<{ refresh: () => Promise<void> }>;
    close: () => void;
  }>) {
  const source: Source<Rows> = {
    path: TEMPLATES_API,
    read: readTemplates,
    known: row === undefined ? [] : [row],
    renew: read.refresh,
  };
  const { taken, back } = useDocument(
    language,
    {
      ...source,
      api: `${TEMPLATES_API}/${row?.key ?? ""}`,
      holds: textOf(row?.key),
      saved: readSavedText,
    },
    read.reload,
  );
  if (row === undefined) {
    return (
      <Drawer language={language} title={translatorFor(language)("hq.push.saved")} close={close}>
        <Answer language={language} read={read} shape="form">
          {() => null}
        </Answer>
      </Drawer>
    );
  }
  return (
    <TextForm
      language={language}
      row={row}
      source={source}
      close={close}
      done={(last) => {
        close();
        taken(last);
      }}
      back={
        row.revertible
          ? () => {
              close();
              void back();
            }
          : undefined
      }
    />
  );
}
