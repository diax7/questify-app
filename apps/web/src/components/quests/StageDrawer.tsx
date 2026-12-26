"use client";

import type { Language } from "@questify/shared";
import { useRef, useState } from "react";
import { Fold } from "#src/components/event/Fold.tsx";
import { Segments } from "#src/components/event/Choices.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { NameBox } from "#src/components/organizer/NameBox.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { ItemSelect, type Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { isRecord } from "#src/lib/is-record.ts";
import {
  BLANK_STAGE,
  STAGE_WRONG,
  hasRules,
  refusedStage,
  stageChanges,
  stageProblems,
  stageTypedOf,
  type StageField,
  type StageTyped,
} from "#src/lib/quest-stage.ts";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Checkbox, Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** A new stage that is saved already while its rules were not: its id, and what it holds. */
type Made = Readonly<{ id: string; typed: StageTyped }>;

const NAME_LIMIT = 120;

/** The form of a stage as it is typed, and what is wrong with it; `stage` is null for a new one. */
function useStageForm(language: Language, stage: CategoryView | null) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const [start] = useState(() => (stage === null ? BLANK_STAGE : stageTypedOf(stage, zone)));
  const [typed, setTyped] = useState(start);
  const [made, setMade] = useState<Made | null>(null);
  const [refused, setRefused] = useState<Readonly<{ field: StageField; typed: StageTyped }>>();
  const checked = useChecked<StageField>();
  const before = made?.typed ?? start;
  // What the server refused stands until something in the form changes.
  const wrong = [...stageProblems(typed), ...(refused?.typed === typed ? [refused.field] : [])];
  return {
    typed,
    before,
    made,
    setMade,
    checked,
    right: stageProblems(typed).length === 0,
    dirty: Object.keys(stageChanges(typed, before)).length > 0,
    set: (change: Partial<StageTyped>) => setTyped((now) => ({ ...now, ...change })),
    problem: (field: StageField, empty = false): string | undefined =>
      wrong.includes(field) && checked.says(field, empty) ? t(STAGE_WRONG[field]) : undefined,
    refuse: (body: unknown): null | undefined => {
      const field = refusedStage(body);
      if (field === undefined) {
        return undefined;
      }
      setRefused({ field, typed });
      checked.send();
      return null;
    },
  };
}

type Part = Readonly<{ place: Place; form: ReturnType<typeof useStageForm>; busy: boolean }>;

/** When players can begin with it: at a time, or once they have finished another one. */
function Opening({
  place: { language },
  form: { typed, checked, set, problem },
  busy,
  others,
}: Part & Readonly<{ others: readonly CategoryView[] }>) {
  const t = useTranslator(language);
  return (
    <FieldGroup layout="columns">
      <Field label={t("editors.stage.opens")} error={problem("opensAt")}>
        <DateTimeInput
          language={language}
          value={typed.opensAt}
          disabled={busy}
          onBlur={checked.leave("opensAt")}
          onChange={({ target }) => set({ opensAt: target.value })}
        />
      </Field>
      <Field label={t("quests.field.unlockAfter")} error={problem("unlockAfter")}>
        <Select
          value={typed.unlockAfter}
          disabled={busy || others.length === 0}
          onChange={({ target }) => set({ unlockAfter: target.value })}
        >
          <option value="">{t("quests.field.unlockNone")}</option>
          {others.map(({ id, name }) => (
            <option key={id} value={id}>
              {textFor(name, language)}
            </option>
          ))}
        </Select>
      </Field>
    </FieldGroup>
  );
}

/** What finishing all of it gives, beside what each quest pays. */
function Bonus({ place, form: { typed, checked, set, problem }, busy }: Part) {
  const t = useTranslator(place.language);
  return (
    <FieldGroup layout="columns">
      <Field
        label={t("editors.stage.bonus")}
        info={infoTip(t, "quests.field.rulesHint")}
        error={problem("completionBonus")}
      >
        <NumberBox
          value={typed.completionBonus}
          disabled={busy}
          onBlur={checked.leave("completionBonus")}
          change={(completionBonus) => set({ completionBonus })}
        />
      </Field>
      <ItemSelect
        place={place}
        info="questItems.pickerCategory"
        value={typed.itemId}
        disabled={busy}
        change={(itemId) => set({ itemId })}
      />
    </FieldGroup>
  );
}

const REFRESH = [
  { value: "none", word: "quests.field.refreshNone" },
  { value: "daily", word: "quests.field.refreshDaily" },
  { value: "weekly", word: "quests.field.refreshWeekly" },
] as const;

