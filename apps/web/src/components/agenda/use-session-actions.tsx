"use client";

import { formatNumber, type TeamSession } from "@questify/shared";
import { titleIn } from "#src/components/agenda/SessionMark.tsx";
import type { Agenda } from "#src/components/agenda/use-agenda.ts";
import type { OpenSession } from "#src/components/agenda/use-open-session.ts";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useLiveChange } from "#src/components/organizer/use-live-change.tsx";
import { useReadNow } from "#src/components/organizer/use-read-now.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayOf } from "#src/lib/agenda-day.ts";
import { readSessions } from "#src/lib/sessions.ts";
import type { MenuItem, MenuItems } from "#src/ui/Menu.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Opens the door's list to more people, or closes it: at once, or after the question while people play. */
function useRegistration({ language }: Place, { api, refresh }: Agenda) {
  const t = useTranslator(language);
  const { apply, dialog } = useLiveChange(language, api);
  const sessionsNow = useReadNow(language, `${api}/sessions`, readSessions);
  const turn = (session: TeamSession, open: boolean): void =>
    apply({
      // The seats go along, as many as there are at that moment.
      asked: async () => {
        const all = await sessionsNow();
        const { id, seats } = all?.find((one) => one.id === session.id) ?? session;
        return (
          all && { method: "PUT", path: `/sessions/${id}/registration`, payload: { open, seats } }
        );
      },
      back: () => void turn(session, !open),
      settled: () => void refresh(),
    });
  const item = (session: TeamSession): MenuItem => ({
    label: t(
      session.registrationOpen
        ? "sessions.page.closeRegistration"
        : "sessions.page.reopenRegistration",
    ),
    icon: session.registrationOpen ? "lock" : "users",
    select: () => turn(session, !session.registrationOpen),
  });
  return { item, dialog };
}

/** Takes a session off the agenda: it names it and says how many lose their seat. */
function useSessionRemoval(place: Place, api: string, done: (says: string) => void) {
  const { language } = place;
  const t = useTranslator(language);
  const { failed } = useToast();
  const { remove, dialog } = useRemoval(language, api, done);
  const item = (session: TeamSession): MenuItem => {
    const { id, attended, registered } = session;
    const ask = () =>
      remove({
        name: titleIn(session, language),
        title: t("sessions.page.deleteTitle"),
        body:
          registered === 0
            ? t("program.agenda.gone")
            : t("program.agenda.goneSeats", { count: formatNumber(registered, language) }),
        action: t("studio.row.delete"),
        path: `/sessions/${id}`,
        says: t("studio.toast.deleted"),
      });
    return {
      label: t("studio.row.delete"),
      icon: "trash",
      danger: true,
      // Nobody is asked about something the server refuses in any case.
      select: attended > 0 ? () => failed(t("error.sessionHasAttendance")) : ask,
    };
  };
  return { item, dialog };
}

/**
 * What can be done with an open session beside changing it, and what follows once something was saved: the drawer goes, it
 * is said, and the page shows the day it happened on. What opens another drawer is a link, so this one asks about what
 * was typed first.
 */
export function useSessionActions(
  place: Place,
  agenda: Agenda,
  { open, close, href, show }: OpenSession,
) {
  const { api, clock, quests, refresh } = agenda;
  const t = useTranslator(place.language);
  const { stage } = useStage();
  const answered = useAnswered(open !== null, close);
  const done = (says: string, after?: () => void) => {
    // Whoever opens it again at once finds what was just saved.
    void refresh();
    answered({ says, settled: true, ...(after && { after }) });
  };
  const registration = useRegistration(place, agenda);
  const removal = useSessionRemoval(place, api, done);
  const surveys = quests.filter(({ type }) => type === "survey").map(({ id }) => id);
  return {
    done,
    saved: (says: string, startsAt: string) => done(says, () => show(dayOf(startsAt, clock))),
    menuOf: (session: TeamSession): MenuItems => [
      session.access === "registration" && registration.item(session),
      session.registered > 0 &&
        stage !== "over" && {
          label: t("sessions.page.message"),
          icon: "mail",
          href: href({ message: session.id }),
          changes: true,
        },
      surveys.includes(session.questId ?? "") && {
        label: t("quests.survey.results"),
        icon: "chart",
        href: href({ answers: session.id }),
      },
      {
        label: t("editors.trail.duplicate"),
        icon: "copy",
        href: href({ new: "1", like: session.id }),
        changes: true,
      },
      removal.item(session),
    ],
    dialogs: (
      <>
        {registration.dialog}
        {removal.dialog}
      </>
    ),
  };
}

export type SessionActions = ReturnType<typeof useSessionActions>;
