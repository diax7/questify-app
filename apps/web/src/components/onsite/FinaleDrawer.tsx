"use client";

import { zoneLabel, type Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime } from "#src/lib/clock.ts";
import { goalsOf, type Goal } from "#src/lib/community.ts";
import {
  WRONG_TIME,
  finaleBodyOf,
  finaleDraftOf,
  pushGoalsOf,
  refusedFinale,
  type FinaleDraft,
  type FinaleProblem,
  type FinaleReading,
} from "#src/lib/finale.ts";
import { textFor } from "#src/lib/quests.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** The goal that can be the finale's last push, named with the time it runs. */
function GoalField({
  language,
  goals,
  chosen,
  error,
  busy,
  choose,
}: Readonly<{
  language: Language;
  goals: readonly Goal[];
  chosen: string;
  error: string | undefined;
  busy: boolean;
  choose: (id: string) => void;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const at = (iso: string) => dayTime(new Date(iso), Date.now(), zone, language);
  return (
    <Field label={t("finale.goal")} error={error}>
      <Select
        value={chosen}
        disabled={busy}
        onChange={(picked) => choose(picked.currentTarget.value)}
      >
        <option value="">{t("finale.noGoal")}</option>
        {goals.map(({ id, title, startsAt, closesAt }) => (
          <option key={id} value={id}>
            {t("finale.goalOption", {
              title: textFor(title, language),
              start: at(startsAt),
              end: at(closesAt),
            })}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** The form as it is typed, and what is wrong with it: a time that is none, or what the server refused about it. */
function useFinaleDraft(reading: FinaleReading, zone: string) {
  const [start] = useState(() => finaleDraftOf(reading, zone, Date.now()));
  const [draft, setDraft] = useState<FinaleDraft>(start);
  const [refused, setRefused] = useState<FinaleProblem | null>(null);
  const checked = useChecked<keyof FinaleDraft>();
  const body = finaleBodyOf(draft, zone);
  const own = body === undefined && checked.says("startsAt", draft.startsAt === "");
  return {
    draft,
    body,
    checked,
    wrong: own ? WRONG_TIME : refused,
    dirty: draft.startsAt !== start.startsAt || draft.goalId !== start.goalId,
    change: (change: Partial<FinaleDraft>) => {
      setDraft((before) => ({ ...before, ...change }));
      setRefused(null);
    },
    /** True when the server refused one of the fields: it is said under that field. */
    refuse: (answer: unknown): boolean => {
      const problem = refusedFinale(answer);
      setRefused(problem);
      return problem !== null;
    },
  };
}

/** When the countdown on the big screen ends, and the community goal that is its last push (T-307b, FR-254). */
export function FinaleDrawer({
  language,
  api,
  reading,
  menu,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  reading: FinaleReading;
  menu: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const goals = useEventRead(`${api}/community-goals`, goalsOf, api);
  const { draft, body, checked, wrong, dirty, change, refuse } = useFinaleDraft(reading, zone);
  const { busy, taken, decide } = useDecision(language, api, done, "", (answer) =>
    refuse(answer) ? null : undefined,
  );
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    const saved =
      body !== undefined &&
      (await decide({ method: "PUT", path: "/finale", payload: body }, t("finale.saved")));
    if (!saved) {
      focusFirst(sheet);
    }
  };
  const says = (field: keyof FinaleDraft) => (wrong?.field === field ? t(wrong.key) : undefined);
  return (
    <FormDrawer
      language={language}
      title={t("finale.title")}
      menu={menu}
      needs={goals}
      action={t("finale.save")}
      busy={busy}
      unsaved={dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field label={t("finale.startsAt")} help={zoneLabel(zone, language)} error={says("startsAt")}>
        <DateTimeInput
          language={language}
          value={draft.startsAt}
          disabled={busy}
          onBlur={checked.leave("startsAt")}
          onChange={(typed) => change({ startsAt: typed.currentTarget.value })}
        />
      </Field>
      <GoalField
        language={language}
        goals={
          goals.state.kind === "ready"
            ? pushGoalsOf(goals.state.value, reading.finale?.goalId ?? null)
            : []
        }
        chosen={draft.goalId}
        error={says("goalId")}
        busy={busy}
        choose={(goalId) => change({ goalId })}
      />
    </FormDrawer>
  );
}