/** How its quests are walked, and who sees it. */
function Rules({ others, ...part }: Part & Readonly<{ others: readonly CategoryView[] }>) {
  const {
    place: { language },
    form: { typed, set, problem },
    busy,
  } = part;
  const t = useTranslator(language);
  return (
    <>
      <Segments
        legend={t("editors.stage.order")}
        options={[
          { value: "any", label: t("quests.field.orderAny") },
          { value: "in_order", label: t("quests.category.inOrder") },
        ]}
        value={typed.orderMode}
        disabled={busy}
        change={(orderMode) => set({ orderMode })}
      />
      <Opening {...part} others={others} />
      <Bonus {...part} />
      <Field
        label={t("quests.field.refresh")}
        info={infoTip(t, "quests.field.refreshHint")}
        error={problem("refresh")}
      >
        <Select
          value={typed.refresh}
          disabled={busy}
          onChange={({ target }) => set({ refresh: target.value as StageTyped["refresh"] })}
        >
          {REFRESH.map(({ value, word }) => (
            <option key={value} value={value}>
              {t(word)}
            </option>
          ))}
        </Select>
      </Field>
      <Checkbox
        label={t("quests.field.hidden")}
        info={infoTip(t, "quests.field.hiddenHint")}
        checked={typed.hidden}
        disabled={busy}
        onChange={({ target }) => set({ hidden: target.checked })}
      />
    </>
  );
}

const madeStageId = (body: unknown): string | null => {
  const made = isRecord(body) ? body["category"] : undefined;
  return isRecord(made) && typeof made["id"] === "string" ? made["id"] : null;
};

type Sending = Readonly<{ stage: CategoryView | null; live: boolean; form: Part["form"] }>;

/** The stage that is changed: the saved one, or a new one that is made here with its name. Null when it was refused. */
async function stageMade(
  send: SendStep,
  { stage, form: { typed, before, made, setMade } }: Sending,
): Promise<Made | null> {
  const id = stage?.id ?? made?.id;
  if (id !== undefined) {
    return { id, typed: before };
  }
  const { nameAr, nameEn } = typed;
  const payload = { name: { ar: nameAr, en: nameEn } };
  const answer = await send({ method: "POST", path: "/categories", payload });
  const given = answer === null ? null : madeStageId(answer.body);
  if (given === null) {
    return null;
  }
  const now = { id: given, typed: { ...BLANK_STAGE, nameAr, nameEn } };
  setMade(now);
  return now;
}

/** A new stage is made first and its rules follow, because the server takes them of a stage that is there already. */
async function sendStage(send: SendStep, sending: Sending): Promise<boolean> {
  const now = await stageMade(send, sending);
  if (now === null) {
    return false;
  }
  const changes = stageChanges(sending.form.typed, now.typed);
  if (Object.keys(changes).length === 0) {
    return true;
  }
  const payload = sending.live ? { ...changes, confirm: true } : changes;
  return (await send({ method: "PATCH", path: `/categories/${now.id}`, payload })) !== null;
}

/** One stage of the trail, new or saved: its name, and folded away its rules (T-304, T-304c, FR-231 to FR-237). */
export function StageDrawer({
  stage,
  stages,
  live,
  menu = [],
  close,
  done,
  ...place
}: Place &
  Readonly<{
    /** Null for a new one. */
    stage: CategoryView | null;
    /** Every stage of the event. */
    stages: readonly CategoryView[];
    /** People play already: what is saved is what they see. */
    live: boolean;
    menu?: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>) {
  const { language } = place;
  const t = useTranslator(language);
  const form = useStageForm(language, stage);
  const { typed, checked, set, problem } = form;
  const { busy, taken, save } = useSteps(language, eventApi(place), done, form.refuse);
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    const steps = async (step: SendStep) =>
      (await sendStage(step, { stage, live, form })) ? t("studio.toast.saved") : null;
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const part = { place, form, busy };
  // Somebody who adds a stage starts with its name.
  const name = useRef<HTMLElement>(null);
  return (
    <FormDrawer
      language={language}
      title={stage === null ? t("quests.addCategory") : textFor(stage.name, language)}
      menu={menu}
      action={t(
        stage === null
          ? "quests.addCategory"
          : live
            ? "studio.save.forPlayers"
            : "studio.save.save",
      )}
      busy={busy}
      unsaved={form.dirty && !taken}
      first={stage === null ? name : undefined}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <NameBox first={name}>
        <TwoLanguages
          language={language}
          labels={{ ar: t("editors.nameAr"), en: t("editors.nameEn") }}
          texts={{ ar: typed.nameAr, en: typed.nameEn }}
          error={problem("name", typed.nameAr === "" && typed.nameEn === "")}
          limit={NAME_LIMIT}
          disabled={busy}
          leave={checked.leave("name")}
          change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
        />
      </NameBox>
      <Fold title={t("editors.quest.more")} open={hasRules(form.before)}>
        <Rules {...part} others={stages.filter(({ id }) => id !== stage?.id)} />
      </Fold>
    </FormDrawer>
  );
}
