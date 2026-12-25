import {
  doorAnswerSchema,
  operatorSessionListSchema,
  toLocalInput,
  type MessageKey,
  type OperatorSession,
} from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import { fullNameOf } from "#src/event/full-name.ts";
import { removedOr, type Common, type Removed } from "#src/operator/answers.ts";
import { SCAN_LIMIT_MS } from "#src/operator/station-flow.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";

type Requester = Pick<Session, "request">;

/** A session the door can check players in to right now (an hour before the start until the end). */
export type DoorSession = OperatorSession;

/** From when to when, on the clock of the hall: whoever stands at the door knows the day and the city. */
export function doorTime(
  { startsAt, endsAt }: Pick<DoorSession, "startsAt" | "endsAt">,
  timeZone: string,
): string {
  const clock = (at: string) => toLocalInput(new Date(at), timeZone).slice(-"00:00".length);
  return `${clock(startsAt)}–${clock(endsAt)}`;
}

/**
 * The session to scan for before anyone has picked one: the one that was opened or, when none was, the only one there is.
 * One that was opened and is over is never another one: the next scan would be for a door nobody chose.
 */
export function doorFor(
  open: readonly DoorSession[],
  asked: string | undefined,
): DoorSession | undefined {
  if (asked !== undefined) return open.find(({ id }) => id === asked);
  return open.length === 1 ? open[0] : undefined;
}

/**
 * The door to stand at as soon as the page opens. One that was tapped is known from the list it was tapped in (`kept`), so
 * its camera and its name are there at once. The only one there is waits for what is open `now`: a list from an hour ago
 * may name another.
 */
export function firstDoor(
  now: readonly DoorSession[] | null,
  kept: readonly DoorSession[],
  asked: string | undefined,
): DoorSession | undefined {
  if (now !== null) return doorFor(now, asked);
  return asked === undefined ? undefined : doorFor(kept, asked);
}

export type DoorSessions =
  | Readonly<{ kind: "sessions"; sessions: readonly DoorSession[] }>
  | Removed
  | Common;

/**
 * The sessions the operator can check in to now; a removed operator gets `removed` (FR-905). A refusal says why there is
 * no door for them: the organizer turned the agenda off (T-505b), or this operator works at chosen quests only.
 */
export async function fetchDoorSessions(
  session: Requester,
  eventId: string,
): Promise<DoorSessions> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/sessions`,
  });
  if (answer.kind !== "ok") return removedOr(answer);
  const parsed = operatorSessionListSchema.safeParse(answer.body);
  return parsed.success
    ? { kind: "sessions", sessions: parsed.data.sessions }
    : { kind: "network" };
}

/** The colour the door shows, the words' key for what happened, and who it was. */
export type DoorResult = Readonly<{
  color: "green" | "orange" | "red";
  message: MessageKey;
  player: ScannedPlayer | null;
  /** The session's points the player holds (T-505b): shown as "+N" on a check-in or a repeat scan; 0 shows nothing. */
  points: number;
}>;

const OUTCOMES: Readonly<Record<string, Pick<DoorResult, "color" | "message">>> = {
  checked_in: { color: "green", message: "door.checkedIn" },
  already: { color: "orange", message: "door.already" },
  not_registered: { color: "red", message: "door.notRegistered" },
  too_early: { color: "red", message: "door.tooEarly" },
  ended: { color: "red", message: "door.ended" },
};

/** Why not, in the station's words where they say the same; any other reason shows the general "not possible here". */
const REFUSAL_MESSAGES: Readonly<Record<string, MessageKey>> = {
  invalid_code: "door.invalid",
  old_code: "operator.red.oldCode",
  not_in_event: "operator.red.notInEvent",
  enrollment_inactive: "operator.red.enrollmentInactive",
  self_scan: "operator.red.selfScan",
  ability_off: "operator.red.abilityOff",
  event_not_live: "door.notLive",
  feature_off: "door.agendaOff",
};

type Named = ReturnType<typeof doorAnswerSchema.parse>["player"];

/** Who the door's answer names, with the full name while the event shows it to its staff (T-615, FR-1842). */
const playerOf = (player: Named): ScannedPlayer | null =>
  player === null || player === undefined
    ? null
    : {
        username: player.username,
        avatar: player.avatar ?? "",
        fullName: fullNameOf(player.fullName),
      };

/** What the door's answer means: a walk-in is green with its own words; any refusal is red. */
export function doorResultOf(body: unknown): DoorResult | null {
  const parsed = doorAnswerSchema.safeParse(body);
  if (!parsed.success) return null;
  const { result, reason, walkIn, points } = parsed.data;
  const player = playerOf(parsed.data.player);
  if (result === "refused") {
    return {
      color: "red",
      message: REFUSAL_MESSAGES[reason ?? ""] ?? "door.refused",
      player,
      points: 0,
    };
  }
  const outcome = OUTCOMES[result];
  if (outcome === undefined) return null;
  const arrivedUnregistered = result === "checked_in" && walkIn === true;
  return {
    ...outcome,
    message: arrivedUnregistered ? "door.walkIn" : outcome.message,
    player,
    points,
  };
}

/**
 * What a scan that went out before without an answer means: it had counted then, so whoever stands here has only just
 * come in, and is not told that they came before.
 */
export const justIn = (result: DoorResult): DoorResult =>
  result.message === "door.already"
    ? { ...result, color: "green", message: "door.checkedIn" }
    : result;

export type DoorCheckIn = Readonly<{ kind: "result"; result: DoorResult }> | Removed | Common;

/** Checks the scanned player in to the session. Each call is its own request: a repeat is answered `already`. */
export async function checkInPlayer(
  session: Requester,
  sessionId: string,
  code: string,
): Promise<DoorCheckIn> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/sessions/${encodeURIComponent(sessionId)}/check-in`,
    body: { code },
    timeoutMs: SCAN_LIMIT_MS,
  });
  if (answer.kind !== "ok") return removedOr(answer);
  const result = doorResultOf(answer.body);
  return result === null ? { kind: "network" } : { kind: "result", result };
}
