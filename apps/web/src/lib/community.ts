import type { MessageKey } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";

// ================================================================ community goals as the API answers them (T-306b)

export type Bilingual = Readonly<{ ar: string | null; en: string | null }>;
export type Measure = "points" | "completions" | "players";
export type RewardKind = "points" | "moment" | "nothing" | "unlock";
export type UnlockKind = "quest" | "category" | "reward";
/** What an unlock step opens (T-306c), with its names. */
export type UnlockTarget = Readonly<{ kind: UnlockKind; id: string; name: Bilingual }>;

export type GoalStep = Readonly<{
  threshold: number;
  isGoal: boolean;
  reward: Readonly<{
    kind: RewardKind;
    points: number | null;
    moment: Bilingual | null;
    unlock: UnlockTarget | null;
  }>;
  reachedAt: string | null;
  due: number;
  paid: number;
  skipped: number;
}>;

/** A goal as `GET …/community-goals` answers it. */
export type Goal = Readonly<{
  id: string;
  title: Bilingual;
  measure: Measure;
  questId: string | null;
  categoryId: string | null;
  target: number;
  startsAt: string;
  endsAt: string;
  closesAt: string;
  paidTo: "contributors" | "everyone";
  status: "scheduled" | "running" | "reached" | "missed";
  progress: number;
  finalAt: string | null;
  started: boolean;
  steps: readonly GoalStep[];
}>;

export const STATUS_KEYS: Readonly<Record<Goal["status"], MessageKey>> = {
  scheduled: "community.page.status.scheduled",
  running: "community.page.status.running",
  reached: "community.page.status.reached",
  missed: "community.page.status.missed",
};

export const MEASURE_KEYS: Readonly<Record<Measure, MessageKey>> = {
  points: "community.measure.points",
  completions: "community.measure.completions",
  players: "community.measure.players",
};

/** The goals of an answer, or undefined when it is not one. */
export function goalsOf(body: unknown): readonly Goal[] | undefined {
  if (!isRecord(body) || !Array.isArray(body["goals"])) {
    return undefined;
  }
  return body["goals"] as Goal[];
}

/** The fields an `invalid_goal` answer named, from its details. */
export function issuesOf(body: unknown): readonly string[] {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const issues = details["issues"];
  return Array.isArray(issues)
    ? issues.filter((issue): issue is string => typeof issue === "string")
    : [];
}

/** Whether the goal is still running and its progress worth reading again. */
export const isLive = (goal: Pick<Goal, "status" | "finalAt">): boolean =>
  goal.status === "running" || (goal.status === "reached" && goal.finalAt === null);

/** The goals as a team looks for them: what runs, then what comes next, then what is over, the latest first. */
export function goalsInOrder(goals: readonly Goal[]): readonly Goal[] {
  const waits = ({ status }: Goal) => status === "scheduled";
  return [
    ...goals.filter(isLive),
    ...goals.filter(waits).toSorted((one, other) => one.startsAt.localeCompare(other.startsAt)),
    ...goals
      .filter((goal) => !isLive(goal) && !waits(goal))
      .toSorted((one, other) => other.endsAt.localeCompare(one.endsAt)),
  ];
}

/** "Settle and pay now"'s answer, or undefined when it is not one. */
export type SettleAnswer = Readonly<{ status: "paid" | "paying"; goals: number; due: number }>;

export function settleAnswerOf(body: unknown): SettleAnswer | undefined {
  if (!isRecord(body) || (body["status"] !== "paid" && body["status"] !== "paying")) {
    return undefined;
  }
  return { status: body["status"], goals: Number(body["goals"]), due: Number(body["due"]) };
}
