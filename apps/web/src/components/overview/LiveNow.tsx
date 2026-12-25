"use client";

import { formatNumber } from "@questify/shared";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { ActivityChart } from "#src/components/overview/ActivityChart.tsx";
import {
  EventHead,
  StepButton,
  useEventMenu,
  type Own,
} from "#src/components/overview/EventHead.tsx";
import { NeedsYou } from "#src/components/overview/NeedsYou.tsx";
import { NotLoaded } from "#src/components/overview/NotLoaded.tsx";
import styles from "#src/components/overview/overview.module.css";
import { QuickActions } from "#src/components/overview/QuickActions.tsx";
import { NobodyYet, RightNow } from "#src/components/overview/RightNow.tsx";
import { useQueue } from "#src/components/overview/use-queue.ts";
import { QuestItemWarnings } from "#src/components/QuestItemWarnings.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useControlView } from "#src/components/useControlView.ts";
import { readActivation } from "#src/lib/activation.ts";
import { clockIn } from "#src/lib/clock.ts";
import type { ControlView } from "#src/lib/control-room.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { ANNOUNCE, LOW_STOCK, QUEUE_ROWS, eveningOf } from "#src/lib/overview.ts";
import { fullOf, type Full } from "#src/lib/queue.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Late } from "#src/ui/Late.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** How many are in, play now and finished quests, and how many rewards run low; their places are kept until they come. */
function LiveCounts({ info, view }: Readonly<{ info: EventInfo; view: ControlView | null }>) {
  const { language } = info;
  const t = useTranslator(language);
  const pages = eventPages(info);
  const { players, most, fills, playing, done, low, runsLow } = eveningOf(view, language);
  return (
    <NumberStrip
      row
      label={t("control.counters")}
      numbers={[
        {
          label: t("studio.menu.players"),
          value: players,
          most,
          href: `${pages}/players`,
          waits: fills,
        },
        {
          label: t("studio.playing"),
          value: playing,
          info: infoTip(t, "control.online"),
          href: `${pages}/control`,
        },
        { label: t("studio.done"), value: done, href: `${pages}/analytics` },
        { label: t("studio.low"), value: low, href: `${pages}${LOW_STOCK}`, waits: runsLow },
      ]}
    />
  );
}

type Control = ReturnType<typeof useControlView>;

/** Older than this, the numbers say from when they are: one answer that got lost is nothing to report. */
const LATE_MS = 15_000;

/** When the numbers are from, once new ones have stopped coming; null while they are fresh. */
const lateSince = ({ failed, updatedAt }: Control, now: number | null): number | null =>
  failed && now !== null && updatedAt !== null && now - updatedAt > LATE_MS ? updatedAt : null;

/** The evening in numbers, read every five seconds; when new ones stop coming, the last ones stay and say so. */
function Numbers({
  info,
  zone,
  control,
  now,
}: Readonly<{ info: EventInfo; zone: string; control: Control; now: number | null }>) {
  const { language } = info;
  const { view, failed, again } = control;
  const since = lateSince(control, now);
  if (view === null && failed) {
    return <NotLoaded language={language} retry={again} />;
  }
  return (
    <>
      {since === null ? null : (
        <Late language={language} time={clockIn(new Date(since), zone)} retry={again} />
      )}
      <LiveCounts info={info} view={view} />
    </>
  );
}

const standingOf = (body: unknown) =>
  readActivation(isRecord(body) ? body["activation"] : undefined);

/** The event is full (FR-1021). What that does to people at the door depends on the kind of limit Questify set. */
function FullNotice({ info, full: { players, limit } }: Readonly<{ info: EventInfo; full: Full }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { state } = useConsoleRead(`${eventApi(info)}/activation`, standingOf);
  if (state.kind !== "ready") {
    return null;
  }
  const closed = state.value.limit.mode === "hard";
  return (
    <Notice tone={closed ? "danger" : "warning"} role="status">
      {t(closed ? "activation.alert.fullHard" : "activation.alert.fullSoft", {
        count: formatNumber(players, language),
        limit: formatNumber(limit, language),
      })}
    </Notice>
  );
}

/** What happens right now: its place is there from the start, and goes when the control room could not be read. */
function Happening({
  info,
  control: { view, failed },
}: Readonly<{ info: EventInfo; control: Control }>) {
  if (view === null && failed) {
    return null;
  }
  return view?.counts.players === 0 ? (
    <NobodyYet info={info} />
  ) : (
    <RightNow info={info} view={view} />
  );
}

/** What needs somebody beside what happens right now. With nobody there yet, one picture says it for both. */
function QueueAndFeed({ info, control }: Readonly<{ info: EventInfo; control: Control }>) {
  const reads = useQueue(eventApi(info), QUEUE_ROWS);
  const nobody = control.view?.counts.players === 0;
  if (nobody && reads.queue.kind === "ready" && reads.queue.lines.length === 0) {
    return <NobodyYet info={info} />;
  }
  return (
    <div className={styles.halves}>
      <NeedsYou info={info} reads={reads} />
      <Happening info={info} control={control} />
    </div>
  );
}

/**
 * The event's page while it runs (FR-1028, FR-1825): how it goes in four numbers, what needs somebody now beside what
 * happens right now, what the team does most, and the evening as two lines. Each part reads for itself, so one that fails
 * never takes the others with it.
 */
export function LiveNow({ info, facts }: Own) {
  const { language, organizerId, eventId } = info;
  const now = useNow();
  const control = useControlView(language, `${eventApi(info)}/control`);
  const { items, dialog } = useEventMenu({ info, facts });
  const full = fullOf(control.view);
  return (
    <Stack as="section" aria-labelledby="event-title">
      <div className={styles.evening}>
        <EventHead
          info={info}
          facts={facts}
          primary={<StepButton info={info} step={ANNOUNCE} variant="primary" icon="megaphone" />}
          menu={items}
        />
        {full === null ? null : <FullNotice info={info} full={full} />}
        <QuestItemWarnings language={language} organizerId={organizerId} eventId={eventId} />
        <Numbers info={info} zone={facts.timezone} control={control} now={now} />
        <QueueAndFeed info={info} control={control} />
      </div>
      <QuickActions info={info} />
      <ActivityChart info={info} facts={facts} now={now} />
      {dialog}
    </Stack>
  );
}
