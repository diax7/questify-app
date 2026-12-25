"use client";

import {
  STAFF_BRIEFING_FIELDS,
  blankStaffBriefing,
  checkStaffBriefing,
  formatNumber,
  staffBriefingSentSchema,
  type Language,
  type StaffBriefingBody,
  type StaffBriefingField,
  type StaffBriefingIssue,
} from "@questify/shared";
import { useState } from "react";
import { AnnouncementFields } from "#src/components/AnnouncementParts.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { AnnouncementPreview } from "#src/components/run/AnnouncementPreview.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  issueKey,
  messageMax,
  messageProblem,
  refusedMessage,
} from "#src/lib/operator-activity.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Muted } from "#src/ui/Feedback.tsx";

/** What the server found wrong with a field, and the text it found it in: it stands until that text changes. */
type Refused = Readonly<{ field: StaffBriefingField; issue: StaffBriefingIssue; of: string }>;

/** The four texts as they are typed, and what is wrong with them once that may be said. */
function useMessage(language: Language) {
  const t = useTranslator(language);
  const [draft, setDraft] = useState<StaffBriefingBody>(blankStaffBriefing);
  const [refused, setRefused] = useState<Refused | null>(null);
  const checked = useChecked<StaffBriefingField>();
  const issueOf = (field: StaffBriefingField): StaffBriefingIssue | null =>
    messageProblem(draft, field) ??
    (refused?.field === field && refused.of === draft[field] ? refused.issue : null);
  const cleaned = checkStaffBriefing(draft);
  return {
    draft,
    setDraft,
    checked,
    ready:
      cleaned.ok && STAFF_BRIEFING_FIELDS.every((field) => issueOf(field) === null)
        ? cleaned.draft
        : null,
    dirty: Object.values(draft).some((text) => text !== ""),
    problem: (field: StaffBriefingField): string | undefined => {
      const issue = issueOf(field);
      return issue === null || !checked.says(field, draft[field] === "")
        ? undefined
        : t(issueKey(issue), { max: formatNumber(messageMax(field), language) });
    },
    /** True when the refusal is about one of the fields, and is said under it. */
    refuse: (body: unknown): boolean => {
      const found = refusedMessage(body);
      if (found !== null) {
        setRefused({ ...found, of: draft[found.field] });
        checked.send();
      }
      return found !== null;
    },
  };
}

/** What `POST …/operators/briefing` says about how many were told; the number that was asked about when it does not. */
const toldOf = (answer: unknown, reachable: number): number =>
  staffBriefingSentSchema.safeParse(answer).data?.recipients ?? reachable;

/**
 * A short message to everybody at the stations (FR-1844): a title and a text in both languages and how it looks on a
 * phone. It asks once before it goes, because nothing takes it back. `done` hears what to say about it.
 */
export function MessageDrawer({
  language,
  api,
  reachable,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** How many of the operators it reaches now. */
  reachable: number;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useMessage(language);
  const { ask, dialog } = useConfirmation(language);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) =>
    form.refuse(body) ? null : undefined,
  );
  const count = (told: number) => ({ count: formatNumber(told, language) });
  const go = async (payload: StaffBriefingBody, sheet: HTMLFormElement) => {
    const sent = await decide({ method: "POST", path: "/operators/briefing", payload }, (answer) =>
      t("briefing.sent", count(toldOf(answer, reachable))),
    );
    if (!sent) {
      focusFirst(sheet);
    }
  };
  const send = (sheet: HTMLFormElement) => {
    const { ready } = form;
    form.checked.send();
    if (ready === null) {
      focusFirst(sheet);
      return;
    }
    ask({
      title: t("briefing.confirmTitle"),
      body: t("briefing.confirmBody", count(reachable)),
      confirmLabel: t("briefing.send"),
      run: () => go(ready, sheet),
    });
  };
  return (
    <FormDrawer
      language={language}
      title={t("briefing.title")}
      action={t("briefing.send")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={send}
    >
      <AnnouncementFields
        language={language}
        draft={form.draft}
        disabled={busy}
        change={form.setDraft}
        max={messageMax}
        problem={form.problem}
        leave={form.checked.leave}
      />
      <Muted>{t("liveOps.willReach", count(reachable))}</Muted>
      <AnnouncementPreview language={language} draft={form.draft} />
      {dialog}
    </FormDrawer>
  );
}
