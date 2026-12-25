"use client";

import { eventDayOf } from "@questify/shared";
import { DayBoard } from "#src/components/agenda/DayBoard.tsx";
import { DayLine } from "#src/components/agenda/DayLine.tsx";
import { ImportDrawer } from "#src/components/agenda/ImportDrawer.tsx";
import { MessageDrawer } from "#src/components/agenda/MessageDrawer.tsx";
import { SessionDrawer } from "#src/components/agenda/SessionDrawer.tsx";
import { useAgenda, type Agenda } from "#src/components/agenda/use-agenda.ts";
import {
  useOpenSession,
  type Open,
  type OpenSession,
} from "#src/components/agenda/use-open-session.ts";
import {
  useSessionActions,
  type SessionActions,
} from "#src/components/agenda/use-session-actions.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { AnswersDrawer } from "#src/components/quests/AnswersDrawer.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  agendaDays,
  dayOf,
  firstDay,
  localAt,
  minuteOf,
  nextStart,
  timedOf,
} from "#src/lib/agenda-day.ts";
import { dayWords } from "#src/lib/clock.ts";
import { downloadText } from "#src/lib/download-text.ts";
import { textFor } from "#src/lib/quests.ts";
import { sessionReport } from "#src/lib/sessions.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useNarrow } from "#src/lib/use-wide.ts";
import { useAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

/** The day that is looked at: the one in the address, else the one that matters now. */
function useShownDay({ sessions, clock }: Agenda) {
  const { read, turn } = useAddress(["day"]);
  const time = useNow();
  const live = useStage().stage === "live";
  const { zone, dayStartHour, startsAt } = clock;
  const days = agendaDays(sessions, clock);
  const asked = days.find((day) => day === read("day"));
  const usual = firstDay(days, sessions, clock, time ?? Date.parse(startsAt));
  const day = asked ?? usual ?? dayOf(startsAt, clock);
  const today =
    live && time !== null && eventDayOf(new Date(time), zone, dayStartHour) === day ? time : null;
  return {
    days,
    day,
    timed: timedOf(sessions, day, clock),
    /** The minute it is now, while the event is live and this is today. */
    now: today === null ? null : minuteOf(day, today, zone),
    turn: (to: string) => turn({ day: to }),
  };
}

type Shown = ReturnType<typeof useShownDay>;

/** The attendance report under the page's own column names, for a spreadsheet. */
function useReport(place: Place, { sessions, clock }: Agenda) {
  const t = useTranslator(place.language);
  return () =>
    downloadText(
      "sessions.csv",
      sessionReport(sessions, clock.zone, {
        title: t("sessions.page.reportTitle"),
        type: t("sessions.page.kind"),
        start: t("sessions.page.reportStart"),
        place: t("sessions.page.reportPlace"),
        seats: t("sessions.page.reportSeats"),
        registered: t("sessions.page.registered"),
        attended: t("sessions.page.attended"),
        walkIns: t("sessions.page.walkInCount"),
        noShows: t("sessions.page.noShows"),
      }),
    );
}

/** The page's name, one more session, and behind its menu a whole list at once, the report and what the page is for. */
function Head({
  place,
  agenda,
  ways: { add, paste },
}: Readonly<{ place: Place; agenda: Agenda; ways: OpenSession }>) {
  const { language } = place;
  const { changes, sessions } = agenda;
  const t = useTranslator(language);
  const report = useReport(place, agenda);
  const title = t("sessions.page.title");
  return (
    <PageHeader
      title={title}
      info={infoTip(t, "sessions.page.intro")}
      primary={
        changes ? (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("studio.empty.agenda.action")}
          </Button>
        ) : undefined
      }
      menu={
        <RowMenu
          language={language}
          title={title}
          items={[
            changes && { label: t("program.agenda.paste"), icon: "list", select: paste },
            sessions.length > 0 && {
              label: t("sessions.page.export"),
              icon: "download",
              reads: true,
              select: report,
            },
            changes && explainItem(place, "sessions", t),
          ]}
        />
      }
    />
  );
}

