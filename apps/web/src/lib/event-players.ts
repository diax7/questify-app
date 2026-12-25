import type { EventStatus } from "#src/lib/events.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Bilingual } from "#src/lib/quests.ts";
import type { Page } from "#src/lib/use-pages.ts";

export type PlayerStatus = "pending" | "active" | "left" | "removed" | "banned" | "declined";

/** One answer of the join card. */
export type JoinAnswer = Readonly<{
  fieldId: string;
  kind: string;
  label: Bilingual;
  value: string;
  /** A choice field's answer as its option's labels (T-220). */
  choice: Bilingual | null;
}>;

/** One person of the event as its team sees them (`GET …/players`): what the join card discloses, and no more. */
export type EventPlayer = Readonly<{
  /** The enrollment: the person in this event. */
  id: string;
  /** Null for a deleted account (T-217). */
  username: string | null;
  /** The character they wear, and the frame around it: null when none is worn. */
  avatar: string;
  frame: string | null;
  status: PlayerStatus;
  score: number;
  joinedAt: string | null;
  answers: readonly JoinAnswer[];
  /** The oldest open case about them (T-209). */
  openFlag: string | null;
  /** The owner paused what they can redeem (FR-518). */
  redeemPaused: boolean;
  /** A rehearsal account (T-211): erased when the event goes live. */
  rehearsal: boolean;
}>;

const STATUSES: readonly string[] = ["pending", "active", "left", "removed", "banned", "declined"];

const textOf = (value: unknown): string | null => (typeof value === "string" ? value : null);

const answersOf = (value: unknown): readonly JoinAnswer[] =>
  Array.isArray(value)
    ? value.map((answer) => ({ choice: null, ...(answer as Omit<JoinAnswer, "choice">) }))
    : [];

function playerOf(value: unknown): EventPlayer | undefined {
  if (
    !isRecord(value) ||
    typeof value["enrollmentId"] !== "string" ||
    !STATUSES.includes(String(value["status"])) ||
    typeof value["score"] !== "number"
  ) {
    return undefined;
  }
  return {
    id: value["enrollmentId"],
    username: textOf(value["username"]),
    avatar: textOf(value["avatar"]) ?? "",
    frame: textOf(value["frame"]),
    status: value["status"] as PlayerStatus,
    score: value["score"],
    joinedAt: textOf(value["joinedAt"]),
    answers: answersOf(value["answers"]),
    openFlag: textOf(value["openFlag"]),
    redeemPaused: value["redeemPaused"] === true,
    rehearsal: value["rehearsal"] === true,
  };
}

/** The answer about one person of the event; undefined for another shape. */
export const readPlayer = (body: unknown): EventPlayer | undefined =>
  isRecord(body) ? playerOf(body["player"]) : undefined;

/** One answer of the event's list of people; undefined for another shape. */
export function readPlayers(body: unknown): Page<EventPlayer, null> | undefined {
  if (!isRecord(body) || !Array.isArray(body["players"])) {
    return undefined;
  }
  const rows = body["players"].map(playerOf);
  return rows.every((row) => row !== undefined)
    ? { rows, next: textOf(body["nextCursor"]), extra: null }
    : undefined;
}

/** The most characters of a username the search takes. */
const NAME_MAX = 30;

/** A username as it is searched for: without the @ and the spaces somebody typed around it. */
export const nameTyped = (typed: string): string =>
  typed.trim().replace(/^@/u, "").slice(0, NAME_MAX);

/** Where the event's people are read: all of them, those with an open case, those whose username starts with `name`. */
export function playersPath(api: string, name: string, flagged = false): string {
  const query = new URLSearchParams({
    ...(flagged ? { status: "flagged" } : {}),
    ...(name === "" ? {} : { q: name }),
  });
  return query.size === 0 ? `${api}/players` : `${api}/players?${query.toString()}`;
}

/** Whether this is somebody's whole username; the same letters in capitals are the same name. */
const isCalled = ({ username }: Pick<EventPlayer, "username">, name: string): boolean =>
  username?.toLowerCase() === name.toLowerCase();

/** Those found for an earlier text who fit the one typed now as well: they stay in sight until its own answer is there. */
export const stillFitting = (rows: readonly EventPlayer[], name: string): readonly EventPlayer[] =>
  rows.filter(({ username }) => username?.toLowerCase().startsWith(name.toLowerCase()) === true);

/** Whom a typed name means without choosing from the list: the only one found for it, or whoever is called exactly that. */
export const meantBy = (rows: readonly EventPlayer[], name: string): EventPlayer | undefined =>
  rows.length === 1 ? rows[0] : rows.find((row) => isCalled(row, name));

/** They wait for the team, or were turned down: the team can still let them in, and nothing else is true of them yet. */
export const isOutside = ({ status }: Pick<EventPlayer, "status">): boolean =>
  status === "pending" || status === "declined";

/** Points can be given to whoever plays now: a player while the event is live, a rehearsal account until it starts. */
export function mayReceive(
  { status, rehearsal }: Pick<EventPlayer, "status" | "rehearsal">,
  now: EventStatus | undefined,
): boolean {
  const plays = rehearsal ? now === "draft" || now === "scheduled" : now === "live";
  return status === "active" && plays;
}

/** What the owner can do about somebody who is in: ban them, lift the ban, or neither for one who left or was removed. */
export function banOf({ status }: Pick<EventPlayer, "status">): "ban" | "lift" | null {
  if (status === "active") {
    return "ban";
  }
  return status === "banned" ? "lift" : null;
}
