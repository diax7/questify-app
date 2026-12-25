import { describe, expect, it } from "vitest";
import type { Goal, GoalStep } from "#src/lib/community.ts";
import {
  MAX_MILESTONES,
  countable,
  goalBodyOf,
  goalDraftOf,
  goalLike,
  idIn,
  newGoal,
  newMilestone,
  openable,
  partsOf,
  paysPoints,
  startedBodyOf,
  stepsOf,
  thingOf,
  type Choice,
  type GoalAround,
  type GoalDraft,
  type StepDraft,
} from "#src/lib/goal-form.ts";
import type { CategoryView } from "#src/lib/quests.ts";

const ZONE = "Asia/Riyadh";

const step = (given: Partial<GoalStep> & Pick<GoalStep, "threshold">): GoalStep => ({
  isGoal: false,
  reward: { kind: "nothing", points: null, moment: null, unlock: null },
  reachedAt: null,
  due: 0,
  paid: 0,
  skipped: 0,
  ...given,
});

const goal: Goal = {
  id: "g1",
  title: { ar: "أضيئوا البرج", en: "Light the tower" },
  measure: "completions",
  questId: null,
  categoryId: "c1",
  target: 200,
  startsAt: "2030-01-01T07:00:00.000Z",
  endsAt: "2030-01-01T08:00:00.000Z",
  closesAt: "2030-01-01T08:00:00.000Z",
  paidTo: "everyone",
  status: "running",
  progress: 50,
  finalAt: null,
  started: true,
  steps: [
    step({
      threshold: 50,
      reward: { kind: "moment", points: null, moment: { ar: null, en: "Drums" }, unlock: null },
      reachedAt: "2030-01-01T07:30:00.000Z",
    }),
    step({
      threshold: 200,
      isGoal: true,
      reward: { kind: "points", points: 20, moment: null, unlock: null },
    }),
  ],
};

const unlocking = (
  kind: "quest" | "category" | "reward",
  id: string,
  more: Partial<Goal> = {},
) => ({
  ...goal,
  id: `opens-${id}`,
  categoryId: null,
  steps: [
    step({
      threshold: 10,
      isGoal: true,
      reward: {
        kind: "unlock",
        points: null,
        moment: null,
        unlock: { kind, id, name: { ar: null, en: id } },
      },
    }),
  ],
  ...more,
});

const quest = (id: string, type = "scan_qr", config: Record<string, unknown> = {}) => ({
  id,
  type,
  config,
  title: { ar: null, en: id },
});
const stages = [
  {
    id: "c1",
    name: { ar: null, en: "Stage" },
    quests: [quest("q1"), quest("poll", "vote", { live: { minutes: 5 } })],
  },
  { id: "c2", name: { ar: null, en: "Garden" }, quests: [quest("q3")] },
] as unknown as readonly CategoryView[];

const around: GoalAround = {
  zone: ZONE,
  startsAt: "2030-01-01T06:00:00.000Z",
  endsAt: "2030-01-01T20:00:00.000Z",
  others: [],
  stages,
};
const NOW = Date.parse("2030-01-01T07:00:00.000Z");
const naming = {
  stageName: ({ name }: CategoryView) => name.en ?? "",
  questName: ({ title }: { title: { en: string | null } }) => title.en ?? "",
};
const draft = newGoal(around, NOW);

const startsBeside = (...others: readonly Goal[]) => newGoal({ ...around, others }, NOW).startsAt;
const at = (threshold: number): StepDraft => ({ ...draft.goal, id: String(threshold), threshold });
/** Where a new milestone stands on the way to this goal. */
const between = (target: number, ...milestones: readonly number[]) =>
  newMilestone({ goal: at(target), milestones: milestones.map(at) }).threshold;
/** The things of a list; a taken one in brackets. */
const things = (list: readonly Choice[]) =>
  list.map(({ thing, taken }) => (taken ? `(${thing})` : thing));

