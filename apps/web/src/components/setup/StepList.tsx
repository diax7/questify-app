"use client";

import {
  SETUP_STEPS,
  SETUP_STEP_COUNT,
  formatNumber,
  type Language,
  type SetupProgress,
} from "@questify/shared";
import type { Translate } from "#src/lib/language.ts";
import { stepNameKey } from "#src/lib/setup.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** The progress and how to open one of its steps: what the list of steps and the review need. */
export type StepFlow = Readonly<{
  progress: SetupProgress;
  busy: boolean;
  /** Opens a step by its number, 1 to 10. */
  open: (number: number) => void;
}>;

/** What became of a step; one that was not decided yet needs no word. */
function Became({ t, state }: Readonly<{ t: Translate; state: SetupProgress["steps"][number] }>) {
  return state === "open" ? null : (
    <Badge tone={state === "done" ? "success" : "neutral"}>{t(`setup.state.${state}`)}</Badge>
  );
}

/** The steps in order, each with what became of it and a way to open it (FR-1846: ten steps, each can be opened). */
export function StepList({
  language,
  t,
  flow,
  lastStep = SETUP_STEP_COUNT,
}: Readonly<{ language: Language; t: Translate; flow: StepFlow; lastStep?: number }>) {
  return (
    <List ordered label={t("setup.stepsList")}>
      {SETUP_STEPS.slice(0, lastStep).map((step, index) => {
        const name = t(stepNameKey(step));
        const number = index + 1;
        return (
          <ListRow
            key={step}
            tight
            language={language}
            title={`${formatNumber(number, language)} · ${name}`}
            state={<Became t={t} state={flow.progress.steps[index] ?? "open"} />}
            action={
              <Button
                size="sm"
                disabled={flow.busy}
                aria-label={t("liveOps.rowAction", { action: t("setup.open"), name })}
                onClick={() => flow.open(number)}
              >
                {t("setup.open")}
              </Button>
            }
          />
        );
      })}
    </List>
  );
}

/** All ten steps beside the one that is open. */
export function StepsDrawer({
  language,
  t,
  flow,
  close,
}: Readonly<{ language: Language; t: Translate; flow: StepFlow; close: () => void }>) {
  return (
    <Drawer language={language} title={t("setup.stepsList")} close={close}>
      <StepList language={language} t={t} flow={flow} />
    </Drawer>
  );
}
