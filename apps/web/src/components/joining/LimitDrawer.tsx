"use client";

import { formatNumber, joinOptionLabel, type Language } from "@questify/shared";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import type { JoinForm } from "#src/components/joining/RuleDrawers.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  entriesOf,
  groupsIn,
  hasValue,
  limitDraft,
  nameIn,
  pickField,
  pickKind,
  ruleBody,
  toggleValue,
  type AudienceDraft,
  type AudienceEntry,
  type AudienceKind,
  type AudienceView,
} from "#src/lib/audience.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Typed = Readonly<{ what: string; draft: AudienceDraft }>;

/** What is kept: a stage or a reward that everyone still sees. */
function What({
  language,
  entries,
  value,
  busy,
  choose,
}: Readonly<{
  language: Language;
  entries: readonly AudienceEntry[];
  value: string;
  busy: boolean;
  choose: (id: string) => void;
}>) {
  const t = useTranslator(language);
  return (
    <Field label={t("office.rewardOr")}>
      <Select value={value} disabled={busy} onChange={({ target }) => choose(target.value)}>
        {(["categories", "rewards"] as const satisfies readonly AudienceKind[]).map((kind) => {
          const some = entries.filter((entry) => entry.kind === kind);
          return some.length === 0 ? null : (
            <optgroup key={kind} label={t(`audience.${kind}`)}>
              {some.map(({ id, name }) => (
                <option key={id} value={id}>
                  {nameIn(name, language)}
                </option>
              ))}
            </optgroup>
          );
        })}
      </Select>
    </Field>
  );
}

type Group = Readonly<{
  language: Language;
  view: AudienceView;
  draft: AudienceDraft;
  busy: boolean;
  change: (draft: AudienceDraft) => void;
}>;

/** The question whose answers make the group, where there is more than one to choose from. */
function WhichQuestion({ language, view: { fields }, draft, busy, change }: Group) {
  const t = useTranslator(language);
  return draft.kind === "answer" && fields.length > 1 ? (
    <Field label={t("office.question")}>
      <Select
        value={draft.fieldId}
        disabled={busy}
        onChange={({ target }) => change(pickField(draft, target.value))}
      >
        {fields.map(({ id, label }) => (
          <option key={id} value={id}>
            {nameIn(label, language)}
          </option>
        ))}
      </Select>
    </Field>
  ) : null;
}

/** Everything one can pick for the group, under the name of its question or of the tags. */
function useChoices({ language, view, draft }: Pick<Group, "language" | "view" | "draft">) {
  const t = useTranslator(language);
  const field = view.fields.find(({ id }) => id === draft.fieldId);
  if (draft.kind === "answer" && field !== undefined) {
    return {
      legend: nameIn(field.label, language),
      options: field.options.map((option) => ({
        value: option.id,
        label: joinOptionLabel(option, language),
      })),
    };
  }
  return {
    legend: t("audience.kind.tag"),
    options: view.tags.map(({ tag, guests }) => ({
      value: tag,
      label: `${tag} (${formatNumber(guests, language)})`,
    })),
  };
}

/** Who sees it: people by what they answered when they joined, or by their tag on the guest list. */
function Who({
  aboutReward,
  wrong,
  ...group
}: Group & Readonly<{ aboutReward: boolean; wrong: boolean }>) {
  const { language, view, draft, busy, change } = group;
  const t = useTranslator(language);
  const { legend, options } = useChoices(group);
  return (
    <>
      <Segments
        legend={t("audience.who")}
        info={aboutReward ? infoTip(t, "audience.rewardHint") : undefined}
        options={groupsIn(view).map((value) => ({ value, label: t(`audience.kind.${value}`) }))}
        value={draft.kind === "answer" ? "answer" : "tag"}
        disabled={busy}
        change={(kind) => change(pickKind(draft, kind))}
      />
      <WhichQuestion {...group} />
      <Chips
        legend={legend}
        options={options}
        chosen={options.map(({ value }) => value).filter((value) => hasValue(draft, value))}
        error={wrong ? t("office.chooseGroup") : undefined}
        disabled={busy}
        change={(value) => change(toggleValue(draft, value))}
      />
    </>
  );
}

/** Nobody to keep anything for yet: the two ways to have a group. */
function NoGroups({
  language,
  close,
  addQuestion,
  addGuests,
}: Readonly<{
  language: Language;
  close: () => void;
  addQuestion: () => void;
  addGuests: () => void;
}>) {
  const t = useTranslator(language);
  return (
    <Drawer language={language} title={t("office.keepForGroup")} close={close}>
      <StateView
        art="guide-search"
        title={t("office.noGroups")}
        action={<Button onClick={addQuestion}>{t("office.addQuestion")}</Button>}
        second={<Button onClick={addGuests}>{t("studio.do.guests")}</Button>}
      />
    </Drawer>
  );
}

/**
 * Keeps a stage or a reward for one group (FR-1708, ADR-170): others neither see it nor can complete or reserve anything
 * of it. `entry` is the one that is kept already, null for a new choice among those everyone sees.
 */
export function LimitDrawer({
  language,
  api,
  view,
  entry,
  close,
  done,
  ...ways
}: Omit<JoinForm, "setup"> &
  Readonly<{
    view: AudienceView;
    entry: AudienceEntry | null;
    addQuestion: () => void;
    addGuests: () => void;
  }>) {
  const t = useTranslator(language);
  const entries = entriesOf(view);
  const free = entries.filter(({ audience }) => audience === null);
  const form = useTyped<Typed, "who">(
    () => ({
      what: (entry ?? free[0])?.id ?? "",
      draft: limitDraft(entry?.audience ?? null, view),
    }),
    ({ draft }) => (ruleBody(draft) === undefined ? ["who"] : []),
  );
  const { busy, taken, save } = useSteps(language, api, done);
  const { what, draft } = form.typed;
  const about = entry ?? entries.find(({ id }) => id === what);
  const steps = async (send: SendStep) => {
    const path = `/audience/${about?.kind}/${what}`;
    const answer = await send({ method: "PUT", path, payload: { ...ruleBody(draft) } });
    return answer === null ? null : t("studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  if (about === undefined || (entry === null && groupsIn(view).length === 0)) {
    return <NoGroups language={language} close={close} {...ways} />;
  }
  return (
    <FormDrawer
      language={language}
      title={entry === null ? t("office.keepForGroup") : nameIn(entry.name, language)}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      {entry === null ? (
        <What
          language={language}
          entries={free}
          value={what}
          busy={busy}
          choose={(id) => form.set({ what: id })}
        />
      ) : null}
      <Who
        language={language}
        view={view}
        draft={draft}
        aboutReward={about.kind === "rewards"}
        wrong={form.shows("who", true)}
        busy={busy}
        change={(next) => form.set({ draft: next })}
      />
    </FormDrawer>
  );
}
