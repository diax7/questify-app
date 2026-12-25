import { describe, expect, it } from "vitest";
import type { Goal } from "#src/lib/community.ts";
import { newGoal, type GoalAround, type GoalDraft, type StepDraft } from "#src/lib/goal-form.ts";
import { goalProblems, refusedGoal } from "#src/lib/goal-problems.ts";
import type { CategoryView } from "#src/lib/quests.ts";

const ZONE = "Asia/Riyadh";
const NOW = Date.parse("2030-01-01T07:00:00.000Z");
const stages = [
  { id: "c1", quests: [{ id: "q1", type: "scan_qr", config: {} }] },
  { id: "c2", quests: [{ id: "q2", type: "vote", config: { live: { minutes: 5 } } }] },
] as unknown as readonly CategoryView[];
const around: GoalAround = {
  zone: ZONE,
  startsAt: "2030-01-01T06:00:00.000Z",
  endsAt: "2030-01-01T20:00:00.000Z",
  others: [],
  stages,
};

const blank = newGoal(around, NOW);
/** A goal the server takes: ten in the morning in Riyadh, for an hour. */
const right: GoalDraft = {
  ...blank,
  titleEn: "Light the tower",
  goal: { ...blank.goal, id: "goal", threshold: 200 },
};
const milestone = (id: string, threshold: number, more: Partial<StepDraft> = {}): StepDraft => ({
  id,
  threshold,
  kind: "nothing",
  points: Number.NaN,
  momentAr: "",
  momentEn: "",
  opens: "",
  ...more,
});
const goalWith = (more: Partial<StepDraft>): Partial<GoalDraft> => ({
  goal: { ...right.goal, ...more },
});

const problems = (
  change: Partial<GoalDraft> = {},
  {
    others = [],
    now = NOW,
    started = false,
  }: Partial<{ others: readonly Goal[]; now: number; started: boolean }> = {},
) => goalProblems({ ...right, ...change }, { ...around, others }, { started, now });
/** What is said under each field that is wrong, without the numbers. */
const said = (...given: Parameters<typeof problems>) =>
  Object.fromEntries(
    Object.entries(problems(...given)).map(([field, wrong]) => [field, wrong?.says]),
  );

/** Milestones at these numbers, `m0`, `m1` … */
const at = (...numbers: readonly number[]) => ({
  milestones: numbers.map((number, index) => milestone(`m${index}`, number)),
});
/** A milestone that opens this thing. */
const opens = (id: string, thing: StepDraft["opens"]) =>
  milestone(id, id === "a" ? 10 : 20, { kind: "unlock", opens: thing });
/** What is said of a goal that runs from one time to another. */
const times = (startsAt: string, endsAt: string, now = NOW) => said({ startsAt, endsAt }, { now });

const other = (startsAt: string, endsAt: string): Goal => ({
  id: "other",
  title: { ar: null, en: "Other" },
  measure: "points",
  questId: null,
  categoryId: null,
  target: 5,
  startsAt,
  endsAt,
  closesAt: endsAt,
  paidTo: "contributors",
  status: "scheduled",
  progress: 0,
  finalAt: null,
  started: false,
  steps: [],
});

