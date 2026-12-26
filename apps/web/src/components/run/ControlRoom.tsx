"use client";

import { formatEventTime, type Language } from "@questify/shared";
import { useRef, useState, type ReactNode } from "react";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import {
  eventApi,
  eventPages,
  useEventInfo,
  type EventInfo,
} from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { ActivityChart } from "#src/components/overview/ActivityChart.tsx";
import { useEndEvent } from "#src/components/overview/EventHead.tsx";
import { LiveNumbers } from "#src/components/run/LiveNumbers.tsx";
import { RoomDrawers, votesOf } from "#src/components/run/RoomDrawers.tsx";
import { RoomFeed } from "#src/components/run/RoomFeed.tsx";
import { RoomQuests } from "#src/components/run/RoomQuests.tsx";
import styles from "#src/components/run/run.module.css";
import { RunningNow } from "#src/components/run/RunningNow.tsx";
import { useRoomActions } from "#src/components/run/use-room-actions.tsx";
import { useRunning } from "#src/components/run/use-running.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useControlView } from "#src/components/useControlView.ts";
import { clockIn } from "#src/lib/clock.ts";
import { QUESTS_REFRESH_MS, type ControlView } from "#src/lib/control-room.ts";
import {
  lateSince,
  readQuestList,
  readRoomSwitches,
  roomQuests,
  roomStage,
  type RoomQuest,
  type RoomSwitches,
} from "#src/lib/room.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { Late } from "#src/ui/Late.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack, SubHeading, Toolbar } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;
type Address = ReturnType<typeof useDrawerAddress>;

/** Before the event: when the room opens, and the way to try everything out first. */
function NotYet({ place }: Readonly<{ place: Place }>) {
  const { language } = place;
  const t = useTranslator(language);
  const zone = useEventZone();
  const startsAt = useEventInfo()?.facts?.startsAt ?? null;
  return (
    <StateView
      art="gate-closed"
      title={t("studio.empty.control")}
      fact={startsAt === null ? undefined : formatEventTime(new Date(startsAt), zone, language)}
      action={
        <ButtonLink href={`${eventPages(place)}#rehearsal-title`}>
          {t("studio.tryPhone")}
        </ButtonLink>
      }
    />
  );
}

/** What the team reaches for most, beside the announcement: each opens over the room, so nobody leaves it. */
function QuickActions({
  language,
  boostsOn,
  address,
}: Readonly<{ language: Language; boostsOn: boolean; address: Address }>) {
  const t = useTranslator(language);
  return (
    <Toolbar>
      {boostsOn ? (
        <Button changes onClick={() => address.edit("double")}>
          <Icon name="bolt" />
          {t("boosts.page.title")}
        </Button>
      ) : null}
      <Button changes onClick={() => address.edit("give")}>
        <Icon name="award" />
        {t("studio.menu.give")}
      </Button>
    </Toolbar>
  );
}

type Control = ReturnType<typeof useControlView>;

/** The live numbers; when new ones stop coming, the last ones stay and say from when they are. */
function Numbers({
  place,
  control,
  now,
}: Readonly<{ place: Place; control: Control; now: number }>) {
  const { language } = place;
  const t = useTranslator(language);
  const zone = useEventZone();
  const { view, failed, again } = control;
  if (view === null) {
    return failed ? (
      <Failed language={language} retry={again} />
    ) : (
      <Skeleton label={t("common.loading")} shape="figures" />
    );
  }
  const since = lateSince(control, now);
  return (
    <>
      {since === null ? null : (
        <Late language={language} time={clockIn(new Date(since), zone)} retry={again} />
      )}
      <LiveNumbers info={place} view={view} />
    </>
  );
}

type Pane = "quests" | "feed";

/** The quests and what just happened, beside each other where both have room; otherwise one of them at a time. */
function Panes({
  language,
  quests,
  feed,
}: Readonly<{
  language: Language;
  quests: ReactNode;
  /** The newest finishes; `grown` puts the focus on them when the rest was asked for. */
  feed: (grown: () => void) => ReactNode;
}>) {
  const t = useTranslator(language);
  const [shown, setShown] = useState<Pane>("quests");
  const latest = useRef<HTMLElement>(null);
  const titles: Readonly<Record<Pane, string>> = {
    quests: t("quests.title"),
    feed: t("control.feed"),
  };
  const head = (pane: Pane) => (
    <div className={styles.paneHead}>
      <SubHeading as="h2" id={`room-${pane}`}>
        {titles[pane]}
      </SubHeading>
    </div>
  );
  return (
    <div className={styles.room}>
      <div className={styles.paneTabs}>
        <Tabs
          label={t("control.title")}
          items={(["quests", "feed"] as const).map((pane) => ({
            key: pane,
            label: titles[pane],
            current: shown === pane,
            select: () => setShown(pane),
          }))}
        />
      </div>
      <div className={styles.panes}>
        <section
          className={styles.pane}
          aria-labelledby="room-quests"
          data-shown={shown === "quests" ? "" : undefined}
        >
          {head("quests")}
          {quests}
        </section>
        <section
          ref={latest}
          tabIndex={-1}
          className={styles.pane}
          aria-labelledby="room-feed"
          data-shown={shown === "feed" ? "" : undefined}
        >
          {head("feed")}
          {feed(() => latest.current?.focus({ preventScroll: true }))}
        </section>
      </div>
    </div>
  );
}

