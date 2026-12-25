"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import { ChoiceDialog } from "#src/components/quests/ChoiceDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { Field, FieldGroup, Radio, Select } from "#src/ui/Field.tsx";

/** What happens to the quests of a stage that goes: into another stage, or with it. */
type Fate = Readonly<{ quests: "move"; to: string } | { quests: "delete" }>;

/** Deleting a stage that holds quests asks what happens to them; nothing is chosen for the person. */
function FullStageDialog({
  language,
  stage,
  others,
  busy,
  cancel,
  confirm,
}: Readonly<{
  language: Language;
  stage: CategoryView;
  others: readonly CategoryView[];
  busy: boolean;
  cancel: () => void;
  confirm: (fate: Fate) => void;
}>) {
  const t = useTranslator(language);
  const [quests, setQuests] = useState<Fate["quests"] | null>(null);
  const [to, setTo] = useState(others[0]?.id ?? "");
  const fate: Fate | null = quests === "move" ? { quests, to } : quests && { quests };
  return (
    <ChoiceDialog
      language={language}
      title={t("quests.deleteCategoryTitle")}
      busy={busy}
      cancel={cancel}
      label={t("quests.deleteCategory")}
      danger
      confirm={fate === null ? undefined : () => confirm(fate)}
    >
      <FieldGroup
        legend={t("quests.deleteCategoryHolds", {
          name: textFor(stage.name, language),
          count: formatNumber(stage.quests.length, language),
        })}
        layout="choices"
      >
        <Radio
          label={t("quests.moveTo")}
          name="fate"
          checked={quests === "move"}
          onChange={() => setQuests("move")}
        />
        <Radio
          label={t("quests.deleteThem")}
          name="fate"
          checked={quests === "delete"}
          onChange={() => setQuests("delete")}
        />
      </FieldGroup>
      {quests === "move" ? (
        <Field label={t("quests.moveTo")}>
          <Select value={to} disabled={busy} onChange={({ target }) => setTo(target.value)}>
            {others.map(({ id, name }) => (
              <option key={id} value={id}>
                {textFor(name, language)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </ChoiceDialog>
  );
}

/** Deletes a stage once it was asked about; one with quests also asks where they go. `done` hears what to say after it. */
export function useStageRemoval({
  language,
  api,
  live,
  stages,
  done,
}: Readonly<{
  language: Language;
  api: string;
  live: boolean;
  stages: readonly CategoryView[];
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const [full, setFull] = useState<CategoryView | null>(null);
  const erase = async ({ id }: CategoryView, fate?: Fate): Promise<void> => {
    const payload = { ...fate, ...(live ? { confirm: true } : {}) };
    const gone = await send({ method: "DELETE", path: `/categories/${id}`, payload });
    setFull(null);
    if (gone !== null) {
      done(t("studio.toast.deleted"));
    }
  };
  const remove = (stage: CategoryView) => {
    if (stage.quests.length > 0) {
      setFull(stage);
      return;
    }
    ask({
      title: t("quests.deleteCategoryTitle"),
      body: t("quests.deleteCategoryBody", { name: textFor(stage.name, language) }),
      confirmLabel: t("quests.deleteCategory"),
      tone: "danger",
      run: () => erase(stage),
    });
  };
  const dialogs =
    full === null ? (
      dialog
    ) : (
      <FullStageDialog
        language={language}
        stage={full}
        others={stages.filter(({ id }) => id !== full.id)}
        busy={busy}
        cancel={() => setFull(null)}
        confirm={(fate) => void erase(full, fate)}
      />
    );
  return { remove, dialogs };
}