describe("goalProblems", () => {
  it("finds nothing wrong with a whole goal", () => {
    expect(problems()).toEqual({});
    const steps = [
      milestone("a", 50, { kind: "moment", momentAr: "طبول" }),
      milestone("b", 100, { kind: "points", points: 5 }),
      milestone("c", 150, { kind: "unlock", opens: "quest:q1" }),
      milestone("d", 199, { kind: "unlock", opens: "reward:r1" }),
    ];
    expect(problems({ milestones: steps })).toEqual({});
  });

  it("asks for a title in one of the two languages", () => {
    expect(said({ titleEn: " " })).toEqual({ title: "editors.goal.title" });
    expect(said({ titleEn: "", titleAr: "أضيئوا البرج" })).toEqual({});
  });

  it("takes a goal of points up to a billion, one that counts up to a million", () => {
    const max = (change: Partial<GoalDraft>) => problems(change)["threshold:goal"]?.numbers;
    expect(problems(goalWith({ threshold: 1_000_000_000 }))).toEqual({});
    expect(max(goalWith({ threshold: 1_000_000_001 }))).toEqual({ min: 1, max: 1_000_000_000 });
    const million = goalWith({ threshold: 1_000_000 });
    const over = goalWith({ threshold: 1_000_001 });
    for (const measure of ["completions", "players"] as const) {
      expect(problems({ ...million, measure })).toEqual({});
      expect(max({ ...over, measure })).toEqual({ min: 1, max: 1_000_000 });
    }
    expect(max(goalWith({ threshold: Number.NaN }))).toEqual({ min: 1, max: 1_000_000_000 });
    expect(max(goalWith({ threshold: 0 }))).toEqual({ min: 1, max: 1_000_000_000 });
    expect(max(goalWith({ threshold: 2.5 }))).toEqual({ min: 1, max: 1_000_000_000 });
  });

  it("keeps every milestone below the goal, each with a number of its own", () => {
    expect(problems(at(1, 199))).toEqual({});
    expect(problems(at(200))).toEqual({
      "threshold:m0": { says: "editors.wrong.range", numbers: { min: 1, max: 199 } },
    });
    expect(problems(at(0))).toEqual({
      "threshold:m0": { says: "editors.wrong.range", numbers: { min: 1, max: 199 } },
    });
    expect(said(at(50, 60, 50))).toEqual({ "threshold:m2": "editors.goal.sameNumber" });
  });

  it("asks the goal for room for its milestones, and does not blame them for a goal that is missing", () => {
    const two = [milestone("a", 1), milestone("b", 2)];
    expect(problems({ milestones: two, ...goalWith({ threshold: 3 }) })).toEqual({});
    expect(problems({ milestones: two, ...goalWith({ threshold: 2 }) })).toEqual({
      "threshold:goal": { says: "editors.wrong.range", numbers: { min: 3, max: 1_000_000_000 } },
    });
    expect(
      problems({ milestones: two, ...goalWith({ threshold: Number.NaN }) })["threshold:a"],
    ).toBeUndefined();
  });

  it("asks each reward for what it gives", () => {
    const points = (value: number) => problems(goalWith({ points: value }))["points:goal"]?.numbers;
    expect(points(1)).toBeUndefined();
    expect(points(100_000)).toBeUndefined();
    expect(points(0)).toEqual({ min: 1, max: 100_000 });
    expect(points(100_001)).toEqual({ min: 1, max: 100_000 });
    expect(points(Number.NaN)).toEqual({ min: 1, max: 100_000 });
    expect(said(goalWith({ kind: "moment" }))).toEqual({ "moment:goal": "editors.goal.surprise" });
    expect(said(goalWith({ kind: "moment", momentEn: "Drums" }))).toEqual({});
    expect(said(goalWith({ kind: "unlock" }))).toEqual({ "opens:goal": "editors.goal.opens" });
    // What is left of another kind is not looked at.
    expect(said(goalWith({ kind: "nothing", points: Number.NaN }))).toEqual({});
  });

  it("opens each thing once, and never what the goal counts now", () => {
    expect(said({ milestones: [opens("a", "reward:r1"), opens("b", "reward:r1")] })).toEqual({
      "opens:b": "editors.goal.opensTwice",
    });
    expect(
      said({ milestones: [opens("a", "quest:q1")], measure: "completions", counts: "quest:q1" }),
    ).toEqual({ "opens:a": "community.page.issue.unlockCounted" });
    expect(
      said({ milestones: [opens("a", "category:c1")], measure: "players", counts: "quest:q1" }),
    ).toEqual({ "opens:a": "community.page.issue.unlockCounted" });
    // It counts points again: the quest that was chosen before does not matter.
    expect(said({ milestones: [opens("a", "quest:q1")], counts: "quest:q1" })).toEqual({});
  });

  it("runs inside the event, from now on, for a minute at least", () => {
    expect(times("2030-01-01T10:00", "2030-01-01T10:01")).toEqual({});
    expect(times("2030-01-01T10:00", "2030-01-01T23:00")).toEqual({});
    expect(times("2030-01-01T10:00", "2030-01-01T23:01")).toEqual({
      endsAt: "announcements.page.issue.sendAt.afterEnd",
    });
    expect(times("2030-01-01T10:00", "2030-01-01T10:00")).toEqual({
      endsAt: "editors.goal.endAfterStart",
    });
    expect(times("", "")).toEqual({
      startsAt: "announcements.page.issue.sendAt.required",
      endsAt: "announcements.page.issue.sendAt.required",
    });
    // The first digit typed over a year makes the year 2.
    expect(times("0002-01-01T10:00", "2030-01-01T23:00")).toEqual({
      startsAt: "announcements.page.issue.sendAt.required",
    });
    const early = Date.parse(around.startsAt) - 60 * 60_000;
    expect(times("2030-01-01T09:00", "2030-01-01T10:00", early)).toEqual({});
    expect(times("2030-01-01T08:59", "2030-01-01T10:00", early)).toEqual({
      startsAt: "announcements.page.issue.sendAt.beforeStart",
    });
    // The server takes a start of a minute ago.
    expect(times("2030-01-01T09:59", "2030-01-01T11:00")).toEqual({});
    expect(times("2030-01-01T09:58", "2030-01-01T11:00")).toEqual({
      startsAt: "editors.goal.past",
    });
  });

  it("runs alone: beside another goal, never over it", () => {
    const window = { startsAt: "2030-01-01T10:10", endsAt: "2030-01-01T11:10" };
    const beside = (from: string, to: string) =>
      said(window, { others: [other(`2030-01-01T${from}:00.000Z`, `2030-01-01T${to}:00.000Z`)] });
    expect(beside("06:10", "07:10")).toEqual({});
    expect(beside("08:10", "09:10")).toEqual({});
    expect(beside("06:10", "07:11")).toEqual({ startsAt: "editors.goal.overlap" });
    expect(beside("08:09", "09:10")).toEqual({ startsAt: "editors.goal.overlap" });
    expect(beside("07:20", "07:30")).toEqual({ startsAt: "editors.goal.overlap" });
  });

  it("looks only at the texts of a goal that has started", () => {
    const old = { startsAt: "2029-01-01T10:00", endsAt: "2029-01-01T09:00", titleEn: "" };
    const steps = [milestone("a", 900, { kind: "moment" })];
    expect(said({ ...old, milestones: steps }, { started: true })).toEqual({
      title: "editors.goal.title",
      "moment:a": "editors.goal.surprise",
    });
  });
});

