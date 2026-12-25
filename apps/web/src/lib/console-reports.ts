import {
  REPORT_OUTCOMES,
  flagsAnswerSchema,
  type CHEAT_FLAG_KINDS,
  type MessageKey,
  reportDetailSchema,
  reportQueueSchema,
  formatNumber,
  type FlagsAnswer,
  type Language,
  type ReportDetail,
  type ReportKind,
  type ReportOutcome,
  type ReportQueue,
  type ReportSnapshot,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import { translatorFor } from "#src/lib/language.ts";

/** The words of each flag kind and each outcome (message keys are camel case, the API's codes snake case). */
export const FLAG_KIND_KEYS = {
  shared_device: "console.flags.kind.sharedDevice",
  burst: "console.flags.kind.burst",
  far_from_venue: "console.flags.kind.farFromVenue",
  impossible_speed: "console.flags.kind.impossibleSpeed",
  minigame: "console.flags.kind.minigame",
  nfc_copy: "console.flags.kind.nfcCopy",
  device_integrity: "console.flags.kind.deviceIntegrity",
} as const satisfies Record<(typeof CHEAT_FLAG_KINDS)[number], MessageKey>;
export const OUTCOME_KEYS = {
  dismissed: "console.report.outcome.dismissed",
  unpublished: "console.report.outcome.unpublished",
  event_suspended: "console.report.outcome.eventSuspended",
  username_changed: "console.report.outcome.usernameChanged",
  player_banned: "console.report.outcome.playerBanned",
} as const satisfies Record<ReportOutcome, MessageKey>;

/** The console's moderation queue, unpublish and flags (T-705b; FR-1404, FR-1414). */
export const REPORTS_API = "/v1/admin/reports";
export const HOLDS_API = "/v1/admin/holds";
export const RELEASE_HOLD_API = `${HOLDS_API}/release`;
export const FLAGS_API = "/v1/admin/flags";

/** The queue, optionally of one kind. */
export const queuePath = (kind: ReportKind | ""): string =>
  kind === "" ? REPORTS_API : `${REPORTS_API}?kind=${kind}`;

/** One target's reports. */
export const targetPath = (kind: ReportKind, targetId: string): string =>
  `${REPORTS_API}/${kind}/${targetId}`;

export const resolvePath = (kind: ReportKind, targetId: string): string =>
  `${targetPath(kind, targetId)}/resolve`;

/** The console page of one target. */
export const targetPage = (language: Language, kind: ReportKind, targetId: string): string =>
  `/${language}/console/reports/${kind}/${targetId}`;

export const MODERATION_ADDRESSES_API = "/v1/admin/moderation-addresses";

/** Where urgent reports and ban appeals go; an unset one is the address Questify's mail comes from. */
export type ModerationAddresses = Readonly<{
  alertEmail: string | null;
  appealEmail: string | null;
  sendingAddress: string;
}>;

const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

export function readAddresses(body: unknown): ModerationAddresses | undefined {
  if (!isRecord(body) || typeof body["sendingAddress"] !== "string") {
    return undefined;
  }
  return {
    alertEmail: textOrNull(body["alertEmail"]),
    appealEmail: textOrNull(body["appealEmail"]),
    sendingAddress: body["sendingAddress"],
  };
}

/** How far a due time is from now, as minutes under two hours and hours from there; `late` once it passed. */
export function dueDistance(
  dueAt: string,
  now: number,
): Readonly<{ late: boolean; unit: "minutes" | "hours"; count: number }> {
  const minutes = Math.round((new Date(dueAt).getTime() - now) / 60_000);
  const size = Math.abs(minutes);
  return size >= 120
    ? { late: minutes < 0, unit: "hours", count: Math.round(size / 60) }
    : { late: minutes < 0, unit: "minutes", count: size };
}

/** "Due in 35 min" or "Overdue by 2 h", from the time the answer is due. */
export function dueText(
  dueAt: string,
  now: number,
  language: Language,
): Readonly<{ late: boolean; text: string }> {
  const t = translatorFor(language);
  const { late, unit, count } = dueDistance(dueAt, now);
  const time = t(unit === "hours" ? "console.reports.hours" : "console.reports.minutes", {
    count: formatNumber(count, language),
  });
  return { late, text: t(late ? "console.reports.overdueBy" : "console.reports.dueIn", { time }) };
}

/** Each reader answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readQueue(body: unknown): ReportQueue | undefined {
  const parsed = reportQueueSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

export function readDetail(body: unknown): ReportDetail | undefined {
  const parsed = reportDetailSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

export function readFlags(body: unknown): FlagsAnswer | undefined {
  const parsed = flagsAnswerSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** A pair of texts in the reader's language, or the other one when it has only that one; "" when it has none. */
export function inLanguage(
  pair: Readonly<{ ar?: string | undefined; en?: string | undefined }> | undefined,
  language: Language,
): string {
  const other: Language = language === "ar" ? "en" : "ar";
  return pair?.[language] ?? pair?.[other] ?? "";
}

/** What a snapshot is called in a list: its title, or @username for a player. */
export function snapshotLabel(snapshot: ReportSnapshot | null, language: Language): string {
  if (snapshot === null) {
    return "";
  }
  return snapshot.username === undefined
    ? inLanguage(snapshot.title, language)
    : `@${snapshot.username}`;
}

/**
 * What the open reports of a target can be closed with now: the action that was taken, once it was, and dismissing them
 * always. The API refuses an outcome whose action was not taken (T-705b).
 */
export function outcomesFor({
  kind,
  current,
  event,
  hold,
  player,
  reports,
}: Pick<
  ReportDetail,
  "kind" | "current" | "event" | "hold" | "player" | "reports"
>): readonly ReportOutcome[] {
  const same = (name: string | undefined) =>
    name?.toLowerCase() === current?.username?.toLowerCase();
  const renamed =
    kind === "username" &&
    current !== null &&
    !reports.some((report) => report.status === "open" && same(report.snapshot.username));
  const taken: Readonly<Record<ReportOutcome, boolean>> = {
    unpublished: hold !== null,
    event_suspended: kind !== "username" && event?.suspended === true,
    username_changed: renamed,
    player_banned: kind === "username" && player?.status === "banned",
    dismissed: true,
  };
  return REPORT_OUTCOMES.filter((outcome) => taken[outcome]).toSorted(
    (one, other) => Number(one === "dismissed") - Number(other === "dismissed"),
  );
}

/** Whether a target still says what was reported about it, so that one of the two texts is enough. */
export const saysTheSame = (one: ReportSnapshot | null, other: ReportSnapshot | null): boolean =>
  JSON.stringify([one?.title, one?.text, one?.username]) ===
  JSON.stringify([other?.title, other?.text, other?.username]);
