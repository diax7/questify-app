"use client";

import {
  ANNOUNCEMENT_FIELDS,
  checkAnnouncement,
  formatNumber,
  type AnnouncementBody,
  type AnnouncementField,
  type Language,
  type TeamSession,
} from "@questify/shared";
import { useState } from "react";
import { titleIn } from "#src/components/agenda/SessionMark.tsx";
import { AnnouncementFields } from "#src/components/AnnouncementParts.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import { AnnouncementPreview } from "#src/components/run/AnnouncementPreview.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  announcementIssueKey,
  announcementMax,
  blankAnnouncement,
  textProblemOf,
} from "#src/lib/announcements.ts";
import type { Problems } from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { focusFirst } from "#src/ui/focus-first.ts";

type Wrong = Problems<AnnouncementField>;

const wrongIn = (field: AnnouncementField, issue: string): Wrong => ({
  [field]: { says: announcementIssueKey(issue), numbers: { max: announcementMax(field) } },
});

const problemsOf = (draft: AnnouncementBody): Wrong =>
  ANNOUNCEMENT_FIELDS.reduce<Wrong>((found, field) => {
    const issue = textProblemOf(draft, field);
    return issue === null ? found : { ...found, ...wrongIn(field, issue) };
  }, {});

/** The text the server refused, and why; undefined for a refusal that is about none of them. */
function refusedText(body: unknown): Wrong | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const field = ANNOUNCEMENT_FIELDS.find((one) => one === details["issue"]);
  return field === undefined ? undefined : wrongIn(field, String(details["reason"]));
}

/** The four texts as they go out, cleaned; null while one of them is not right. */
function readyOf(draft: AnnouncementBody) {
  const checked = checkAnnouncement(draft);
  if (!checked.ok) {
    return null;
  }
  const { titleAr, titleEn, bodyAr, bodyEn } = checked.draft;
  return { titleAr, titleEn, bodyAr, bodyEn };
}

const recipientsIn = (answer: unknown): number =>
  isRecord(answer) && typeof answer["recipients"] === "number" ? answer["recipients"] : 0;

/** A message to everybody who has a seat in one session, as an announcement is written; its button says to how many. */
export function MessageDrawer({
  language,
  api,
  session,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  session: TeamSession;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const number = (count: number) => formatNumber(count, language);
  const [draft, setDraft] = useState<AnnouncementBody>(blankAnnouncement);
  const { checked, problem, refuse } = useProblems(language, draft, problemsOf(draft), refusedText);
  const { busy, taken, decide } = useDecision(language, api, done, session.id, refuse);
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    const payload = readyOf(draft);
    const sent =
      payload !== null &&
      (await decide(
        { method: "POST", path: `/sessions/${session.id}/message`, payload },
        (answer) => t("sessions.page.messageSent", { count: number(recipientsIn(answer)) }),
      ));
    if (!sent) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("sessions.page.messageTitle")}
      before={
        <strong>
          <bdi>{titleIn(session, language)}</bdi>
        </strong>
      }
      action={t("program.agenda.send", { count: number(session.registered) })}
      busy={busy}
      unsaved={!taken && Object.values(draft).some((text) => text !== "")}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <AnnouncementFields
        language={language}
        draft={draft}
        disabled={busy}
        change={setDraft}
        problem={(field) => problem(field, draft[field] === "")}
        leave={checked.leave}
      />
      <AnnouncementPreview language={language} draft={draft} />
    </FormDrawer>
  );
}
