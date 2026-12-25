"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { allOf, type Needed } from "#src/components/organizer/Awaited.tsx";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { WhenFields } from "#src/components/run/WhenFields.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  blankBoost,
  boostBodyOf,
  boostDraftOf,
  boostProblems,
  refusedBoost,
  type Boost,
  type BoostDraft,
  type BoostField,
} from "#src/lib/boosts.ts";
import { FLASH_MAX_MINUTES } from "#src/lib/flash.ts";
import { textFor } from "#src/lib/quests.ts";
import { readQuestList, type QuestList } from "#src/lib/room.ts";
import { Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

const WRONG = {
  categoryId: "liveOps.chooseOne",
  startsAt: "liveOps.boostStartWrong",
  minutes: "liveOps.numberWrong",
} as const satisfies Record<BoostField, string>;

const NO_QUESTS: QuestList = { categories: [], focusQuestId: null };

const sameDraft = (one: BoostDraft, other: BoostDraft): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

const firstOf = ([first]: QuestList["categories"]): string => first?.id ?? "";

/** The form as it is typed, what is wrong with it, and what the server refused about it. */
function useBoostDraft(
  language: Language,
  boost: Boost | null,
  categories: QuestList["categories"],
) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const start = boost === null ? blankBoost(firstOf(categories)) : boostDraftOf(boost, zone);
  const [typed, change] = useState<BoostDraft | null>(null);
  const [refused, setRefused] = useState<readonly BoostField[]>([]);
  const [refusedOf, setRefusedOf] = useState<BoostDraft | null>(null);
  const checked = useChecked<BoostField>();
  const draft = typed ?? start;
  const again = refusedOf !== null && sameDraft(refusedOf, draft) ? refused : [];
  const wrong = [...boostProblems(draft, zone), ...again];
  const empty = (field: BoostField) =>
    field === "startsAt" ? draft.when.local === "" : draft.minutes.trim() === "";
  return {
    draft,
    zone,
    checked,
    change,
    ready: wrong.length === 0 ? boostBodyOf(draft, zone) : null,
    dirty: typed !== null && !sameDraft(typed, start),
    problem: (field: BoostField): string | undefined =>
      wrong.includes(field) && checked.says(field, empty(field))
        ? t(WRONG[field], { max: FLASH_MAX_MINUTES })
        : undefined,
    /** The server refused one of the fields: true when it is said under that field. */
    refuse: (body: unknown): boolean => {
      const fields = refusedBoost(body);
      setRefused(fields);
      setRefusedOf(draft);
      checked.send();
      return fields.length > 0;
    },
  };
}

/** The call that saves the form: a new boost, or a change of the one it was opened from. */
const callFor = (boost: Boost | null) =>
  boost === null
    ? ({ method: "POST", path: "/boosts" } as const)
    : ({ method: "PATCH", path: `/boosts/${boost.id}` } as const);

type BoostForm = ReturnType<typeof useBoostDraft>;

/** Which category, from when, and for how long. */
function BoostFields({
  language,
  form: { draft, zone, checked, change, problem },
  categories,
  busy,
}: Readonly<{
  language: Language;
  form: BoostForm;
  categories: QuestList["categories"];
  busy: boolean;
}>) {
  const t = useTranslator(language);
  const live = useEventInfo()?.facts?.statusNow === "live";
  return (
    <>
      <Field
        label={t("boosts.page.category")}
        info={infoTip(t, "boosts.page.intro")}
        error={problem("categoryId")}
      >
        <Select
          value={draft.categoryId}
          disabled={busy}
          onChange={(picked) => change({ ...draft, categoryId: picked.target.value })}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {textFor(category.name, language)}
            </option>
          ))}
        </Select>
      </Field>
      <WhenFields
        language={language}
        zone={zone}
        legend={t("liveOps.boostWhen")}
        field={t("boosts.page.startsAt")}
        info={infoTip(t, live ? "boosts.page.lockedNote" : "boosts.page.rehearsalNote")}
        when={draft.when}
        error={problem("startsAt")}
        disabled={busy}
        change={(when) => change({ ...draft, when })}
        leave={checked.leave("startsAt")}
      />
      <Field label={t("liveOps.boostMinutes")} error={problem("minutes")}>
        <Input
          type="number"
          inputMode="numeric"
          dir="ltr"
          min={1}
          max={FLASH_MAX_MINUTES}
          value={draft.minutes}
          disabled={busy}
          onBlur={checked.leave("minutes")}
          onChange={(typed) => change({ ...draft, minutes: typed.target.value })}
        />
      </Field>
    </>
  );
}

/**
 * Double points for one category (FR-252). A new one, or one that has not started yet. `before` stands over the form: what
 * runs already, where the page behind does not show it.
 */
export function DoubleDrawer({
  language,
  api,
  boost,
  before,
  needs,
  menu = [],
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** The one that is changed; null for a new one. */
  boost: Boost | null;
  before?: ReactNode;
  /** What `before` still waits for. */
  needs?: Needed;
  menu?: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const quests = useEventRead(`${api}/quests`, readQuestList, api);
  const { categories } = quests.state.kind === "ready" ? quests.state.value : NO_QUESTS;
  const form = useBoostDraft(language, boost, categories);
  const { checked, ready } = form;
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) =>
    form.refuse(body) ? null : undefined,
  );
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    const says = t("boosts.page.saved");
    if (ready === null || !(await decide({ ...callFor(boost), payload: ready }, says))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={boost === null ? t("boosts.page.title") : textFor(boost.category, language)}
      menu={menu}
      before={before}
      needs={needs === undefined ? quests : allOf(quests, needs)}
      action={t(boost === null ? "studio.empty.boosts.action" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <BoostFields language={language} form={form} categories={categories} busy={busy} />
    </FormDrawer>
  );
}
