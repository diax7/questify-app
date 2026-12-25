import { MESSAGES, type LocalizedText } from "@questify/shared";
import type { MyEvent } from "#src/event/launch.ts";
import { answersFor, firstMissing, type Typed } from "#src/join/answers.ts";
import {
  seenBy,
  type Door,
  type DoorAnswer,
  type DoorCard,
  type Standing,
} from "#src/join/door.ts";
import { shownNotice, type Consent, type JoinOutcome } from "#src/join/join-api.ts";
import { pointAtMissing, refusalAmong, refusalOf, type Pointed } from "#src/join/pointed.ts";

/** Why there is no card to join with, by what a person can do next. */
export type Stop =
  | "not_found"
  | "gone"
  | "throttled"
  /** The event does not take this person, or not this way. */
  | "closed"
  /** It takes only people it has invited. */
  | "invited"
  /** It takes only emails of its own. */
  | "email"
  /** They are in it already, in the other role. */
  | "inside"
  /** Questify is being looked after. */
  | "paused";

/** The refusals that end here. Any other one is a problem, and the button stays for the next try. */
const ENDINGS: Readonly<Record<string, Stop | "over">> = {
  event_ended: "over",
  join_method_off: "closed",
  join_not_allowed: "closed",
  join_invite_only: "invited",
  join_declined: "closed",
  rehearsal_full: "closed",
  rehearsal_over: "closed",
  join_domain_required: "email",
  rehearsing: "inside",
  already_player: "inside",
  maintenance: "paused",
  not_found: "not_found",
  rehearsal_closed: "not_found",
};

/** A join that went through. */
export type Joined = Extract<JoinOutcome, { kind: "joined" }>;

export type DoorState = Readonly<{
  /** Undefined until the first answer. */
  answer: DoorAnswer | undefined;
  typed: Typed;
  pointed: Pointed | undefined;
  /** What came of the last try; the button stays. */
  problem: LocalizedText | null;
  /** The event is full: the button asks for a place on its waiting list (FR-1821). */
  full: boolean;
  /** The server will not make this join, and its words say why. */
  ending: Readonly<{ why: Stop | "over"; words: LocalizedText | null }> | undefined;
  /** Until when the same question would only be refused again; null when it may be asked at any time. */
  held: number | null;
  joined: Joined | undefined;
  busy: boolean;
}>;

export const AT_THE_DOOR: DoorState = {
  answer: undefined,
  typed: {},
  pointed: undefined,
  problem: null,
  full: false,
  ending: undefined,
  held: null,
  joined: undefined,
  busy: false,
};

export type DoorEvent =
  /** `now` is the phone's clock, from which a wait is counted. */
  | Readonly<{ type: "read"; answer: DoorAnswer; now: number }>
  | Readonly<{ type: "typed"; field: string; value: string }>
  /** A required field is still empty: nothing was sent. */
  | Readonly<{ type: "missing"; field: string }>
  | Readonly<{ type: "sent" }>
  | Readonly<{ type: "answered"; outcome: JoinOutcome; now: number }>
  /** The person does something about the refusal: it is put away, and the card has its button again. */
  | Readonly<{ type: "again" }>;

type Refused = Extract<JoinOutcome, { kind: "refused" }>;

/** While Questify is being looked after, a try within the minute would hear the same. */
const PAUSE_MS = 60_000;

function refused(state: DoorState, { code, problem }: Refused, now: number): DoorState {
  const why = Object.hasOwn(ENDINGS, code) ? ENDINGS[code] : undefined;
  if (why !== undefined)
    return {
      ...state,
      ending: { why, words: problem },
      held: why === "paused" ? now + PAUSE_MS : null,
    };
  return { ...state, problem, full: state.full || code === "event_full" };
}

const fieldsOf = ({ answer }: DoorState): readonly string[] =>
  answer?.kind === "card" ? answer.rules.fields.map((field) => field.id) : [];

function answered(before: DoorState, outcome: JoinOutcome, now: number): DoorState {
  const state = { ...before, busy: false, ending: undefined };
  switch (outcome.kind) {
    case "joined":
      return { ...state, joined: outcome };
    // The refusal leaves out what this event adds to its card, so nobody says yes to that one: it is read again, whole.
    case "stale":
      return { ...state, problem: MESSAGES["join.stale"] };
    case "invalid_answers":
      return { ...state, ...refusalAmong(refusalOf(outcome), fieldsOf(state)) };
    case "refused":
      return refused(state, outcome, now);
    case "network":
      return { ...state, problem: MESSAGES["join.network"] };
    case "signed_out":
      return state;
  }
}

