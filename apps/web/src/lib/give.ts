import type { TeamSession } from "@questify/shared";
import { pointsOf, reasonOk } from "#src/lib/awards.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Bilingual } from "#src/lib/quests.ts";

/** Giving points by hand (FR-308, FR-1712): to one person, a list, everyone who finished a quest or came to a session. */
export const GIVE_TO = ["person", "list", "quest", "session"] as const;
export type GiveTo = (typeof GIVE_TO)[number];

/** Somebody of the event, as the form names them. */
export type Person = Readonly<{ enrollmentId: string; username: string | null; avatar?: string }>;

export type GiveDraft = Readonly<{
  to: GiveTo;
  person: Person | null;
  /** Usernames or mobile numbers, one for each line. */
  lines: string;
  /** The quest whose finishers get the points. */
  finished: string;
  session: string;
  /** What one person gets: points, or a quest as if they had finished it. */
  what: "points" | "quest";
  quest: string;
  points: string;
  reason: string;
}>;

export const blankGift = (person: Person | null): GiveDraft => ({
  to: "person",
  person,
  lines: "",
  finished: "",
  session: "",
  what: "points",
  quest: "",
  points: "",
  reason: "",
});

export type GiveField = "person" | "lines" | "finished" | "session" | "quest" | "points" | "reason";

/** Whether the points are typed: one person can get a quest instead. */
export const givesPoints = ({ to, what }: GiveDraft): boolean =>
  to !== "person" || what === "points";

const TARGET_MISSING: Readonly<Record<GiveTo, (draft: GiveDraft) => GiveField | null>> = {
  person: ({ person }) => (person === null ? "person" : null),
  list: ({ lines }) => (lines.trim() === "" ? "lines" : null),
  quest: ({ finished }) => (finished === "" ? "finished" : null),
  session: ({ session }) => (session === "" ? "session" : null),
};

/** The fields that cannot be sent as they are, from the top of the form down. */
export function giveProblems(draft: GiveDraft): readonly GiveField[] {
  const wrong: (GiveField | null)[] = [TARGET_MISSING[draft.to](draft)];
  if (givesPoints(draft)) {
    wrong.push(pointsOf(draft.points) === undefined ? "points" : null);
  } else {
    wrong.push(draft.quest === "" ? "quest" : null);
  }
  wrong.push(reasonOk(draft.reason) ? null : "reason");
  return wrong.filter((field) => field !== null);
}

/** Who a gift to many would reach, as the API checked it. */
export type Reached = Readonly<{
  count: number;
  /** Gifts already made to the same session: this one pays everybody again (T-505b). */
  earlier: number;
  matched: readonly Person[];
  inactive: readonly string[];
  notFound: readonly string[];
}>;

const textsOf = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((text): text is string => typeof text === "string") : [];

const isPerson = (value: unknown): value is Person =>
  isRecord(value) &&
  typeof value["enrollmentId"] === "string" &&
  typeof value["username"] === "string";

/** The answer of the check; undefined for another shape. */
export function readReached(body: unknown): Reached | undefined {
  if (!isRecord(body) || typeof body["count"] !== "number") {
    return undefined;
  }
  return {
    count: body["count"],
    earlier: typeof body["earlier"] === "number" ? body["earlier"] : 0,
    matched: Array.isArray(body["matched"]) ? body["matched"].filter(isPerson) : [],
    inactive: textsOf(body["inactive"]),
    notFound: textsOf(body["notFound"]),
  };
}

const targetOf = ({ to, finished, session }: GiveDraft) =>
  to === "quest" ? { questId: finished } : { sessionId: session };

/** What the API checks before a gift to many: the lines as typed, the quest or the session. */
export const checkBody = (draft: GiveDraft) =>
  draft.to === "list" ? { lines: draft.lines } : targetOf(draft);

/** The gift itself, once it was agreed to. `reached` is the check's answer for more than one person. */
export function giftOf(
  draft: GiveDraft,
  reached: Reached | null,
): Readonly<{ path: string; payload: object }> {
  const reason = draft.reason.trim();
  const points = pointsOf(draft.points);
  if (draft.to === "person") {
    return {
      path: `/players/${draft.person?.enrollmentId ?? ""}/awards`,
      payload: givesPoints(draft) ? { points, reason } : { questId: draft.quest, reason },
    };
  }
  const target =
    draft.to === "list"
      ? { enrollmentIds: (reached?.matched ?? []).map(({ enrollmentId }) => enrollmentId) }
      : targetOf(draft);
  return { path: "/bulk-awards", payload: { ...target, points, reason } };
}

/** The sessions a gift can go to, by name; undefined for another shape. */
export function readSessions(
  body: unknown,
): readonly Readonly<{ id: string; title: Bilingual }>[] | undefined {
  if (!isRecord(body) || !Array.isArray(body["sessions"])) {
    return undefined;
  }
  return (body["sessions"] as readonly TeamSession[]).map(({ id, titleAr, titleEn }) => ({
    id,
    title: { ar: titleAr, en: titleEn },
  }));
}
