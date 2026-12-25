import {
  formatNumber,
  type Inbox,
  type Language,
  type MessageKey,
  type Readiness,
  type ReadinessItem,
  type ReadinessKey,
  type ReadinessLine,
} from "@questify/shared";
import { questsDone, type ControlView } from "#src/lib/control-room.ts";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import { waitsIn } from "#src/lib/event-waiting.ts";
import type { EventStatus } from "#src/lib/events.ts";
import { placesBehind, waitingOn, type Waits } from "#src/lib/menu-rows.ts";
import type { ResultsState } from "#src/lib/prizes.ts";

/**
 * The event's own page answers one question at each point of the event's life: what is still missing, what needs me now,
 * what is left to close (docs/design/WEB_PARTS.md). These are its rules; the parts that draw them are in
 * `components/overview/`.
 */

/** The three faces of the page. */
export type Face = "before" | "live" | "after";

export const FACE: Readonly<Record<EventStatus, Face>> = {
  draft: "before",
  scheduled: "before",
  live: "live",
  ended: "after",
  archived: "after",
};

/**
 * Whether the page shows the last step of making the event: its look, where every choice is saved as it is made. Only a
 * draft has it. On a running event that would reach its players with no press on Save.
 */
export const showsLook = (
  asked: Pick<URLSearchParams, "get" | "has">,
  facts: Readonly<{ statusNow: EventStatus }> | null,
): boolean => facts?.statusNow === "draft" && (asked.has("made") || asked.get("step") === "look");

/** Something to do: the words of its button, and where it is done, after the event's own address. */
export type Step = Readonly<{ says: MessageKey; path: string }>;

// ---------------------------------------------------------------- before the launch

/** The heading of the activation line: the "Not activated yet" chip of every page of the event leads to it. */
export const ACTIVATION_ID = "activation-title";
/** The heading of "Try on your phone". */
export const TRY_ID = "rehearsal-title";

/** What each open line of the checklist asks for, as a verb and never as "Fix" (OD-28). */
const STEPS: Readonly<Partial<Record<ReadinessLine, Step>>> = {
  "dates.missing": { says: "studio.do.dates", path: "/details" },
  "dates.past": { says: "studio.do.dates", path: "/details" },
  "activation.none": { says: "studio.askQuestify", path: `#${ACTIVATION_ID}` },
  "activation.rejected": { says: "studio.askQuestify", path: `#${ACTIVATION_ID}` },
  "quests.none": { says: "studio.empty.quests.action", path: "/quests?new=1" },
  "quests.unplayable": { says: "studio.do.openQuests", path: "/quests" },
  "rewards.none": { says: "studio.empty.rewards.action", path: "/rewards?new=1" },
  "rewards.soldOut": { says: "studio.do.stock", path: "/rewards?edit=stock" },
  "desk.missing": { says: "studio.do.desk", path: "/rewards?edit=desk" },
  "operators.none": { says: "studio.empty.operators.action", path: "/operators?new=1" },
  "operators.one": { says: "studio.empty.operators.action", path: "/operators?new=1" },
  "join.emptyGuests": { says: "studio.do.guests", path: "/joining?edit=guests" },
  "rules.missing": { says: "studio.do.rules", path: "/prizes?edit=rules" },
  "bigScreen.unpaired": { says: "studio.do.screen", path: "/big-screen" },
  "devices.none": { says: "studio.empty.devices.action", path: "/devices?new=1" },
  "rehearsal.missing": { says: "studio.tryPhone", path: `#${TRY_ID}` },
  "branding.default": { says: "studio.do.look", path: "/design" },
};

/** The lines whose next press the API takes from the owner alone (its `owner` routes). */
const OWNERS_TURN: ReadonlySet<ReadinessKey> = new Set(["activation", "operators"]);

/** One line of the checklist, for the person who looks at it. */
export type CheckRow = Readonly<{
  item: ReadinessItem;
  /** What this person can do about it; null when it is done, someone else's turn, or nothing can be changed. */
  step: Step | null;
  /** Whose turn it is when it is not this person's. */
  waitsFor: "owner" | "questify" | null;
}>;

