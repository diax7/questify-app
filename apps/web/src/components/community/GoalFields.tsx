"use client";

import { formatNumber } from "@questify/shared";
import type { GoalPart } from "#src/components/community/goal-part.ts";
import { MilestoneList } from "#src/components/community/MilestoneList.tsx";
import { RewardFields, Surprise } from "#src/components/community/RewardFields.tsx";
import { Segments } from "#src/components/event/Choices.tsx";
import { FormCard } from "#src/components/organizer/FormCard.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { MEASURE_KEYS, type Measure } from "#src/lib/community.ts";
import { countable, paysPoints, stepsOf, type Choice, type Thing } from "#src/lib/goal-form.ts";
import { textFor } from "#src/lib/quests.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

const TITLE_LIMIT = 80;

const optionsOf = (choices: readonly Choice[]) =>
  choices.map(({ thing, name, taken }) => (
    <option key={thing} value={thing} disabled={taken}>
      {name}
    </option>
  ));

/** The quests that count: all of them, those of one stage, or a single one. */
function Counts({ language, form, busy, around }: GoalPart) {
  const t = useTranslator(language);
  const { stages, quests } = countable(around, {
    stageName: ({ name }) => textFor(name, language),
    questName: ({ title }) => textFor(title, language),
  });
  return (
    <Field label={t("community.page.scope")} error={form.problem("counts")}>
      <Select
        value={form.draft.counts}
        disabled={busy}
        onChange={({ target }) => form.set({ counts: target.value as Thing })}
      >
        <option value="">{t("community.page.scope.all")}</option>
        <optgroup label={t("community.page.scope.category")}>{optionsOf(stages)}</optgroup>
        <optgroup label={t("community.page.scope.quest")}>{optionsOf(quests)}</optgroup>
      </Select>
    </Field>
  );
}

const MEASURES: readonly Measure[] = ["points", "completions", "players"];

/** What everybody together collects, and how much of it. */
function Aim(part: GoalPart) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const { measure, goal } = form.draft;
  const field = `threshold:${goal.id}` as const;
  return (
    <>
      <Field label={t("community.page.measure")}>
        <Select
          value={measure}
          disabled={busy}
          onChange={({ target }) => form.set({ measure: target.value as Measure })}
        >
          {MEASURES.map((one) => (
            <option key={one} value={one}>
              {t(MEASURE_KEYS[one])}
            </option>
          ))}
        </Select>
      </Field>
      <FieldGroup layout="columns">
        {measure === "points" ? null : <Counts {...part} />}
        <Field
          label={t("community.page.target")}
          error={form.problem(field, Number.isNaN(goal.threshold))}
        >
          <NumberBox
            value={goal.threshold}
            disabled={busy}
            onBlur={form.checked.leave(field)}
            change={(threshold) => form.setStep(goal.id, { threshold })}
          />
        </Field>
      </FieldGroup>
    </>
  );
}

/** From when until when, in the event's own time. */
function Hours({ language, form, busy }: GoalPart) {
  const t = useTranslator(language);
  return (
    <FieldGroup layout="columns">
      {(["startsAt", "endsAt"] as const).map((field) => (
        <Field
          key={field}
          label={t(`community.page.${field}`)}
          error={form.problem(field, form.draft[field] === "")}
        >
          <DateTimeInput
            language={language}
            value={form.draft[field]}
            disabled={busy}
            onBlur={form.checked.leave(field)}
            onChange={({ target }) => form.set({ [field]: target.value })}
          />
        </Field>
      ))}
    </FieldGroup>
  );
}

/** Whether the points go to those who helped or to everybody. */
function PaidTo({ language, form, busy }: GoalPart) {
  const t = useTranslator(language);
  return (
    <Segments
      legend={t("community.page.paidTo")}
      options={(["contributors", "everyone"] as const).map((who) => ({
        value: who,
        label: t(`community.page.paidTo.${who}`),
      }))}
      value={form.draft.paidTo}
      disabled={busy}
      change={(paidTo) => form.set({ paidTo })}
    />
  );
}

/** Its name, as players read it. */
function Title({ language, form, busy }: GoalPart) {
  const t = useTranslator(language);
  const { titleAr, titleEn } = form.draft;
  return (
    <TwoLanguages
      language={language}
      labels={{ ar: t("community.page.titleAr"), en: t("community.page.titleEn") }}
      info={infoTip(t, "community.page.titleHint")}
      texts={{ ar: titleAr, en: titleEn }}
      error={form.problem("title", titleAr === "" && titleEn === "")}
      limit={TITLE_LIMIT}
      disabled={busy}
      leave={form.checked.leave("title")}
      change={(lang, text) => form.set(lang === "ar" ? { titleAr: text } : { titleEn: text })}
    />
  );
}

/** What can still be put better once people work on a goal: its name, and each surprise by the step that brings it. */
export function StartedFields(part: GoalPart) {
  const { language, form } = part;
  const t = useTranslator(language);
  const { milestones } = form.draft;
  return (
    <>
      <Title {...part} />
      {stepsOf(form.draft).map((step, at) =>
        step.kind !== "moment" ? null : (
          <FormCard
            key={step.id}
            title={
              at < milestones.length
                ? t("editors.goal.milestone", { number: formatNumber(at + 1, language) })
                : t("community.page.goalReward")
            }
            brief={formatNumber(step.threshold, language)}
            open
          >
            <Surprise {...part} step={step} />
          </FormCard>
        ),
      )}
    </>
  );
}

/**
 * One community goal: its name, what counts and how far, when it runs, and in the order of the way what it gives: at its
 * milestones, then at its end.
 */
export function GoalFields(part: GoalPart) {
  const t = useTranslator(part.language);
  const { draft } = part.form;
  return (
    <>
      <Title {...part} />
      <Aim {...part} />
      <Hours {...part} />
      <MilestoneList {...part} />
      <RewardFields {...part} step={draft.goal} legend={t("community.page.goalReward")} />
      {paysPoints(draft) ? <PaidTo {...part} /> : null}
    </>
  );
}
