import type { MessageKey } from "@questify/shared";
import type { EventStatus } from "#src/lib/events.ts";
import { flashStateOf, type FlashState } from "#src/lib/flash.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { pollStateOf, type PollState } from "#src/lib/polls.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";

/**
 * What the control room can do with each quest while people play (FR-1025, FR-1026, FR-1748). The server decides; this
 * only leaves out what it would refuse.
 */

/** Before the event there is nothing to control yet, and after it only something to read. */
export type RoomStage = "before" | "live" | "over";

const STAGE: Readonly<Record<EventStatus, RoomStage>> = {
  draft: "before",
  scheduled: "before",
  live: "live",
  ended: "over",
  archived: "over",
};

/** Where the room stands with the event; one whose state could not be read is left open, and the server decides. */
export const roomStage = (status: EventStatus | undefined): RoomStage =>
  status === undefined ? "live" : STAGE[status];

/** Older than this, the numbers say from when they are: one answer that got lost is nothing to report. */
const LATE_MS = 15_000;

/** When the numbers are from, once new ones have stopped coming; null while they are fresh. */
export const lateSince = (
  { failed, updatedAt }: Readonly<{ failed: boolean; updatedAt: number | null }>,
  now: number,
): number | null => (failed && updatedAt !== null && now - updatedAt > LATE_MS ? updatedAt : null);

/** What starts and ends a quest with a clock of its own: a flash quest, a live poll. */
export type TimedAction = "launch" | "end" | "send" | "close";
/** What a team changes about any quest. */
export type SwitchAction = "pause" | "resume" | "skip" | "unskip";

/** The event's quests as the room reads them, and the one that is pinned as Up next. */
export type QuestList = Readonly<{
  categories: readonly CategoryView[];
  focusQuestId: string | null;
}>;

/** The answer of `GET …/quests`; undefined for anything else. */
export function readQuestList(body: unknown): QuestList | undefined {
  if (!isRecord(body) || !Array.isArray(body["categories"])) {
    return undefined;
  }
  const focus = body["focusQuestId"];
  return {
    categories: body["categories"] as readonly CategoryView[],
    focusQuestId: typeof focus === "string" ? focus : null,
  };
}

/** One quest of the room: where it stands, and what can be done with it now. */
export type RoomQuest = Readonly<{
  quest: QuestView;
  flash: FlashState | null;
  poll: PollState | null;
  pinned: boolean;
  /** The team hides it. A flash quest or a live poll that waits for its start says that instead. */
  hidden: boolean;
  /** The one action its row shows: the next step of a quest with a clock of its own. */
  first: TimedAction | null;
  /** The pin can be set or taken off. */
  pins: boolean;
  /** The rest, in the order its menu shows them. */
  switches: readonly SwitchAction[];
}>;

/** What the room itself allows: nothing once the event is over, and no flash quests while their switch is off. */
export type RoomRules = Readonly<{ open: boolean; flashOn: boolean }>;

const FLASH_STEP: Readonly<Partial<Record<FlashState, TimedAction>>> = {
  draft: "launch",
  running: "end",
};
const POLL_STEP: Readonly<Partial<Record<PollState, TimedAction>>> = {
  draft: "send",
  open: "close",
};

function stepOf(
  flash: FlashState | null,
  poll: PollState | null,
  { open, flashOn }: RoomRules,
): TimedAction | null {
  if (!open) {
    return null;
  }
  if (poll !== null) {
    return POLL_STEP[poll] ?? null;
  }
  return flash !== null && flashOn ? (FLASH_STEP[flash] ?? null) : null;
}

/** Only a step of an ordered category holds others back, so only such a step can be skipped. */
function switchesOf(quest: QuestView, step: boolean): readonly SwitchAction[] {
  const skipped = quest.skipped === true;
  return [
    quest.paused === true ? "resume" : "pause",
    ...(skipped ? (["unskip"] as const) : step ? (["skip"] as const) : []),
  ];
}

