"use client";

import { formatNumber, type Language, type TeamSession } from "@questify/shared";
import { useState } from "react";
import { SessionFields } from "#src/components/agenda/SessionFields.tsx";
import { titleIn } from "#src/components/agenda/SessionMark.tsx";
import { SessionPhone } from "#src/components/agenda/SessionPhone.tsx";
import type { Agenda } from "#src/components/agenda/use-agenda.ts";
import { useSessionForm } from "#src/components/agenda/use-session-form.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clashesOf } from "#src/lib/agenda-lanes.ts";
import type { SessionTyped } from "#src/lib/session-form.ts";
import { typedTime } from "#src/lib/typed-preview.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Facts } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What the door has counted: nothing before anybody came or registered. */
function Counted({ language, session }: Readonly<{ language: Language; session: TeamSession }>) {
  const t = useTranslator(language);
  const number = (count: number) => formatNumber(count, language);
  const { access, registered, seats, attended, walkInCount, noShows } = session;
  const seated =
    seats === null
      ? number(registered)
      : t("sessions.page.seatsOf", { registered: number(registered), seats: number(seats) });
  return (
    <Facts
      facts={[
        access === "registration" && `${t("sessions.page.registered")}: ${seated}`,
        attended > 0 && `${t("sessions.page.attended")}: ${number(attended)}`,
        walkInCount > 0 && `${t("sessions.page.walkInCount")}: ${number(walkInCount)}`,
        noShows > 0 && `${t("sessions.page.noShows")}: ${number(noShows)}`,
      ]}
    />
  );
}

/** The sessions that are in the way of this one, where and when it is typed now. */
function clashesWith(
  typed: SessionTyped,
  others: readonly TeamSession[],
  zone: string,
): readonly TeamSession[] {
  const [startsAt, endsAt] = [typedTime(typed.startsAt, zone), typedTime(typed.endsAt, zone)];
  return startsAt === null || endsAt === null
    ? []
    : clashesOf({ startsAt, endsAt, placeAr: typed.placeAr, placeEn: typed.placeEn }, others);
}

/**
 * One session, new or saved (OD-35): when and where, who speaks and what happens at the door, with the agenda beside it on
 * the live phone, changing as it is typed.
 */
export function SessionDrawer({
  session,
  start,
  agenda: { api, sessions, clock, quests, places },
  menu,
  close,
  done,
  ...place
}: Place &
  Readonly<{
    /** Null for a new one. */
    session: TeamSession | null;
    /** What stands in the form at first. */
    start: SessionTyped;
    agenda: Agenda;
    menu: MenuItems;
    close: () => void;
    /** Hears when it starts, so the page can show that day. */
    done: (says: string, startsAt: string) => void;
  }>) {
  const { language } = place;
  const t = useTranslator(language);
  const { zone } = clock;
  const live = useStage().stage === "live";
  const form = useSessionForm(language, session, start, clock);
  const { typed } = form;
  const saved = (says: string) => done(says, typedTime(typed.startsAt, zone) ?? clock.startsAt);
  const { busy, taken, save } = useSteps(language, api, saved, form.refuse);
  // The phone knows a new session by an id of its own until the server gives it one.
  const [id] = useState(() => session?.id ?? crypto.randomUUID());
  const phone = usePhoneBeside(
    language,
    <SessionPhone {...place} id={id} typed={typed} sessions={sessions} clock={clock} />,
  );
  const steps = async (step: SendStep) =>
    (await form.send(step)) ? t("studio.toast.saved") : null;
  const send = async (sheet: HTMLFormElement) => {
    form.checked.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const add = t("studio.empty.agenda.action");
  return (
    <FormDrawer
      language={language}
      title={session === null ? add : titleIn(session, language)}
      menu={menu}
      before={session === null ? undefined : <Counted language={language} session={session} />}
      action={live ? t("studio.save.forPlayers") : session === null ? add : t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <SessionFields
        language={language}
        form={form}
        zone={zone}
        places={places}
        quests={quests}
        clashes={clashesWith(
          typed,
          sessions.filter((other) => other.id !== id),
          zone,
        )}
        attended={(session?.attended ?? 0) > 0}
        busy={busy}
      />
      {phone.sheet}
    </FormDrawer>
  );
}
