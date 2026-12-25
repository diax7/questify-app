"use client";

import type { ReactNode } from "react";
import type { GoalPart } from "#src/components/community/goal-part.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { RewardKind, UnlockKind } from "#src/lib/community.ts";
import { openable, type StepDraft, type Thing } from "#src/lib/goal-form.ts";
import { textFor } from "#src/lib/quests.ts";
import { Field, Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

const SURPRISE_LIMIT = 280;
const KINDS: readonly RewardKind[] = ["points", "moment", "unlock", "nothing"];
const THINGS: readonly UnlockKind[] = ["quest", "category", "reward"];

type StepPart = GoalPart & Readonly<{ step: StepDraft }>;

/** What is locked until the step is reached: one of the event's quests, stages or rewards. */
function Opens({ language, form, busy, around, prizes, step }: StepPart) {
  const t = useTranslator(language);
  const field = `opens:${step.id}` as const;
  const choices = openable(form.draft, around, prizes, {
    stageName: ({ name }) => textFor(name, language),
    questName: ({ title }) => textFor(title, language),
  });
  return (
    <Field
      label={t("community.page.unlock.target")}
      info={infoTip(t, "community.page.unlock.note")}
      error={form.problem(field, step.opens === "")}
    >
      <Select
        value={step.opens}
        disabled={busy}
        onBlur={form.checked.leave(field)}
        onChange={({ target }) => form.setStep(step.id, { opens: target.value as Thing })}
      >
        <option value="">{t("layout.choose")}</option>
        {THINGS.filter((kind) => choices[kind].length > 0).map((kind) => (
          <optgroup key={kind} label={t(`community.page.unlock.${kind}`)}>
            {choices[kind].map(({ thing, name, taken }) => (
              <option key={thing} value={thing} disabled={taken}>
                {taken ? t("community.page.unlock.taken", { name }) : name}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </Field>
  );
}

/** What people at the venue read when the step is reached. It can be put better even while the goal runs. */
export function Surprise({ language, form, busy, step }: StepPart) {
  const t = useTranslator(language);
  const field = `moment:${step.id}` as const;
  return (
    <TwoLanguages
      language={language}
      labels={{ ar: t("community.page.momentAr"), en: t("community.page.momentEn") }}
      texts={{ ar: step.momentAr, en: step.momentEn }}
      error={form.problem(field, step.momentAr === "" && step.momentEn === "")}
      limit={SURPRISE_LIMIT}
      rows={2}
      disabled={busy}
      leave={form.checked.leave(field)}
      change={(lang, text) =>
        form.setStep(step.id, lang === "ar" ? { momentAr: text } : { momentEn: text })
      }
    />
  );
}

/** How many points a step pays. */
function Points({ language, form, busy, step }: StepPart) {
  const t = useTranslator(language);
  const field = `points:${step.id}` as const;
  return (
    <Field
      label={t("community.page.reward.points")}
      error={form.problem(field, Number.isNaN(step.points))}
    >
      <NumberBox
        value={step.points}
        disabled={busy}
        onBlur={form.checked.leave(field)}
        change={(points) => form.setStep(step.id, { points })}
      />
    </Field>
  );
}

/** What there is to say of each kind of reward. */
const DETAILS: Readonly<Record<RewardKind, (part: StepPart) => ReactNode>> = {
  points: Points,
  moment: Surprise,
  unlock: Opens,
  nothing: () => null,
};

/** What everybody gets once a step is reached: points, something at the venue, something that opens, or nothing. */
export function RewardFields({ legend, ...part }: StepPart & Readonly<{ legend: ReactNode }>) {
  const { language, form, busy, step } = part;
  const t = useTranslator(language);
  const Details = DETAILS[step.kind];
  return (
    <>
      <Segments
        legend={legend}
        options={KINDS.map((kind) => ({
          value: kind,
          label: t(`community.page.reward.${kind}`),
        }))}
        value={step.kind}
        disabled={busy}
        change={(kind) => form.setStep(step.id, { kind })}
      />
      <Details {...part} />
    </>
  );
}
