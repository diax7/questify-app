"use client";

import type { Language } from "@questify/shared";
import { useRef, useState, type ReactNode } from "react";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { PointsDialog } from "#src/components/quests/PlayedDialogs.tsx";
import type { QuestForm } from "#src/components/quests/use-quest-form.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { pointsImpactOf, type PointsImpact } from "#src/lib/points-impact.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { createQuestBody, editQuestBody, textFor, type QuestView } from "#src/lib/quests.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** Whether new points also reach what players have earned already (FR-411). */
type Apply = "future" | "past";

type Saving = Readonly<{
  language: Language;
  /** The event's address on the API. */
  api: string;
  /** Null for a new one. */
  quest: QuestView | null;
  form: QuestForm;
  /** People play already: what is saved is what they see, and the button says so. */
  live: boolean;
  done: (says: string) => void;
}>;

/**
 * Saves the quest of the form. New points for one that players have completed ask first whether what they earned follows,
 * with the numbers it reaches (FR-413); the server asks for the same when the first of them finishes meanwhile. What
 * keeps it from being saved is shown in the form, whichever of the two buttons sent it.
 */
export function useQuestSaving({ language, api, quest, form, live, done }: Saving): Readonly<{
  busy: boolean;
  taken: boolean;
  /** For the form's button. */
  send: (sheet: HTMLFormElement) => Promise<void>;
  dialog: ReactNode;
}> {
  const t = useTranslator(language);
  const { failed } = useToast();
  const [asked, setAsked] = useState<PointsImpact | null>(null);
  const sent = useRef<HTMLFormElement>(null);
  const { draft, before } = form;
  const played = async (id: string): Promise<PointsImpact | undefined> => {
    const { body } = await requestJson("GET", `${api}/quests/${id}/impact?points=${draft.points}`);
    const impact = pointsImpactOf(body);
    return impact !== undefined && impact.completions > 0 ? impact : undefined;
  };
  const refuse = (body: unknown): string | null | undefined => {
    if (quest === null || errorCodeOf(body) !== "apply_required") {
      return form.refuse(body);
    }
    // Without the numbers there is nothing to ask with: the next press reads them again.
    void played(quest.id).then((impact) =>
      impact === undefined ? failed(t("liveOps.noAnswer")) : setAsked(impact),
    );
    return null;
  };
  const steps = useSteps(language, api, done, refuse);

  const write = async (step: SendStep, apply?: Apply): Promise<string | null> => {
    const says = t("studio.toast.saved");
    if (quest === null) {
      const made = { method: "POST", path: "/quests", payload: createQuestBody(draft) } as const;
      return (await step(made)) === null ? null : says;
    }
    const changes = editQuestBody(draft, before);
    if (Object.keys(changes).length === 0) {
      return says;
    }
    const payload = {
      ...changes,
      ...(apply === undefined ? {} : { apply }),
      ...(live ? { confirm: true } : {}),
    };
    const path = `/quests/${quest.id}`;
    return (await step({ method: "PATCH", path, payload })) === null ? null : says;
  };

  const show = () => {
    if (sent.current !== null) {
      form.show(sent.current);
    }
  };
  const send = async (sheet: HTMLFormElement): Promise<void> => {
    sent.current = sheet;
    form.checked.send();
    if (form.right && quest !== null && live && draft.points !== before.points) {
      const impact = await played(quest.id);
      if (impact !== undefined) {
        setAsked(impact);
        return;
      }
    }
    if (!form.right || !(await steps.save((step) => write(step)))) {
      show();
    }
  };
  const answer = async (apply: Apply): Promise<void> => {
    const saved = await steps.save((step) => write(step, apply));
    setAsked(null);
    if (!saved) {
      show();
    }
  };
  const dialog =
    asked === null || quest === null ? null : (
      <PointsDialog
        language={language}
        name={textFor(quest.title, language)}
        impact={asked}
        busy={steps.busy}
        cancel={() => setAsked(null)}
        confirm={(apply) => void answer(apply)}
      />
    );
  return { busy: steps.busy, taken: steps.taken, send, dialog };
}