describe("a new community goal", () => {
  it("runs for an hour from ten minutes on, in the event's own time, and pays those who took part", () => {
    expect(draft).toMatchObject({
      measure: "points",
      counts: "",
      startsAt: "2030-01-01T10:10",
      endsAt: "2030-01-01T11:10",
      paidTo: "contributors",
      milestones: [],
    });
    expect(draft.goal).toMatchObject({ kind: "points", points: 20, threshold: Number.NaN });
  });

  it("waits for the event to begin, starts at a whole minute, and ends with the event", () => {
    const later = { ...around, startsAt: "2030-01-01T09:00:00.000Z" };
    expect(newGoal(later, NOW).startsAt).toBe("2030-01-01T12:00");
    expect(newGoal(around, NOW + 1).startsAt).toBe("2030-01-01T10:11");
    const short = { ...around, endsAt: "2030-01-01T07:30:00.000Z" };
    expect(newGoal(short, NOW)).toMatchObject({
      startsAt: "2030-01-01T10:10",
      endsAt: "2030-01-01T10:30",
    });
  });

  it("takes the first free hour between the others, whatever order they come in", () => {
    const one = (from: string, to: string): Goal => ({
      ...goal,
      startsAt: `2030-01-01T${from}:00.000Z`,
      endsAt: `2030-01-01T${to}:00.000Z`,
    });
    expect(startsBeside(goal)).toBe("2030-01-01T11:00");
    expect(startsBeside(one("10:00", "11:00"), one("07:00", "08:00"))).toBe("2030-01-01T11:00");
    expect(startsBeside(one("08:30", "11:00"), one("07:00", "08:00"))).toBe("2030-01-01T14:00");
    // Exactly an hour is free, then a minute less than one.
    expect(startsBeside(one("08:10", "09:00"))).toBe("2030-01-01T10:10");
    expect(startsBeside(one("08:09", "09:00"))).toBe("2030-01-01T12:00");
  });

  it("starts soon all the same when no time is left beside the others: the form says why", () => {
    const others = [{ ...goal, endsAt: around.endsAt }];
    expect(newGoal({ ...around, others }, NOW).startsAt).toBe("2030-01-01T10:10");
  });

  it("never ends before it starts, once the event is nearly over", () => {
    const over = { ...around, endsAt: "2030-01-01T07:05:00.000Z" };
    expect(newGoal(over, NOW)).toMatchObject({
      startsAt: "2030-01-01T10:10",
      endsAt: "2030-01-01T10:10",
    });
  });
});

describe("goalDraftOf and goalBodyOf", () => {
  it("read a goal into the form and back into the same body", () => {
    const form = goalDraftOf(goal, ZONE);
    expect(form).toMatchObject({
      titleAr: "أضيئوا البرج",
      titleEn: "Light the tower",
      counts: "category:c1",
      startsAt: "2030-01-01T10:00",
      endsAt: "2030-01-01T11:00",
      goal: { threshold: 200, kind: "points", points: 20 },
      milestones: [{ threshold: 50, kind: "moment", momentAr: "", momentEn: "Drums", opens: "" }],
    });
    expect(goalBodyOf(form, ZONE)).toEqual({
      title: { ar: "أضيئوا البرج", en: "Light the tower" },
      measure: "completions",
      questId: null,
      categoryId: "c1",
      target: 200,
      startsAt: goal.startsAt,
      endsAt: goal.endsAt,
      paidTo: "everyone",
      reward: { kind: "points", points: 20 },
      milestones: [
        { threshold: 50, reward: { kind: "moment", moment: { ar: undefined, en: "Drums" } } },
      ],
    });
  });

  it("take a quest that counts, and what a step opens", () => {
    const form = goalDraftOf(unlocking("reward", "r-1", { questId: "q1" }), ZONE);
    expect([form.counts, form.goal.opens]).toEqual(["quest:q1", "reward:r-1"]);
    expect(goalBodyOf(form, ZONE)).toMatchObject({
      questId: "q1",
      categoryId: null,
      reward: { kind: "unlock", target: { kind: "reward", id: "r-1" } },
    });
  });

  it("read a goal of everything, one without texts, and one whose own step is missing", () => {
    const bare = { ...goal, categoryId: null, title: { ar: null, en: null }, steps: [] };
    expect(goalDraftOf(bare, ZONE)).toMatchObject({
      titleAr: "",
      titleEn: "",
      counts: "",
      goal: { threshold: 200, kind: "nothing" },
      milestones: [],
    });
  });

  it("never sends a quest or a stage with points, whatever was chosen before", () => {
    for (const counts of ["quest:q1", "category:c1"] as const) {
      const points: GoalDraft = { ...draft, measure: "points", counts };
      expect(goalBodyOf(points, ZONE)).toMatchObject({ questId: null, categoryId: null });
      expect(goalBodyOf({ ...points, measure: "players" }, ZONE)).toMatchObject({
        questId: idIn(counts, "quest"),
        categoryId: idIn(counts, "category"),
      });
    }
  });

  it("send the times as typed, in the event's own time", () => {
    const typed = { ...draft, startsAt: "2030-01-01T11:00", endsAt: "2030-01-02T11:00" };
    expect(goalBodyOf(typed, ZONE)).toMatchObject({
      startsAt: "2030-01-01T08:00:00.000Z",
      endsAt: "2030-01-02T08:00:00.000Z",
    });
  });

  it("leave out a text that is only spaces, and trim the others", () => {
    const form = {
      ...draft,
      titleAr: "  ",
      titleEn: " Light it ",
      goal: { ...draft.goal, kind: "moment", momentAr: " طبول ", momentEn: "" },
    } satisfies GoalDraft;
    expect(goalBodyOf(form, ZONE)).toMatchObject({
      title: { ar: undefined, en: "Light it" },
      reward: { kind: "moment", moment: { ar: "طبول", en: undefined } },
    });
  });

  it("send a step without a reward as nothing", () => {
    const form = { ...draft, goal: { ...draft.goal, kind: "nothing" as const } };
    expect(goalBodyOf(form, ZONE)["reward"]).toEqual({ kind: "nothing" });
  });
});