export type Checklist = Readonly<{
  /** Players cannot use the event without these. */
  needed: readonly CheckRow[];
  /** The event works, but someone should look. */
  check: readonly CheckRow[];
  ready: readonly CheckRow[];
  done: number;
  total: number;
}>;

function rowOf(item: ReadinessItem, owner: boolean): CheckRow {
  if (item.status === "done") {
    return { item, step: null, waitsFor: null };
  }
  if (item.line === "activation.pending") {
    return { item, step: null, waitsFor: "questify" };
  }
  return !owner && OWNERS_TURN.has(item.key)
    ? { item, step: null, waitsFor: "owner" }
    : { item, step: STEPS[item.line] ?? null, waitsFor: null };
}

/**
 * The checklist in its three groups. It offers nothing the person cannot do: a line that waits for Questify or for the
 * owner says so instead. The guided setup is a way through the list, not a line of it, so it is neither shown nor counted.
 */
export function checklistOf(
  { items }: Pick<Readiness, "items">,
  owner: boolean,
  readOnly = false,
): Checklist {
  const rows = items
    .filter((item) => item.key !== "setup")
    .map((item) => rowOf(item, owner))
    .map((row) => (readOnly ? { ...row, step: null } : row));
  const which = (status: ReadinessItem["status"]) =>
    rows.filter((row) => row.item.status === status);
  const ready = which("done");
  return {
    needed: which("blocking"),
    check: which("warning"),
    ready,
    done: ready.length,
    total: rows.length,
  };
}

export const isActivation = ({ item }: CheckRow): boolean => item.key === "activation";

/**
 * What the page's main button does before the launch: the first needed line this person can do, asking Questify last,
 * because Questify looks at the event as it then stands; after those, the first line worth a look. Null when nothing is
 * left for this person.
 */
export function nextRow({ needed, check }: Checklist): CheckRow | null {
  const mine = (rows: readonly CheckRow[]) => rows.filter((row) => row.step !== null);
  const must = mine(needed);
  return must.find((row) => !isActivation(row)) ?? must[0] ?? mine(check)[0] ?? null;
}

const SHARE: Step = { says: "studio.row.share", path: "/joining" };

/** The page's main button before the launch. Once a scheduled event has nothing left to do, its link is what is left. */
export const launchStep = (checklist: Checklist, status: EventStatus): Step | null =>
  nextRow(checklist)?.step ?? (status === "scheduled" ? SHARE : null);

// ---------------------------------------------------------------- while it runs

/** The page's main button while the event runs. */
export const ANNOUNCE: Step = { says: "studio.announce", path: "/announcements?new=1" };
/** Where the evening is run from: what Home offers first for the event that runs. */
export const CONTROL: Step = { says: "control.link", path: "/control" };
/** The rewards that run low or are gone, as the shop lists them: where the number of them leads. */
export const LOW_STOCK = "/rewards?show=low";

/** What can wait for the team, in the order it is answered: the Inbox's own order (`lib/inbox-queue.ts`). */
export const QUEUE_ORDER = ["prize", "request", "join", "flag", "submission"] as const;
export type QueueKind = (typeof QUEUE_ORDER)[number];

/** The most the overview lists; the rest is one press away, in the Inbox. */
export const QUEUE_ROWS = 6;
/** Home names the first two. */
export const HOME_QUEUE_ROWS = 2;

/** From this share of the player limit on, someone should know (the same mark the owner gets an email at). */
const LIMIT_NEAR = 0.8;

export const nearLimit = (players: number, limit: number | null): boolean =>
  limit !== null && limit > 0 && players >= limit * LIMIT_NEAR;

