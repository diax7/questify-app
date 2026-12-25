"use client";

import type { Language, MessageTemplateAdmin } from "@questify/shared";
import { useState } from "react";
import { Answer, type Read } from "#src/components/console/Answer.tsx";
import { PushText } from "#src/components/console/PushText.tsx";
import { useDocument } from "#src/components/console/use-document.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  TEMPLATES_API,
  checkTemplate,
  isTemplateDirty,
  templateDraftOf,
} from "#src/lib/console-messaging.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Drawer } from "#src/ui/Drawer.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

type Speaks = Readonly<{ language: Language }>;

function TextForm({
  language,
  row,
  close,
  done,
  back,
}: Speaks &
  Readonly<{
    row: MessageTemplateAdmin;
    close: () => void;
    done: () => void;
    /** Puts back what the last change replaced; left out when nothing was changed yet. */
    back: (() => void) | undefined;
  }>) {
  const t = translatorFor(language);
  const [draft, setDraft] = useState(() => templateDraftOf(row));
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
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
        if (checked.ok) {
          const path = `${TEMPLATES_API}/${row.key}`;
          void save([{ method: "PUT", path, payload: checked.doc }]);
        } else {
          focusFirst(form);
        }
      }}
    >
      <PushText
        language={language}
        value={draft}
        problem={problem}
        busy={busy}
        change={(part) => setDraft({ ...draft, ...part })}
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
    read: Read<readonly MessageTemplateAdmin[]>;
    close: () => void;
  }>) {
  const { taken, back } = useDocument(language, `${TEMPLATES_API}/${row?.key ?? ""}`, read.reload);
  if (row === undefined) {
    return (
      <Drawer language={language} title={translatorFor(language)("hq.push.saved")} close={close}>
        <Answer language={language} read={read} shape="form">
          {() => null}
        </Answer>
      </Drawer>
    );
  }
  const and = (then: () => void) => () => {
    close();
    then();
  };
  return (
    <TextForm
      language={language}
      row={row}
      close={close}
      done={and(taken)}
      back={row.revertible ? and(() => void back()) : undefined}
    />
  );
}