/** Every quest of the event in the order players see, with what can be done with it at `now`. */
export function roomQuests(
  { categories, focusQuestId }: QuestList,
  rules: RoomRules,
  now: number,
): readonly RoomQuest[] {
  return categories.flatMap(({ orderMode, quests }) =>
    quests.map((quest) => {
      const flash = flashStateOf({ ...quest, flash: quest.flash === true }, now);
      const poll = pollStateOf(quest, now);
      const timed = flash !== null || poll !== null;
      return {
        quest,
        flash,
        poll,
        pinned: quest.id === focusQuestId,
        hidden: !quest.visible && !timed,
        first: stepOf(flash, poll, rules),
        pins: rules.open,
        switches: rules.open ? switchesOf(quest, orderMode === "in_order" && !timed) : [],
      };
    }),
  );
}

/** A chip beside a quest's name: what it says, and the moment it tells. */
export type RoomChip = Readonly<{
  says: MessageKey;
  tone: "neutral" | "info" | "success" | "warning";
  at: string | null;
}>;

const FLASH_CHIP = {
  draft: { says: "liveOps.flashDraft", tone: "neutral" },
  scheduled: { says: "liveOps.flashFrom", tone: "info" },
  running: { says: "liveOps.flashUntil", tone: "success" },
  ended: { says: "liveOps.flashOver", tone: "neutral" },
} as const satisfies Record<FlashState, Omit<RoomChip, "at">>;

const POLL_CHIP = {
  draft: { says: "liveOps.pollDraft", tone: "neutral" },
  open: { says: "liveOps.pollUntil", tone: "success" },
  closed: { says: "liveOps.pollOver", tone: "neutral" },
} as const satisfies Record<PollState, Omit<RoomChip, "at">>;

/** Where a quest with a clock of its own stands. */
function clockChip({ quest, flash, poll }: RoomQuest): readonly RoomChip[] {
  if (poll !== null) {
    return [{ ...POLL_CHIP[poll], at: quest.closesAt }];
  }
  return flash === null
    ? []
    : [{ ...FLASH_CHIP[flash], at: flash === "scheduled" ? quest.opensAt : quest.closesAt }];
}

/** The chips of one quest: its clock first, then what the team has done with it. A quest as usual has none. */
export function chipsOf(one: RoomQuest): readonly RoomChip[] {
  const { quest, pinned, hidden } = one;
  const done: readonly (readonly [boolean, Omit<RoomChip, "at">])[] = [
    [pinned, { says: "quests.pinned", tone: "info" }],
    [quest.paused === true, { says: "control.quests.paused", tone: "warning" }],
    [quest.skipped === true, { says: "control.quests.skipped", tone: "neutral" }],
    [hidden, { says: "quests.hidden", tone: "neutral" }],
  ];
  return [
    ...clockChip(one),
    ...done.flatMap(([holds, chip]) => (holds ? [{ ...chip, at: null }] : [])),
  ];
}

/** The event's own switches the room follows: flash quests and double points are only there while theirs is on. */
export type RoomSwitches = Readonly<{ flashOn: boolean; boostsOn: boolean }>;

/** The switches in the answer about the event; one that an older API does not send is on. */
export function readRoomSwitches(body: unknown): RoomSwitches | undefined {
  const event = isRecord(body) ? body["event"] : undefined;
  return isRecord(event)
    ? { flashOn: event["flashQuests"] !== false, boostsOn: event["boosts"] !== false }
    : undefined;
}

/** What the filters over the quests show. A flash quest or a poll that is over is a quest like any other then. */
export const ROOM_SHOWS = ["all", "flash", "poll", "paused", "skipped", "hidden"] as const;
export type RoomShow = (typeof ROOM_SHOWS)[number];

const SHOWS: Readonly<Record<RoomShow, (one: RoomQuest) => boolean>> = {
  all: () => true,
  flash: ({ flash }) => flash !== null && flash !== "ended",
  poll: ({ poll }) => poll !== null && poll !== "closed",
  paused: ({ quest }) => quest.paused === true,
  skipped: ({ quest }) => quest.skipped === true,
  hidden: ({ hidden }) => hidden,
};

/** Whether the chosen filter shows a quest; a filter this page does not know shows all of them. */
export const roomShows = (show: string, one: RoomQuest): boolean =>
  (SHOWS[show as RoomShow] ?? SHOWS.all)(one);

/** What cannot be taken back, or takes something from players: it is red, and so is its question. */
export const takesAway = (action: TimedAction | SwitchAction): boolean =>
  action === "end" || action === "close" || action === "pause" || action === "skip";
