"use client";

import type { Language, TemplateView } from "@questify/shared";
import { useEffect, useState } from "react";
import { TemplateCards } from "#src/components/new-event/StartStep.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { requestJson } from "#src/lib/post-json.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { keyedRequest, useRequestKey } from "#src/lib/use-request-key.ts";
import { useTemplates } from "#src/lib/use-templates.ts";
import { Section } from "#src/ui/Section.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Whether the quest builder's answer shows an event with no quest in any category: the only event a template may start. */
function hasNoQuests(body: unknown): boolean {
  const categories = (body as { categories?: { quests?: unknown[] }[] } | undefined)?.categories;
  return Array.isArray(categories) && categories.every((one) => (one.quests?.length ?? 0) === 0);
}

/** Whether the event has no quest yet, read once when the step opens. */
function useHasNoQuests(base: string): boolean {
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    let current = true;
    void requestJson("GET", `${base}/quests`).then((result) => {
      if (current) {
        setEmpty(result.ok && hasNoQuests(result.body));
      }
    });
    return () => {
      current = false;
    };
  }, [base]);
  return empty;
}

/** Applies a template to the event. Trying the same one again after a lost answer fills the event once. */
function useApplyTemplate(language: Language, base: string) {
  const t = useTranslator(language);
  const toast = useToast();
  const keys = useRequestKey();
  return async (template: TemplateView): Promise<boolean> => {
    const payload = { template: template.key };
    const call = { method: "POST", path: `${base}/template`, payload } as const;
    const result = await keyedRequest(keys, template.key, call);
    if (result.ok) {
      toast.say(t("templates.done", { name: template.name[language] }));
    } else if (!saysEnded(result.status ?? 0, result.body)) {
      toast.failed(describeProblem(result.body, language, t).text);
    }
    return result.ok;
  };
}

/**
 * "Start from" inside the guided setup's first step (FR-1015, FR-1752): while the draft has no quest, the same cards as a
 * new event's first step, then a confirmation that names what is added. Leaving it alone leaves the event as it is, so the
 * step keeps its "empty" default. The setup step renders this only for a draft (a scheduled or live event would get
 * `event_not_empty`); the API refuses anything but an empty draft, so a template never replaces an organizer's work.
 */
export function TemplateStart({
  language,
  organizerId,
  eventId,
}: Readonly<{ language: Language; organizerId: string; eventId: string }>) {
  const t = useTranslator(language);
  const base = `/v1/organizers/${organizerId}/events/${eventId}`;
  const empty = useHasNoQuests(base);
  const { templates } = useTemplates(organizerId);
  const apply = useApplyTemplate(language, base);
  const { ask, dialog } = useConfirmation(language);
  const [started, setStarted] = useState(false);
  if (!empty || started || templates.length === 0) {
    return null;
  }
  return (
    <Section title={t("templates.title")}>
      <TemplateCards
        language={language}
        templates={templates}
        choose={(template) =>
          ask({
            title: t("templates.confirm.title", { name: template.name[language] }),
            body: t("templates.confirm.body"),
            confirmLabel: t("templates.confirm.action"),
            run: async () => setStarted(await apply(template)),
          })
        }
      />
      {dialog}
    </Section>
  );
}
