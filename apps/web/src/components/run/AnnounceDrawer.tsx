"use client";

import {
  ANNOUNCEMENT_FIELDS,
  formatEventTime,
  formatNumber,
  type AnnouncementBody,
  type AnnouncementField,
  type Language,
} from "@questify/shared";
import { useRef, useState } from "react";
import { AnnouncementFields } from "#src/components/AnnouncementParts.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { NameBox } from "#src/components/organizer/NameBox.tsx";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { AnnouncementPreview } from "#src/components/run/AnnouncementPreview.tsx";
import { NOW, WhenFields, type When } from "#src/components/run/WhenFields.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  announcementIssueKey,
  announcementMax,
  announcementPayload,
  blankAnnouncement,
  readAudience,
  refusedAnnouncement,
  textProblemOf,
  timeProblemOf,
  type Audience,
} from "#src/lib/announcements.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Muted } from "#src/ui/Feedback.tsx";

type Name = AnnouncementField | "sendAt";
/** What the server found wrong with a field, and the text it found it in: it stands until that text changes. */
type Refused = Readonly<{ field: Name; issue: string; of: string }>;

/** The four texts and the time as they are typed, what is wrong with them, and when that is said. */
function useDraft(language: Language, nobody: boolean) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const [draft, setDraft] = useState<AnnouncementBody>(blankAnnouncement);
  const [chosen, setChosen] = useState<When | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const checked = useChecked<Name>();
  const when: When = nobody ? { later: true, local: chosen?.local ?? "" } : (chosen ?? NOW);
  const typed = (field: Name): string => (field === "sendAt" ? when.local : (draft[field] ?? ""));
  const issueOf = (field: Name): string | null => {
    const own =
      field !== "sendAt"
        ? textProblemOf(draft, field)
        : when.later
          ? timeProblemOf(when.local, zone, Date.now())
          : null;
    const said = refused?.field === field && refused.of === typed(field) ? refused.issue : null;
    return own ?? said;
  };
  return {
    draft,
    setDraft,
    when,
    setWhen: setChosen,
    zone,
    checked,
    /** What is sent, once nothing is wrong with it. */
    ready: [...ANNOUNCEMENT_FIELDS, "sendAt" as const].every((field) => issueOf(field) === null)
      ? announcementPayload(draft, when.later, when.local, zone)
      : null,
    dirty: Object.values(draft).some((text) => text !== "") || when.local !== "",
    /** The words under a field, once they may be said. */
    problem: (field: Name): string | undefined => {
      const issue = issueOf(field);
      return issue === null || !checked.says(field, typed(field) === "")
        ? undefined
        : t(
            announcementIssueKey(issue),
            field === "sendAt" ? {} : { max: formatNumber(announcementMax(field), language) },
          );
    },
    /** The server found something wrong with one of the fields: true when it is said under that field. */
    refuse: (body: unknown): boolean => {
      const found = refusedAnnouncement(body);
      if (found !== null) {
        setRefused({ ...found, of: typed(found.field) });
        checked.send();
      }
      return found !== null;
    },
  };
}

/** Who gets it, said once under the time. */
function Reach({
  language,
  audience,
  later,
}: Readonly<{ language: Language; audience: Audience; later: boolean }>) {
  const t = useTranslator(language);
  const count = formatNumber(audience.members, language);
  if (later) {
    return <Muted>{t("announcements.page.audienceLater")}</Muted>;
  }
  return (
    <Muted>
      {t(
        audience.phase === "rehearsal"
          ? "announcements.page.audienceRehearsal"
          : "announcements.page.audienceLive",
        { count },
      )}
    </Muted>
  );
}

const NOBODY: Audience = { members: 0, phase: "live" };

/** What is asked before it goes: how many get it now, or when it goes out. */
function useQuestion(language: Language, audience: Audience, zone: string) {
  const t = useTranslator(language);
  return ({ sendAt }: AnnouncementBody) => {
    if (sendAt != null) {
      const time = formatEventTime(new Date(sendAt), zone, language);
      return {
        title: t("announcements.page.confirmLaterTitle"),
        body: t("announcements.page.confirmLaterBody", { time }),
        confirmLabel: t("announcements.page.schedule"),
      };
    }
    const body =
      audience.phase === "rehearsal"
        ? "announcements.page.confirmRehearsalBody"
        : "announcements.page.confirmNowBody";
    return {
      title: t("announcements.page.confirmNowTitle"),
      body: t(body, { count: formatNumber(audience.members, language) }),
      confirmLabel: t("announcements.page.send"),
    };
  };
}

/**
 * A new announcement (FR-1107, FR-1108): its title and text in both languages, when it goes out, who gets it and how it
 * looks on a phone. It asks once before it goes, because nothing takes it back. `done` hears what to say about it.
 */
export function AnnounceDrawer({
  language,
  api,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const reads = useEventRead(`${api}/announcements/preview`, readAudience, api);
  const audience = reads.state.kind === "ready" ? reads.state.value : NOBODY;
  const nobody = audience.members === 0;
  const form = useDraft(language, nobody);
  const { draft, when, zone, checked, ready } = form;
  const title = useRef<HTMLElement>(null);
  const question = useQuestion(language, audience, zone);
  const { ask, dialog } = useConfirmation(language);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) =>
    form.refuse(body) ? null : undefined,
  );
  const go = async (payload: AnnouncementBody, sheet: HTMLFormElement) => {
    const later = payload.sendAt != null;
    const says = t(later ? "announcements.page.scheduled" : "announcements.page.sent");
    if (!(await decide({ method: "POST", path: "/announcements", payload }, says))) {
      focusFirst(sheet);
    }
  };
  const send = (sheet: HTMLFormElement) => {
    checked.send();
    if (ready === null) {
      focusFirst(sheet);
    } else {
      ask({ ...question(ready), run: () => go(ready, sheet) });
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("announcements.page.new")}
      needs={reads}
      first={title}
      action={t(when.later ? "announcements.page.schedule" : "announcements.page.send")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={send}
    >
      <NameBox first={title}>
        <AnnouncementFields
          language={language}
          draft={draft}
          disabled={busy}
          change={form.setDraft}
          problem={form.problem}
          leave={checked.leave}
        />
      </NameBox>
      <WhenFields
        language={language}
        zone={zone}
        legend={t("announcements.page.when")}
        field={t("announcements.page.sendAt")}
        notNow={nobody ? t("announcements.page.audienceNone") : undefined}
        when={when}
        error={form.problem("sendAt")}
        disabled={busy}
        change={form.setWhen}
        leave={checked.leave("sendAt")}
      />
      <Reach language={language} audience={audience} later={when.later} />
      <AnnouncementPreview language={language} draft={draft} />
      {dialog}
    </FormDrawer>
  );
}
