import { isMeetCode } from "#src/event/meet.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import type { Stamped } from "#src/event/passport.ts";
import { findQuest, type CompletionAnswer, type QuestsView } from "#src/event/quests-api.ts";
import type { Revealed } from "#src/event/reveal.ts";
import { readScan, stepIdOf } from "#src/event/scan.ts";
import { inviteTokenOf } from "#src/operator/station.ts";

/** What the scanner does with a code that passed its gate. */
export type ScanDecision =
  /** A personal operator code (T-204): its confirm screen. */
  | Readonly<{ kind: "invite"; token: string }>
  /** Not a Questify code: said once, with a warning buzz. */
  | Readonly<{ kind: "other" }>
  /** A join link: the join card. */
  | Readonly<{ kind: "join"; code: string }>
  /** Send it: `id` is the quest's, a passport step's, a hidden category's, or "meet" for another player's code. */
  | Readonly<{ kind: "read"; id: string; token: string }>;

/** Reads a camera code into what the scanner does with it; `extraOrigin` is the one extra web origin of this build. */
export function scanDecision(data: string, extraOrigin: string | null): ScanDecision {
  const invite = inviteTokenOf(data);
  if (invite !== null) {
    return { kind: "invite", token: invite };
  }
  const scan = readScan(data, extraOrigin);
  switch (scan.kind) {
    case "other":
      return { kind: "other" };
    case "join":
      return { kind: "join", code: scan.code };
    case "meet":
      return { kind: "read", id: "meet", token: scan.code };
    case "step":
      return { kind: "read", id: scan.stepId, token: scan.token };
    case "reveal":
      return { kind: "read", id: scan.categoryId, token: scan.token };
    default:
      return { kind: "read", id: scan.questId, token: scan.token };
  }
}

/** A code on its way to the server; `id` is what it is for, as far as the code itself says. */
export type ReadCode = Readonly<{
  id: string;
  token: string;
  /** It was read from a tag, with the sticker's own number when the phone could tell. */
  tag?: Readonly<{ uid: string | null }>;
}>;

/** What the server says about a code: a payment, a passport's stamp, a hidden stage, or why it did not count. */
export type ScanAnswer =
  | Extract<CompletionAnswer, { kind: "completed" }>
  | Stamped
  | Revealed
  | Refused;

/**
 * Where a scan stands (FR-406): the camera looks for a code; the server is asked about one; what came of it, until the
 * player goes on. A lost answer can be asked for again with the same key, so it never pays twice.
 */
export type ScanStep =
  | Readonly<{ kind: "aiming" }>
  | Readonly<{ kind: "checking"; code: ReadCode }>
  /** It paid, and its seal has the screen (`useAward`). */
  | Readonly<{ kind: "won"; code: ReadCode }>
  | Stamped
  | Revealed
  | Readonly<{ kind: "refused"; answer: Refused }>
  | Readonly<{ kind: "lost"; code: ReadCode }>;

export type ScanEvent =
  | Readonly<{ type: "read"; code: ReadCode }>
  | Readonly<{ type: "answered"; answer: ScanAnswer }>
  | Readonly<{ type: "retry" }>
  | Readonly<{ type: "again" }>;

function answered(code: ReadCode, answer: ScanAnswer): ScanStep {
  switch (answer.kind) {
    case "completed":
      return { kind: "won", code };
    case "stamped":
    case "revealed":
      return answer;
    case "network":
      return { kind: "lost", code };
    default:
      return { kind: "refused", answer };
  }
}

/** The one step each event belongs to; anywhere else it comes too late or too early, and changes nothing. */
const FITS = {
  read: "aiming",
  answered: "checking",
  retry: "lost",
} as const;

/** Moves a scan on. */
export function scanStep(step: ScanStep, event: ScanEvent): ScanStep {
  if (event.type === "again") return step.kind === "checking" ? step : { kind: "aiming" };
  if (step.kind !== FITS[event.type]) return step;
  if (event.type === "read") return { kind: "checking", code: event.code };
  if (!("code" in step)) return step;
  return event.type === "retry"
    ? { kind: "checking", code: step.code }
    : answered(step.code, event.answer);
}

/**
 * How an answer feels at once: a step on the way, or nothing gained. Null where something else speaks: a seal and a
 * found stage come with their own sound and buzz, and a lost answer is no answer.
 */
export function feelOf(answer: ScanAnswer): "good" | "bad" | null {
  switch (answer.kind) {
    case "stamped":
      return "good";
    case "revealed":
      return answer.fresh ? null : "good";
    case "completed":
    case "network":
      return null;
    default:
      return "bad";
  }
}

/** The quest a completion names (a meet or a station code names its own), else the id the code held. */
export function answerQuestId(answer: object, id: string): string {
  return "questId" in answer && typeof answer.questId === "string" ? answer.questId : id;
}

/** The kind of quest a code is for, as far as the phone knows before the answer: the outline waits for that seal. */
export function kindOf({ id, token }: ReadCode, quests: QuestsView | null): string | undefined {
  if (isMeetCode(token)) return "meet";
  if (stepIdOf(token) !== null) return "passport";
  return findQuest(quests?.categories ?? [], id)?.type;
}

/** The code that was answered last, and when the camera last saw it. */
export type Held = Readonly<{ data: string; at: number }>;

/** Longer than a camera needs to start. */
const AWAY_MS = 2500;

/**
 * Whether the camera still sees the code that was just answered: "Scan another" is pressed in front of it. It counts as
 * new again once it has been out of the picture for a moment.
 */
export const stillHeld = (held: Held | null, data: string, now: number): boolean =>
  held !== null && held.data === data && now - held.at < AWAY_MS;