describe("the steps of a goal", () => {
  it("put a new milestone in the middle of the longest way without one", () => {
    expect(between(100)).toBe(50);
    expect(between(100, 50)).toBe(25);
    expect(between(100, 25, 50)).toBe(75);
    expect(between(100, 60)).toBe(30);
    expect(between(3)).toBe(2);
    expect(between(2)).toBe(1);
  });

  it("leave its number open while there is no room for it, or no goal yet", () => {
    expect(between(1)).toBeNaN();
    expect(between(3, 1, 2)).toBeNaN();
    expect(between(Number.NaN)).toBeNaN();
    expect(between(Number.NEGATIVE_INFINITY)).toBeNaN();
    // One that is not typed yet, or stands past the goal, is no mark on the way.
    expect(between(100, Number.NaN, 400)).toBe(50);
  });

  it("begin without a reward, and each has an id of its own", () => {
    const [one, other] = [newMilestone(draft), newMilestone(draft)];
    expect(one).toMatchObject({ kind: "nothing", opens: "", momentAr: "", momentEn: "" });
    expect(one.id).not.toBe(other.id);
  });

  it("name who is paid only while one of them pays points", () => {
    const nothing = { ...draft.goal, kind: "nothing" as const };
    expect(paysPoints(draft)).toBe(true);
    expect(paysPoints({ goal: nothing, milestones: [] })).toBe(false);
    expect(paysPoints({ goal: nothing, milestones: [at(5)] })).toBe(true);
    expect(stepsOf({ goal: at(9), milestones: [at(5)] }).map(({ id }) => id)).toEqual(["5", "9"]);
    expect(MAX_MILESTONES).toBe(5);
  });
});

describe("what a goal can count", () => {
  it("is every stage and every quest, a live poll too", () => {
    const { stages: found, quests } = countable(around, naming);
    expect(found).toEqual([
      { thing: "category:c1", name: "Stage", taken: false },
      { thing: "category:c2", name: "Garden", taken: false },
    ]);
    expect(things(quests)).toEqual(["quest:q1", "quest:poll", "quest:q3"]);
  });

  it("is not what another goal still keeps locked, until that step is reached", () => {
    const locked = unlocking("quest", "q3");
    const reached = {
      ...locked,
      steps: locked.steps.map((one) => ({ ...one, reachedAt: goal.startsAt })),
    };
    expect(things(countable({ stages, others: [locked] }, naming).quests)).toEqual([
      "quest:q1",
      "quest:poll",
      "(quest:q3)",
    ]);
    expect(things(countable({ stages, others: [reached] }, naming).quests)).toContain("quest:q3");
    expect(
      things(countable({ stages, others: [unlocking("category", "c2")] }, naming).stages),
    ).toEqual(["category:c1", "(category:c2)"]);
  });
});

