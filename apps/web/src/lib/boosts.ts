import { toInstant, toLocalInput } from "@questify/shared";
import type { When } from "#src/components/run/WhenFields.tsx";
import { issuesOf } from "#src/lib/community.ts";
import { flashMinutesValid } from "#src/lib/flash.ts";

export type Bilingual = Readonly<{ ar: string | null; en: string | null }>;

/** A boost as the Boosts page reads it (`GET …/boosts`, T-307). */
export type Boost = Readonly<{
  id: string;
  categoryId: string;
  category: Bilingual;
  multiplier: number;
  startsAt: string;
  endsAt: string;
  /** For rehearsal accounts only, removed at go-live. */
  rehearsal: boolean;
  /** Edit and Delete stay open until a minute before the start, and never once it paid. */
  editable: boolean;
  paid: number;
}>;

export type BoostState = "scheduled" | "running" | "ended";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isText = (value: unknown): value is Bilingual =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

/** True when every named field of the record has this `typeof`. */
const allOfType = (
  value: Record<string, unknown>,
  type: "string" | "number" | "boolean",
  keys: readonly string[],
): boolean => keys.every((key) => typeof value[key] === type);

const isBoost = (value: unknown): value is Boost =>
  isRecord(value) &&
  allOfType(value, "string", ["id", "categoryId", "startsAt", "endsAt"]) &&
  isText(value["category"]) &&
  allOfType(value, "number", ["multiplier", "paid"]) &&
  allOfType(value, "boolean", ["rehearsal", "editable"]);

/** The boosts in the list's answer, or undefined when it is not that shape. */
export function boostsOf(body: unknown): readonly Boost[] | undefined {
  const list = isRecord(body) ? body["boosts"] : undefined;
  return Array.isArray(list) && list.every(isBoost) ? list : undefined;
}

/** Where a boost stands at `now`: not started, running, or ended (stopped included). */
export function boostStateOf(boost: Pick<Boost, "startsAt" | "endsAt">, now: number): BoostState {
  if (Date.parse(boost.startsAt) > now) {
    return "scheduled";
  }
  return Date.parse(boost.endsAt) > now ? "running" : "ended";
}

/** What the form of a boost holds: the category, now or a wall-clock start in the event's zone, and the minutes as typed. */
export type BoostDraft = Readonly<{
  categoryId: string;
  when: When;
  minutes: string;
}>;

export const blankBoost = (categoryId: string): BoostDraft => ({
  categoryId,
  when: { later: false, local: "" },
  minutes: "30",
});

/** A scheduled boost as the form edits it, its start in the event's zone. */
export function boostDraftOf(boost: Boost, timeZone: string): BoostDraft {
  return {
    categoryId: boost.categoryId,
    when: { later: true, local: toLocalInput(new Date(boost.startsAt), timeZone) },
    minutes: String(Math.round((Date.parse(boost.endsAt) - Date.parse(boost.startsAt)) / 60_000)),
  };
}

export type BoostField = "categoryId" | "startsAt" | "minutes";

const startOf = ({ when }: BoostDraft, timeZone: string): Date | null | undefined => {
  if (!when.later) {
    return null;
  }
  try {
    return toInstant(when.local, timeZone);
  } catch {
    return undefined;
  }
};

/** The fields the API would refuse, checked here first. */
export function boostProblems(draft: BoostDraft, timeZone: string): readonly BoostField[] {
  const wrong: BoostField[] = [];
  if (draft.categoryId === "") {
    wrong.push("categoryId");
  }
  if (startOf(draft, timeZone) === undefined) {
    wrong.push("startsAt");
  }
  if (draft.minutes.trim() === "" || !flashMinutesValid(Number(draft.minutes))) {
    wrong.push("minutes");
  }
  return wrong;
}

const FIELD_OF: Readonly<Record<string, BoostField>> = {
  categoryId: "categoryId",
  category: "categoryId",
  startsAt: "startsAt",
  outside_event: "startsAt",
  minutes: "minutes",
};

/** The fields a refused boost was refused for; empty for a refusal that is about none. */
export const refusedBoost = (body: unknown): readonly BoostField[] =>
  issuesOf(body).flatMap((issue) => FIELD_OF[issue] ?? []);

/** The body the API takes: the start as an instant read in the event's zone, or null for now. */
export function boostBodyOf(
  draft: BoostDraft,
  timeZone: string,
): Readonly<{ categoryId: string; startsAt: string | null; minutes: number }> {
  return {
    categoryId: draft.categoryId,
    startsAt: startOf(draft, timeZone)?.toISOString() ?? null,
    minutes: Number(draft.minutes),
  };
}

/** What runs now first, then what comes, soonest first, then what is over, latest first. */
export function boostsInOrder(boosts: readonly Boost[], now: number): readonly Boost[] {
  const RANK = { running: 0, scheduled: 1, ended: 2 } as const;
  return boosts.toSorted((one, other) => {
    const rank = RANK[boostStateOf(one, now)] - RANK[boostStateOf(other, now)];
    const later = Date.parse(one.startsAt) - Date.parse(other.startsAt);
    return rank !== 0 ? rank : boostStateOf(one, now) === "ended" ? -later : later;
  });
}