/** The days as tabs, once there is more than one, and the one that is looked at: a board, or one line on a phone. */
function Days({
  place: { language },
  agenda: { sessions, clock, changes },
  shown: { days, day, timed, now, turn },
  ways: { open, hrefOf, start },
}: Readonly<{ place: Place; agenda: Agenda; shown: Shown; ways: OpenSession }>) {
  const t = useTranslator(language);
  const Shape = useNarrow() ? DayLine : DayBoard;
  const adds = !useReadOnly() && changes;
  return (
    <>
      {days.length < 2 ? null : (
        <Tabs
          label={t("program.agenda.days")}
          items={days.map((one) => ({
            key: one,
            label: dayWords(one, language),
            current: one === day,
            select: () => turn(one),
          }))}
        />
      )}
      <Shape
        key={day}
        language={language}
        day={day}
        clock={clock}
        sessions={sessions}
        timed={timed}
        now={now}
        current={open?.kind === "edit" ? open.session.id : null}
        hrefOf={changes ? hrefOf : undefined}
        start={adds ? (minute, lane) => start(localAt(day, minute), lane) : undefined}
      />
    </>
  );
}

/** What stands over the agenda: one session, a list of new ones, a message, or what a survey brought in. */
function OpenDrawer({
  place,
  agenda,
  open,
  close,
  actions: { saved, done, menuOf },
}: Readonly<{
  place: Place;
  agenda: Agenda;
  open: Open;
  close: () => void;
  actions: SessionActions;
}>) {
  const { language } = place;
  const { api, quests } = agenda;
  if (open.kind === "import") {
    return <ImportDrawer language={language} agenda={agenda} close={close} done={saved} />;
  }
  const { session } = open;
  if (open.kind === "message") {
    return (
      <MessageDrawer
        language={language}
        api={api}
        session={open.session}
        close={close}
        done={done}
      />
    );
  }
  if (open.kind === "answers") {
    const quest = quests.find(({ id }) => id === open.session.questId);
    return quest === undefined ? null : (
      <AnswersDrawer
        language={language}
        api={api}
        questId={quest.id}
        title={textFor(quest.title, language)}
        close={close}
      />
    );
  }
  return (
    <SessionDrawer
      key={open.key}
      {...place}
      session={session}
      start={open.start}
      agenda={agenda}
      menu={session === null ? [] : menuOf(session)}
      close={close}
      done={saved}
    />
  );
}

/**
 * An event's agenda (T-505, OD-35): an evening with its hours down the side and a lane for each stage, what runs now
 * marked while the event is live. An empty hour starts a session, a session opens in a drawer with the app's own agenda
 * beside it, and a whole list can be pasted.
 */
export function AgendaPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const agenda = useAgenda(place);
  const { needs, sessions, clock, changes } = agenda;
  const shown = useShownDay(agenda);
  const ways = useOpenSession(agenda, nextStart(shown.timed, shown.day, clock));
  const actions = useSessionActions(place, agenda, ways);
  return (
    <Stack>
      <Head place={place} agenda={agenda} ways={ways} />
      <Awaited language={language} read={needs}>
        {sessions.length === 0 ? (
          <StateView
            art="calendar"
            title={t("studio.empty.agenda")}
            action={
              <FirstAction onClick={changes ? ways.add : undefined}>
                {t("studio.empty.agenda.action")}
              </FirstAction>
            }
          />
        ) : (
          <Days place={place} agenda={agenda} shown={shown} ways={ways} />
        )}
        {ways.open === null ? null : (
          <OpenDrawer
            place={place}
            agenda={agenda}
            open={ways.open}
            close={ways.close}
            actions={actions}
          />
        )}
      </Awaited>
      {actions.dialogs}
    </Stack>
  );
}
