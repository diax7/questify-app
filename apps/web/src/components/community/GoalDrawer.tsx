"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useState } from "react";
import { GoalFields, StartedFields } from "#src/components/community/GoalFields.tsx";
import { GoalPhone } from "#src/components/community/GoalPhone.tsx";
import { GoalState } from "#src/components/community/GoalState.tsx";
import type { GoalPart } from "#src/components/community/goal-part.ts";
import { useGoalForm, type GoalForm } from "#src/components/community/use-goal-form.ts";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Goal } from "#src/lib/community.ts";
import { goalBodyOf, startedBodyOf, type GoalAround } from "#src/lib/goal-form.ts";
import type { GoalStart } from "#src/lib/goal-open.ts";
import { textFor } from "#src/lib/quests.ts";
import { infoTip } from "#src/ui/info.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** Sends the form once everything in it is right; otherwise what is wrong takes the focus. */
function useGoalSaving({
  place,
  form,
  goal,
  around,
  done,
}: Readonly<{
  place: Place;
  form: GoalForm;
  goal: Goal | null;
  around: GoalAround;
  done: (says: string) => void;
}>) {
  const t = useTranslator(place.language);
  const { draft, checked, right, started, show } = form;
  const { busy, taken, save } = useSteps(place.language, eventApi(place), done, form.refuse);
  const steps = async (step: SendStep) => {
    const payload =
      started && goal !== null ? startedBodyOf(draft, goal) : goalBodyOf(draft, around.zone);
    const path = "/community-goals";
    const kept = await step(
      goal === null
        ? { method: "POST", path, payload }
        : { method: "PATCH", path: `${path}/${goal.id}`, payload },
    );
    return kept === null ? null : t("studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    if (!right || !(await save(steps))) {
      show(sheet);
    }
  };
  return { busy, taken, send };
}

/** The word on the button: for a new goal, for one that waits, and for one people work on already. */
function actionOf(goal: Goal | null): MessageKey {
  if (goal === null) {
    return "studio.empty.community.action";
  }
  return goal.started ? "studio.save.forPlayers" : "studio.save.save";
}

/** How the goal stands, and why only its texts can change once it has started. */
function Standing({ language, goal }: Readonly<{ language: Language; goal: Goal }>) {
  const t = useTranslator(language);
  return (
    <>
      <GoalState language={language} goal={goal} />
      {goal.started ? infoTip(t, "community.page.lockedNote") : null}
    </>
  );
}

/**
 * One community goal, new or saved, with the player's Home beside it on the live phone, changing as it is typed. Once a
 * goal has started, only its title and its surprises can change.
 */
export function GoalDrawer({
  start,
  around,
  prizes,
  menu = [],
  close,
  done,
  ...place
}: Place &
  Pick<GoalPart, "prizes"> &
  Readonly<{
    start: GoalStart;
    around: GoalAround;
    menu?: MenuItems;
    close: () => void;
    done: (says: string) => void;
  }>) {
  const { language } = place;
  const { goal } = start;
  const t = useTranslator(language);
  const form = useGoalForm(language, start, around);
  const { busy, taken, send } = useGoalSaving({ place, form, goal, around, done });
  const Fields = form.started ? StartedFields : GoalFields;
  // The phone knows a new goal by an id of its own until the server gives it one.
  const [phoneId] = useState(() => goal?.id ?? crypto.randomUUID());
  const phone = usePhoneBeside(
    language,
    <GoalPhone {...place} goalId={phoneId} draft={form.draft} />,
  );
  return (
    <FormDrawer
      language={language}
      title={goal === null ? t("studio.empty.community.action") : textFor(goal.title, language)}
      state={goal && <Standing language={language} goal={goal} />}
      menu={menu}
      action={t(actionOf(goal))}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Fields language={language} form={form} busy={busy} around={around} prizes={prizes} />
      {phone.sheet}
    </FormDrawer>
  );
}
