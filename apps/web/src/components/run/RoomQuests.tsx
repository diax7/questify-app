"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { CSSProperties } from "react";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/run/run.module.css";
import { actionLabel, type RoomActions } from "#src/components/run/use-room-actions.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { questArt } from "#src/lib/art-meaning.ts";
import { dayTime, shortTime } from "#src/lib/clock.ts";
import { completionRate, mostDone, type ControlView } from "#src/lib/control-room.ts";
import { findsText } from "#src/lib/find-text.ts";
import { textFor } from "#src/lib/quests.ts";
import {
  chipsOf,
  ROOM_SHOWS,
  roomShows,
  takesAway,
  type RoomQuest,
  type RoomShow,
  type SwitchAction,
} from "#src/lib/room.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Badge, Meter, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { StateView } from "#src/ui/StateView.tsx";

const SHOWS = {
  all: "studio.list.all",
  flash: "quests.flash.badge",
  poll: "liveOps.livePoll",
  paused: "studio.list.paused",
  skipped: "control.quests.skipped",
  hidden: "studio.list.hidden",
} as const satisfies Record<RoomShow, string>;

const ICONS: Readonly<Record<SwitchAction, IconName>> = {
  pause: "pause",
  resume: "play",
  skip: "skip",
  unskip: "undo",
};

/** Where a quest stands, when that is not simply open. */
export function RoomChips({ language, one }: Readonly<{ language: Language; one: RoomQuest }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return chipsOf(one).map(({ says, tone, at }) => {
    const told = says === "liveOps.flashFrom" ? dayTime : shortTime;
    const time = at === null ? "" : told(new Date(at), Date.now(), zone, language);
    return (
      <Badge key={says} tone={tone}>
        {t(says, { time })}
      </Badge>
    );
  });
}

/** How many have finished it, and what share of everybody that is: the same columns in every row. */
function Done({
  language,
  id,
  view,
  beside,
}: Readonly<{
  language: Language;
  /** The quest's id. */
  id: string;
  view: ControlView;
  /** Whether a button stands in the row too: on a phone the bar gives it its room. */
  beside: boolean;
}>) {
  const t = useTranslator(language);
  const share = completionRate(view.done[id], view.counts.players);
  const count = formatNumber(view.done[id] ?? 0, language);
  const rate = formatNumber(share, language);
  const digits = formatNumber(mostDone(view), language).length;
  return (
    <span
      className={styles.done}
      data-beside={beside ? "" : undefined}
      style={{ "--digits": digits } as CSSProperties}
    >
      <ScreenReaderOnly>{t("control.quests.done", { count, rate })}</ScreenReaderOnly>
      <span aria-hidden="true">{t("liveOps.finishers")}</span>
      <strong aria-hidden="true">{count}</strong>
      <span aria-hidden="true">·</span>
      <span aria-hidden="true">{`${rate}%`}</span>
      <Meter share={share / 100} />
    </span>
  );
}

type Room = Readonly<{
  language: Language;
  /** The address of the event's pages. */
  pages: string;
  quests: readonly RoomQuest[];
  view: ControlView | null;
  actions: RoomActions;
  /** The address of a poll's votes. */
  votes: (quest: RoomQuest) => string;
}>;

/** Pin it as "Up next", open it for editing, and everything that can be switched about it now. */
function menuOf(
  one: RoomQuest,
  { pages, quests, actions }: Room,
  t: ReturnType<typeof useTranslator>,
): MenuItems {
  const { quest, pinned, pins, switches } = one;
  const before = quests.find((other) => other.pinned)?.quest.id ?? null;
  return [
    pins && {
      label: t(pinned ? "liveOps.unpin" : "quests.pin"),
      icon: "pin",
      select: () => void actions.pin(pinned ? null : quest.id, before),
    },
    pins && {
      label: t("studio.row.edit"),
      icon: "edit",
      href: `${pages}/quests?edit=${quest.id}`,
      changes: true,
    },
    ...switches.map((action) => ({
      label: t(actionLabel(action)),
      icon: ICONS[action],
      danger: takesAway(action),
      select: () => actions.act(action, quest),
    })),
  ];
}

/** The next step of a quest that has a clock of its own: launch it, end it, send or close its poll. */
function NextStep({
  language,
  actions,
  quest,
  action,
}: Readonly<{
  language: Language;
  actions: RoomActions;
  quest: RoomQuest["quest"];
  action: NonNullable<RoomQuest["first"]>;
}>) {
  const t = useTranslator(language);
  const label = t(actionLabel(action));
  return (
    <Button
      changes
      size="sm"
      variant={takesAway(action) ? "danger" : "secondary"}
      disabled={actions.busy}
      aria-label={t("liveOps.rowAction", { action: label, name: textFor(quest.title, language) })}
      onClick={() => actions.act(action, quest)}
    >
      {label}
    </Button>
  );
}

/** One quest while people play: how many finished it, its next step if it has a clock of its own, and the rest in its menu. */
function RoomRow({ one, room }: Readonly<{ one: RoomQuest; room: Room }>) {
  const { language, view, actions, votes } = room;
  const t = useTranslator(language);
  const { quest, first, poll } = one;
  return (
    <ListRow
      language={language}
      art={questArt(quest.type)}
      title={textFor(quest.title, language)}
      href={poll === "open" || poll === "closed" ? votes(one) : undefined}
      state={<RoomChips language={language} one={one} />}
      facts={[
        view === null ? null : (
          <Done key="done" language={language} id={quest.id} view={view} beside={first !== null} />
        ),
      ]}
      action={
        first === null ? undefined : (
          <NextStep language={language} actions={actions} quest={quest} action={first} />
        )
      }
      menu={menuOf(one, room, t)}
    />
  );
}

/** Every quest of the event in the order players see it, with what the team can do about it right now (FR-1025, FR-1026). */
export function RoomQuests(room: Room) {
  const { language, pages, quests } = room;
  const t = useTranslator(language);
  const list = useListFilter();
  if (quests.length === 0) {
    return (
      <StateView
        art="backpack"
        title={t("control.quests.empty")}
        action={
          <ButtonLink changes href={`${pages}/quests?new=1`}>
            {t("studio.empty.quests.action")}
          </ButtonLink>
        }
      />
    );
  }
  const found = quests.filter(({ quest: { title } }) =>
    findsText(list.query, [title.ar, title.en]),
  );
  const shown = found.filter((one) => roomShows(list.show, one));
  return (
    <>
      <ListToolbar
        language={language}
        list={list}
        total={quests.length}
        filters={ROOM_SHOWS.map((key) => ({
          key,
          label: t(SHOWS[key]),
          count: found.filter((one) => roomShows(key, one)).length,
        }))}
      />
      {shown.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <List ordered>
          {shown.map((one) => (
            <RoomRow key={one.quest.id} one={one} room={room} />
          ))}
        </List>
      )}
    </>
  );
}