/** The newest finishes. They come with the numbers over them, which say it when they do not come. */
function Latest({
  language,
  view,
  grown,
}: Readonly<{ language: Language; view: ControlView | null; grown: () => void }>) {
  const t = useTranslator(language);
  return view === null ? (
    <Skeleton label={t("common.loading")} />
  ) : (
    <RoomFeed language={language} feed={view.feed} grown={grown} />
  );
}

/** How the evening has gone so far, hour by hour: the same two lines as on the event's own page. */
function Evening({ now }: Readonly<{ now: number }>) {
  const info = useEventInfo();
  return info === null || info.facts === null ? null : (
    <ActivityChart info={info} facts={info.facts} now={now === 0 ? null : now} />
  );
}

/** Every switch counts as on when they could not be read: the server decides about each press anyway. */
const ALL_ON: RoomSwitches = { flashOn: true, boostsOn: true };
const NOT_READ: RoomSwitches = { flashOn: false, boostsOn: false };

/** The event's two switches the room follows; null until they are known, and nothing that depends on one shows. */
function useSwitches(api: string): RoomSwitches | null {
  const { state } = useEventRead(api, readRoomSwitches, api);
  if (state.kind === "ready") {
    return state.value;
  }
  return state.kind === "failed" ? ALL_ON : null;
}

const NO_QUESTS: readonly RoomQuest[] = [];
const ON_ITS_WAY = { state: { kind: "loading" }, reload: () => undefined } as const;

/** What the room knows: its numbers, every quest with what can be done about it, and what runs right now. */
function useRoom({ language, ...ids }: Place, open: boolean) {
  const api = eventApi(ids);
  const control = useControlView(language, `${api}/control`);
  const list = useEventRead(`${api}/quests`, readQuestList, api, QUESTS_REFRESH_MS);
  const switches = useSwitches(api);
  const { flashOn, boostsOn } = switches ?? NOT_READ;
  // Every answer brings the time along, so a quest that was just launched runs at once.
  const now = Math.max(useNow() ?? 0, control.updatedAt ?? 0);
  const quests =
    list.state.kind === "ready" ? roomQuests(list.state.value, { open, flashOn }, now) : NO_QUESTS;
  const running = useRunning(api, quests, switches, { open, now });
  return {
    api,
    control,
    now,
    quests,
    boostsOn,
    running: running ?? [],
    /** The quests stand under what runs, so they wait until that is known: nothing moves under a finger. */
    list: running === null ? ON_ITS_WAY : list,
  };
}

const NONE = {};

/** The room while the event runs, and as something to read once it is over. */
function Room({ place, open }: Readonly<{ place: Place; open: boolean }>) {
  const { language } = place;
  const pages = eventPages(place);
  const owner = useEventInfo()?.owner === true;
  const address = useDrawerAddress();
  const { api, control, now, quests, boostsOn, running, list } = useRoom(place, open);
  const { view } = control;
  const actions = useRoomActions(language, api, view?.behind ?? NONE);
  const votes = (one: RoomQuest) => address.editHref(votesOf(one));
  const shared = { language, api, now };
  return (
    <>
      <Numbers place={place} control={control} now={now} />
      <RunningNow {...shared} running={running} actions={actions} votes={votes} owner={owner} />
      {open ? <QuickActions language={language} boostsOn={boostsOn} address={address} /> : null}
      <Panes
        language={language}
        quests={
          <Awaited language={language} read={list}>
            <RoomQuests
              language={language}
              pages={pages}
              quests={quests}
              view={view}
              actions={actions}
              votes={votes}
            />
          </Awaited>
        }
        feed={(grown) => <Latest language={language} view={view} grown={grown} />}
      />
      <Evening now={now} />
      <RoomDrawers
        {...shared}
        address={address}
        pages={pages}
        open={open}
        quests={quests}
        actions={actions}
      />
      {actions.dialogs}
    </>
  );
}

/** What can be done with the event itself while it runs, behind the room's "⋯". */
function RoomMenu({ info }: Readonly<{ info: EventInfo }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { line, dialog } = useEndEvent(info);
  return (
    <>
      <RowMenu language={language} title={t("control.title")} items={[line]} />
      {dialog}
    </>
  );
}

/**
 * The live control room (T-603): the evening in numbers, what runs right now, every quest with what the team can do about
 * it, and who just finished what. Everything is done from here without leaving it (FR-1025 to FR-1027).
 */
export function ControlRoom(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const info = useEventInfo();
  const stage = roomStage(info?.facts?.statusNow);
  const { edit } = useDrawerAddress();
  return (
    <Stack>
      <PageHeader
        compact
        title={t("control.title")}
        primary={
          stage === "live" ? (
            <Button variant="primary" onClick={() => edit("announce")}>
              <Icon name="megaphone" />
              {t("studio.announce")}
            </Button>
          ) : undefined
        }
        menu={stage === "live" && info?.owner === true ? <RoomMenu info={info} /> : undefined}
      />
      {stage === "before" ? (
        <NotYet place={place} />
      ) : (
        <Room place={place} open={stage === "live"} />
      )}
    </Stack>
  );
}