/** The evening's numbers as they are written, on the event's page and on Home. */
export type Evening = Readonly<{
  /**
   * Who is in the event now, as on the Players page; null while the numbers are on their way. "Joined" is another number:
   * everybody who ever did, also those who left.
   */
  players: string | null;
  playing: string | null;
  done: string | null;
  low: string | null;
  /** The most players the event takes, when there is a limit. */
  most: string | undefined;
  /** The event is close to that limit: somebody should know. */
  fills: boolean;
  /** A reward runs low, or is gone: somebody should know. */
  runsLow: boolean;
}>;

const ON_THEIR_WAY: Evening = {
  players: null,
  playing: null,
  done: null,
  low: null,
  most: undefined,
  fills: false,
  runsLow: false,
};

export function eveningOf(view: ControlView | null, language: Language): Evening {
  if (view === null) {
    return ON_THEIR_WAY;
  }
  const { counts, limit } = view;
  const number = (value: number) => formatNumber(value, language);
  return {
    players: number(counts.players),
    playing: number(counts.online),
    done: number(questsDone(view)),
    low: number(counts.lowStock),
    most: limit === null ? undefined : number(limit),
    fills: nearLimit(counts.players, limit),
    runsLow: counts.lowStock > 0,
  };
}

/** What the Inbox says is waiting, by kind. */
type Asked = Pick<Inbox, "tickets" | "joinRequests" | "submissions" | "flags">;

/** How much waits, by kind. Requests that Questify holds are not the team's to answer. */
export const waitingByKind = ({
  tickets,
  joinRequests,
  submissions,
  flags,
}: Asked): Readonly<Record<QueueKind, number>> => ({
  prize: tickets.prize,
  request: tickets.question + tickets.problem + tickets.report_player,
  join: joinRequests.pending,
  flag: flags,
  submission: submissions,
});

const INBOX = placesBehind(EVENT_PAGES, "inbox");

/**
 * The number on the Inbox: help, flagged cases and submissions, added up as the menu does it, so it is the same wherever it
 * stands (ADR-886). Who asks to join is counted with the players.
 */
export const inboxNumber = (waits: Waits): number => waitingOn(waits, INBOX);

/** The same number, straight from the Inbox's counts: for Home, which has no menu of the event beside it. */
export const inboxCount = (inbox: Asked): number => inboxNumber(waitsIn("inbox", inbox));

/** The API answers at most this many rows at once. */
const PAGE_MOST = 100;

/** One list to read for the queue, and how many of its rows there is room for. */
export type QueueRead = Readonly<{ kind: QueueKind; path: string; room: number }>;

/**
 * Where the oldest of each kind are read. Open requests come oldest first with the prize problems among them, so the read
 * for the others asks for that many more. Flagged players come newest first, so all of them are asked for.
 */
const READ_PATHS: Readonly<
  Record<QueueKind, (room: number, counts: Readonly<Record<QueueKind, number>>) => string>
> = {
  prize: (room) => `/tickets?status=open&kind=prize&limit=${room}`,
  request: (room, { prize }) => `/tickets?status=open&limit=${Math.min(PAGE_MOST, room + prize)}`,
  join: (room) => `/join-requests?limit=${room}`,
  submission: (room) => `/submissions?limit=${room}`,
  flag: (_room, { flag }) => `/flags?status=open&limit=${Math.min(PAGE_MOST, flag)}`,
};

/** The lists to read to fill the queue: only the kinds that wait, and only until its rows are full. */
export function queueReads(inbox: Asked, rows: number): readonly QueueRead[] {
  const counts = waitingByKind(inbox);
  const reads: QueueRead[] = [];
  let room = rows;
  for (const kind of QUEUE_ORDER) {
    if (counts[kind] > 0 && room > 0) {
      reads.push({ kind, path: READ_PATHS[kind](room, counts), room });
      room -= counts[kind];
    }
  }
  return reads;
}

/** One thing that waits, as the queue shows it. */
export type QueueRow = Readonly<{
  id: string;
  kind: QueueKind;
  /** When it was asked; null when the answer does not say. */
  at: string | null;
}>;