describe("what a step can open", () => {
  const prizes = [{ id: "r1", name: "Hoodie" }];
  const open = (form: Partial<GoalDraft>, others: readonly Goal[] = []) => {
    const found = openable({ ...draft, ...form }, { stages, others }, prizes, naming);
    return [things(found.quest), things(found.category), things(found.reward)];
  };
  const everything = [["quest:q1", "quest:q3"], ["category:c1", "category:c2"], ["reward:r1"]];

  it("is everything but a live poll while every quest counts, or points do", () => {
    expect(open({ measure: "completions" })).toEqual(everything);
    expect(open({ measure: "points", counts: "quest:q3" })).toEqual(everything);
  });

  it("is never the quest that counts nor its stage", () => {
    expect(open({ measure: "completions", counts: "quest:q3" })).toEqual([
      ["quest:q1"],
      ["category:c1"],
      ["reward:r1"],
    ]);
  });

  it("is never the stage that counts, but its quests are", () => {
    expect(open({ measure: "players", counts: "category:c1" })).toEqual([
      ["quest:q1", "quest:q3"],
      ["category:c2"],
      ["reward:r1"],
    ]);
  });

  it("leaves out no stage for a counted quest that is gone", () => {
    expect(open({ measure: "completions", counts: "quest:gone" })).toEqual(everything);
  });

  it("is never what another goal counts, until that one is over", () => {
    const counting = { ...goal, categoryId: null, questId: "q3" };
    expect(open({}, [counting])).toEqual([["quest:q1"], ["category:c1"], ["reward:r1"]]);
    expect(open({}, [{ ...counting, finalAt: goal.endsAt }])).toEqual(everything);
  });

  it("shows what another goal opens as taken, reached or not", () => {
    const others = [
      unlocking("quest", "q1", { finalAt: goal.endsAt }),
      unlocking("category", "c2"),
      unlocking("reward", "r1"),
    ];
    expect(open({}, others)).toEqual([
      ["(quest:q1)", "quest:q3"],
      ["category:c1", "(category:c2)"],
      ["(reward:r1)"],
    ]);
  });
});

describe("a thing of the event", () => {
  it("is its kind and its id", () => {
    expect(thingOf("reward", "r1")).toBe("reward:r1");
    expect(idIn("reward:r1", "reward")).toBe("r1");
    expect(idIn("reward:r1", "quest")).toBeNull();
    expect(idIn("", "quest")).toBeNull();
    expect(partsOf("category:c1")).toEqual({ kind: "category", id: "c1" });
  });
});

describe("a goal that has started", () => {
  const running: Goal = {
    ...goal,
    startsAt: "2030-01-01T07:00:30.000Z",
    endsAt: "2030-01-01T08:00:30.000Z",
  };
  const form = goalDraftOf(running, ZONE);

  it("is sent as it is stored, to the second, with its texts as they are typed", () => {
    const [first] = form.milestones;
    const typed: GoalDraft = {
      ...form,
      titleEn: "Light it up",
      milestones:
        first === undefined ? [] : [{ ...first, momentAr: "طبول", momentEn: "Big drums" }],
    };
    expect(startedBodyOf(typed, running)).toEqual({
      title: { ar: "أضيئوا البرج", en: "Light it up" },
      measure: "completions",
      questId: null,
      categoryId: "c1",
      target: 200,
      startsAt: running.startsAt,
      endsAt: running.endsAt,
      paidTo: "everyone",
      reward: { kind: "points", points: 20 },
      milestones: [
        { threshold: 50, reward: { kind: "moment", moment: { ar: "طبول", en: "Big drums" } } },
      ],
    });
  });

  it("keeps everything else, also when it was changed in the form before the goal started", () => {
    const changed: GoalDraft = {
      ...form,
      measure: "points",
      counts: "",
      paidTo: "contributors",
      startsAt: "2030-01-01T12:00",
      goal: { ...form.goal, threshold: 500, points: 90 },
      milestones: [],
    };
    expect(startedBodyOf(changed, running)).toEqual(startedBodyOf(form, running));
  });
});

describe("a goal like one that is there", () => {
  const later = Date.parse("2030-01-01T07:20:00.000Z");
  const beside: GoalAround = {
    zone: ZONE,
    startsAt: "2030-01-01T06:00:00.000Z",
    endsAt: "2030-01-01T18:00:00.000Z",
    others: [goal],
    stages: [],
  };

  it("has its name, what counts, how far and what it gives, in the next free time as long as its own", () => {
    const copy = goalLike({ ...goal, endsAt: "2030-01-01T09:00:00.000Z" }, beside, later);
    expect(copy).toMatchObject({
      titleEn: "Light the tower",
      counts: "category:c1",
      paidTo: "everyone",
      startsAt: "2030-01-01T11:00",
      endsAt: "2030-01-01T13:00",
      goal: { threshold: 200, kind: "points", points: 20 },
      milestones: [{ threshold: 50, kind: "moment", momentEn: "Drums" }],
    });
  });

  it("has what a step opens chosen again: each thing is opened once", () => {
    const copy = goalLike(unlocking("quest", "q1"), beside, later);
    expect(copy.goal).toMatchObject({ kind: "unlock", opens: "" });
  });
});