describe("refusedGoal", () => {
  const draft: GoalDraft = {
    ...right,
    milestones: [milestone("a", 50), milestone("b", 60, { kind: "unlock", opens: "quest:q1" })],
  };
  const refused = (issues: readonly unknown[]) =>
    refusedGoal({ code: "invalid_goal", details: { issues } }, draft);
  const fields = (...issues: readonly string[]) => Object.keys(refused(issues) ?? {});

  it("names the form's own field for every field of the server", () => {
    expect(fields("title")).toEqual(["title"]);
    expect(fields("title.en")).toEqual(["title"]);
    expect(fields("measure")).toEqual(["counts"]);
    expect(fields("questId")).toEqual(["counts"]);
    expect(fields("categoryId")).toEqual(["counts"]);
    expect(fields("target")).toEqual(["threshold:goal"]);
    expect(fields("startsAt", "endsAt")).toEqual(["startsAt", "endsAt"]);
    expect(fields("reward.points")).toEqual(["points:goal"]);
    expect(fields("reward.moment.ar")).toEqual(["moment:goal"]);
    expect(fields("reward.target.id")).toEqual(["opens:goal"]);
    expect(fields("reward")).toEqual(["opens:goal"]);
  });

  it("finds the milestone it is about", () => {
    expect(fields("milestones.1.threshold")).toEqual(["threshold:b"]);
    expect(fields("milestones.0.reward.points")).toEqual(["points:a"]);
    expect(fields("milestones.1.reward.moment")).toEqual(["moment:b"]);
    expect(fields("milestones")).toEqual(["threshold:a"]);
    expect(
      refusedGoal({ code: "invalid_goal", details: { issues: ["milestones"] } }, right),
    ).toEqual({ "threshold:goal": { says: "editors.goal.check" } });
  });

  it("says under every step that opens something what the server has against it", () => {
    expect(refused(["unlock_counted"])).toEqual({
      "opens:b": { says: "community.page.issue.unlockCounted" },
    });
    expect(refused(["unlock_target"])).toEqual({
      "opens:b": { says: "community.page.issue.unlockTarget" },
    });
    expect(refused(["unlock"])).toEqual({
      "opens:b": { says: "community.page.issue.unlockTarget" },
    });
    expect(refusedGoal({ code: "unlock_taken" }, draft)).toEqual({
      "opens:b": { says: "editors.goal.opensTwice" },
    });
  });

  it("says that another goal runs then", () => {
    expect(refusedGoal({ code: "goal_overlap" }, draft)).toEqual({
      startsAt: { says: "editors.goal.overlap" },
    });
  });

  it("leaves everything else to the page", () => {
    expect(refusedGoal({ code: "event_ended" }, draft)).toBeUndefined();
    expect(
      refusedGoal({ code: "goal_locked", details: { field: "target" } }, draft),
    ).toBeUndefined();
    expect(refused(["paidTo"])).toBeUndefined();
    expect(refused([])).toBeUndefined();
    expect(refusedGoal(null, draft)).toBeUndefined();
  });
});