/** The queue: by kind in the order they are answered, the oldest first inside a kind, and no longer than its rows. */
export const queueOf = <Row extends QueueRow>(
  waiting: readonly Row[],
  rows: number,
): readonly Row[] =>
  waiting
    .toSorted(
      (one, other) =>
        QUEUE_ORDER.indexOf(one.kind) - QUEUE_ORDER.indexOf(other.kind) ||
        (one.at ?? "").localeCompare(other.at ?? ""),
    )
    .slice(0, rows);

// ---------------------------------------------------------------- after the end

export type Closing = Readonly<{
  /** Null while the results could not be read. */
  results: ResultsState | null;
  /** Everything nobody has collected yet, from the shop and for places; null while that could not be read. */
  uncollected: number | null;
  /** Whether a prize for a place is among them. */
  winnersWait: boolean;
  /** The Inbox's own number; null while that could not be read. */
  inbox: number | null;
}>;

/** Who looks at the event, and where it is in its life. */
type Looks = Readonly<{ owner: boolean; statusNow: EventStatus }>;

/** One line of the wrap-up. It ticks itself. */
export type WrapRow = Readonly<{
  key: "confirm" | "reveal" | "collect" | "inbox";
  done: boolean;
  /** How many are left, for a line that counts. */
  left: number;
  step: Step | null;
  /** Confirming and revealing are the owner's. */
  waitsFor: "owner" | null;
}>;

const CONFIRM: Step = { says: "studio.confirmResults", path: "/prizes" };
const REVEAL: Step = { says: "studio.reveal", path: "/prizes?edit=reveal" };
export const REPORT: Step = { says: "studio.menu.report", path: "/analytics/report" };

function resultRows(state: ResultsState, owner: boolean): readonly WrapRow[] {
  const confirmed = state === "confirmed" || state === "revealed";
  const revealed = state === "revealed";
  const waitsFor = (done: boolean) => (done || owner ? null : ("owner" as const));
  return [
    {
      key: "confirm",
      done: confirmed,
      left: 0,
      step: owner && !confirmed ? CONFIRM : null,
      waitsFor: waitsFor(confirmed),
    },
    {
      key: "reveal",
      done: revealed,
      left: 0,
      step: owner && confirmed && !revealed ? REVEAL : null,
      waitsFor: waitsFor(revealed),
    },
  ];
}

const countRow = (key: "collect" | "inbox", left: number, path: string): WrapRow => ({
  key,
  done: left === 0,
  left,
  step: left === 0 ? null : { says: "readiness.open", path },
  waitsFor: null,
});

/**
 * What is left to close, line by line. A line whose number could not be read is left out, never guessed. An archived event
 * is only looked at: the server takes nothing for it any more. The winners' page lists the prizes for places alone, so with
 * nothing but rewards from the shop left, Analytics says which.
 */
export function wrapUpOf(
  { results, uncollected, winnersWait, inbox }: Closing,
  { owner, statusNow }: Looks,
): readonly WrapRow[] {
  if (statusNow === "archived") {
    return [];
  }
  return [
    ...(results === null ? [] : resultRows(results, owner)),
    ...(uncollected === null
      ? []
      : [countRow("collect", uncollected, winnersWait ? "/prizes?edit=desk" : "/analytics")]),
    ...(inbox === null ? [] : [countRow("inbox", inbox, "/inbox")]),
  ];
}

/** The one button of an event in a list, from its state alone (OD-25). A draft's row opens its checklist. */
export const ROW_STEP: Readonly<Record<EventStatus, Step | null>> = {
  draft: null,
  scheduled: SHARE,
  live: CONTROL,
  ended: { says: "studio.results", path: "/prizes" },
  archived: REPORT,
};

/** What the page's main button does after the end: confirm, then reveal, both the owner's, then the report. */
export function closingStep(results: ResultsState | null, { owner, statusNow }: Looks): Step {
  if (!owner || statusNow === "archived") {
    return REPORT;
  }
  if (results === "open") {
    return CONFIRM;
  }
  return results === "confirmed" ? REVEAL : REPORT;
}
