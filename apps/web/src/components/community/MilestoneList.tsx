"use client";

import { formatNumber } from "@questify/shared";
import { useState } from "react";
import type { GoalPart } from "#src/components/community/goal-part.ts";
import { RewardFields } from "#src/components/community/RewardFields.tsx";
import { FormCard } from "#src/components/organizer/FormCard.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { MAX_MILESTONES, newMilestone, type StepDraft } from "#src/lib/goal-form.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** One milestone: how far, and what it gives. */
function Milestone({
  step,
  at,
  open,
  ...part
}: GoalPart & Readonly<{ step: StepDraft; at: number; open: boolean }>) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const field = `threshold:${step.id}` as const;
  const typed = Number.isFinite(step.threshold) ? [formatNumber(step.threshold, language)] : [];
  return (
    <FormCard
      title={t("editors.goal.milestone", { number: formatNumber(at + 1, language) })}
      brief={[...typed, t(`community.page.reward.${step.kind}`)].join(" · ")}
      open={open}
      remove={{
        label: t("editors.goal.removeMilestone", { number: formatNumber(at + 1, language) }),
        disabled: busy,
        press: () =>
          form.set({ milestones: form.draft.milestones.filter(({ id }) => id !== step.id) }),
      }}
    >
      <Field
        label={t("editors.goal.milestoneAt")}
        error={form.problem(field, Number.isNaN(step.threshold))}
      >
        <NumberBox
          value={step.threshold}
          disabled={busy}
          onBlur={form.checked.leave(field)}
          change={(threshold) => form.setStep(step.id, { threshold })}
        />
      </Field>
      <RewardFields {...part} step={step} legend={t("editors.goal.gives")} />
    </FormCard>
  );
}

/** What is reached on the way to the goal, and one more while there may be. */
export function MilestoneList(part: GoalPart) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const { milestones } = form.draft;
  // Those that came with the goal are folded; one that is added stands open.
  const [came] = useState(() => new Set(milestones.map(({ id }) => id)));
  return (
    <>
      {milestones.map((step, at) => (
        <Milestone key={step.id} {...part} step={step} at={at} open={!came.has(step.id)} />
      ))}
      {milestones.length >= MAX_MILESTONES ? null : (
        <div>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => form.set({ milestones: [...milestones, newMilestone(form.draft)] })}
          >
            <Icon name="plus" />
            {t("community.page.addMilestone")}
          </Button>
        </div>
      )}
    </>
  );
}
