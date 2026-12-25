import {
  OPERATOR_QUIET_MINUTES,
  OPERATOR_RECENT_FIRST,
  OPERATOR_RECENT_MAX,
  STAFF_BRIEFING_BODY_MAX,
  STAFF_BRIEFING_FIELDS,
  STAFF_BRIEFING_TITLE_MAX,
  operatorActivitySchema,
  staffBriefingTextIssue,
  type Language,
  type MessageKey,
  type OperatorAction,
  type OperatorActivity,
  type OperatorActivityRow,
  type OperatorRecent,
  type StaffBriefingBody,
  type StaffBriefingField,
  type StaffBriefingIssue,
} from "@questify/shared";
import { problemIn } from "#src/lib/announcements.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { isolate, type Translate } from "#src/lib/language.ts";
import { handleIn } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";

/** `GET …/operators/activity`; undefined when the answer is not that shape. */
export const readActivity = (body: unknown): OperatorActivity | undefined =>
  operatorActivitySchema.safeParse(body).data;

/** The "View more" steps of the latest-actions card: the first page, a longer one, the most the read gives. */
const RECENT_STEPS: readonly number[] = [OPERATOR_RECENT_FIRST, 25, OPERATOR_RECENT_MAX];

/** The next size of the latest-actions list, or null when it is already the longest. */
export function nextRecent(current: number): number | null {
  return RECENT_STEPS.find((step) => step > current) ?? null;
}

const ACTION_KEYS: Readonly<Record<OperatorAction, MessageKey>> = {
  scan: "operatorActivity.action.scan",
  check_in: "operatorActivity.action.checkIn",
  award: "operatorActivity.action.award",
  hand_over: "operatorActivity.action.handOver",
  cancel: "operatorActivity.action.cancel",
  review: "operatorActivity.action.review",
  answer: "operatorActivity.action.answer",
};

/** The name of an operator action. */
export const actionKey = (action: OperatorAction): MessageKey => ACTION_KEYS[action];

/** The same as the beginning of a line that goes on: "Handed over: Coffee". */
const DID_KEYS: Readonly<Record<OperatorAction, MessageKey>> = {
  scan: "liveOps.did.scan",
  check_in: "liveOps.did.checkIn",
  award: "liveOps.did.award",
  hand_over: "liveOps.did.handOver",
  cancel: "liveOps.did.cancel",
  review: "liveOps.did.review",
  answer: "liveOps.did.answer",
};

/** What an action was about: the prize that changed hands, or the quest of the station; null for neither. */
function itemOf(act: OperatorRecent, language: Language): string | null {
  const prize = { ar: act.rewardAr ?? null, en: act.rewardEn ?? null };
  if (prize.ar !== null || prize.en !== null) {
    return textFor(prize, language);
  }
  return act.questId === null ? null : textFor({ ar: act.titleAr, en: act.titleEn }, language);
}

/** One of the latest actions in a line: what was done, with what, and for whom ("Handed over: Coffee → @noura"). */
export function actSays(act: OperatorRecent, language: Language, t: Translate): string {
  const action = t(DID_KEYS[act.action]);
  const item = itemOf(act, language);
  const facts = item === null ? action : t("liveOps.rowAction", { action, name: isolate(item) });
  return act.player === undefined
    ? facts
    : t("liveOps.didFor", { facts, name: handleIn(act.player, language) });
}

/** Whole minutes from `lastAt` to the read's own time (the server's clock, not the browser's); null when never active. */
export function minutesQuiet(lastAt: string | null, asOf: string): number | null {
  if (lastAt === null) {
    return null;
  }
  const gap = new Date(asOf).getTime() - new Date(lastAt).getTime();
  return Math.max(0, Math.floor(gap / 60_000));
}

/** Whether an operator has done nothing for the quiet limit (30 minutes), or ever. */
export function isQuiet(row: Pick<OperatorActivityRow, "lastAt">, asOf: string): boolean {
  const quiet = minutesQuiet(row.lastAt, asOf);
  return quiet === null || quiet >= OPERATOR_QUIET_MINUTES;
}

/** The figures of the tiles: how many operators are active, and the event's scans, awards and hand-overs. */
export function summaryOf(rows: readonly OperatorActivityRow[], asOf: string) {
  return {
    active: rows.filter((row) => !isQuiet(row, asOf)).length,
    scansHour: rows.reduce((sum, row) => sum + row.scansHour, 0),
    scans: rows.reduce((sum, row) => sum + row.scans, 0),
    awards: rows.reduce((sum, row) => sum + row.awards, 0),
    handOvers: rows.reduce((sum, row) => sum + row.handOvers, 0),
  };
}

const ISSUE_KEYS: Readonly<Record<StaffBriefingIssue, MessageKey>> = {
  required: "briefing.issue.required",
  too_long: "briefing.issue.tooLong",
  looks_like_address: "briefing.issue.looksLikeAddress",
  looks_like_phone: "briefing.issue.looksLikePhone",
  control_characters: "briefing.issue.controlCharacters",
};

/** Why a field of a message to the operators cannot be sent, in words that take `{max}`. */
export const issueKey = (issue: StaffBriefingIssue): MessageKey => ISSUE_KEYS[issue];

/** The most characters a field of the message takes. */
export const messageMax = (field: StaffBriefingField): number =>
  field.startsWith("title") ? STAFF_BRIEFING_TITLE_MAX : STAFF_BRIEFING_BODY_MAX;

/** What is wrong with a field of the message as it stands, or null. */
export const messageProblem = (
  draft: StaffBriefingBody,
  field: StaffBriefingField,
): StaffBriefingIssue | null => problemIn(draft, field, staffBriefingTextIssue);

/** The field a refused message was refused for, and why; null for a refusal that is about none. */
export function refusedMessage(
  body: unknown,
): Readonly<{ field: StaffBriefingField; issue: StaffBriefingIssue }> | null {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const field = STAFF_BRIEFING_FIELDS.find((one) => one === details["field"]);
  const issue = Object.keys(ISSUE_KEYS).find((one) => one === details["issue"]);
  return field === undefined || issue === undefined
    ? null
    : { field, issue: issue as StaffBriefingIssue };
}