/** What a person writes stands at once, and takes back what was said about that field. */
const typedInto = (state: DoorState, field: string, value: string): DoorState => ({
  ...state,
  typed: { ...state.typed, [field]: value },
  pointed: state.pointed?.field === field ? undefined : state.pointed,
});

/** A card that is there stays when reading it once more does not get through. */
const cameBack = (state: DoorState, answer: DoorAnswer, now: number): DoorState =>
  answer.kind === "network" && state.answer?.kind === "card"
    ? state
    : { ...state, answer, held: answer.kind === "throttled" ? now + answer.seconds * 1000 : null };

/** What happens to the card. Nothing here talks to the network. */
export function doorStep(state: DoorState, event: DoorEvent): DoorState {
  switch (event.type) {
    case "read":
      return cameBack(state, event.answer, event.now);
    case "typed":
      return typedInto(state, event.field, event.value);
    case "missing":
      return { ...state, pointed: pointAtMissing(event.field), problem: null };
    case "sent":
      return { ...state, busy: true, problem: null, pointed: undefined };
    case "answered":
      return answered(state, event.outcome, event.now);
    case "again":
      return { ...state, ending: undefined, problem: null };
  }
}

type Tap = Readonly<{ missing: string } | { consent: Consent }>;

/** What a tap on the button means: a field to fill in first, or yes to the card as it stands there. */
export function tapOf({ answer, typed, full }: DoorState): Tap | undefined {
  if (answer?.kind !== "card" || answer.card === null) return undefined;
  const { card, rules } = answer;
  const missing = firstMissing(rules.fields, typed);
  if (missing !== undefined) return { missing };
  return {
    consent: {
      cardVersion: card.version,
      nameNotice: shownNotice(card),
      answers: answersFor(rules.fields, typed),
      waitlist: full,
    },
  };
}

/** Where a person stands: before the gate, before it with a request, too late for it, or through it. */
export type Stage = "outside" | "waiting" | "queued" | "over" | "inside";

export type DoorView =
  | Readonly<{ kind: "loading" | "failed" }>
  | Readonly<{
      kind: "stop";
      stop: Stop;
      words: LocalizedText | null;
      eventId: string | null;
      /** Until when there is no use in trying again. */
      held: number | null;
    }>
  | Readonly<{ kind: "card"; card: DoorCard; stage: Stage }>;

const STAGES: Readonly<Record<Exclude<Standing, "guest" | "declined">, Stage>> = {
  member: "inside",
  waiting: "waiting",
  queued: "queued",
};

/**
 * Where a join left the person. A request is told by their own events once those know of it, because they hear of the
 * organizer's answer.
 */
function stageAfter(joined: Joined | undefined, standing: Standing): Stage | undefined {
  if (joined === undefined) return undefined;
  if (joined.status === "active") return "inside";
  if (standing !== "guest") return undefined;
  return joined.waitlisted ? "queued" : "waiting";
}

function cardView(
  { joined, ending, held }: DoorState,
  card: DoorCard,
  standing: Standing,
): DoorView {
  const at = (stage: Stage): DoorView => ({ kind: "card", card, stage });
  const stopped = (stop: Stop, words: LocalizedText | null): DoorView => ({
    kind: "stop",
    stop,
    words,
    eventId: card.face.id,
    held,
  });
  const after = stageAfter(joined, standing);
  if (after !== undefined) return at(after);
  if (ending !== undefined)
    return ending.why === "over" ? at("over") : stopped(ending.why, ending.words);
  if (standing === "declined") return stopped("closed", MESSAGES["eventHome.declined"]);
  if (standing !== "guest") return at(STAGES[standing]);
  return at(["ended", "archived"].includes(card.face.statusNow) ? "over" : "outside");
}

/** Whether the person stands before the gate with a request that somebody will answer. */
export const waits = (view: DoorView): boolean =>
  view.kind === "card" && (view.stage === "waiting" || view.stage === "queued");

/** What the screen shows. `mine` are the player's own events: undefined while they are read, null without them. */
export function viewOf(
  door: Door,
  state: DoorState,
  mine: readonly MyEvent[] | null | undefined,
): DoorView {
  if (state.answer === undefined || mine === undefined) return { kind: "loading" };
  const { answer, standing } = seenBy(mine ?? [], door, state.answer);
  if (answer.kind === "card") return cardView(state, answer, standing);
  // The way in needs a player: the sign-in opens over this one.
  if (answer.kind === "signed_out") return { kind: "loading" };
  if (answer.kind === "network") return { kind: "failed" };
  return { kind: "stop", stop: answer.kind, words: null, eventId: null, held: state.held };
}
