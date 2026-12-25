import {
  DEFAULT_LAYOUT,
  DEFAULT_TERMS,
  NO_EVENT_TEXTS,
  REGISTRIES,
  composeConfig,
  previewBodies,
  withLegal,
  type PreviewTeam,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { GoalDraft, StepDraft } from "#src/lib/goal-form.ts";
import { withGoal } from "#src/lib/goal-preview.ts";

const ID = "00000000-0000-4000-8000-0000000000bb";
const NOW = new Date("2030-11-01T15:00:00.000Z");

/** What `GET /v1/config` answers, made with the same code. */
const PLATFORM = JSON.parse(
  JSON.stringify(withLegal(composeConfig(REGISTRIES, {}, undefined), [])),
) as unknown;

const words = (en: string) => ({ ar: null, en });

const TEAM = {
  config: PLATFORM,
  translations: null,
  event: {
    id: "00000000-0000-4000-8000-000000000001",
    joinCode: "LANTERN",
    name: words("Lantern"),
    kind: "physical",
    access: "public",
    venue: words("Hall"),
    venuePin: null,
    timezone: "Asia/Riyadh",
    startsAt: "2030-11-01T13:00:00.000Z",
    endsAt: "2030-11-01T19:00:00.000Z",
  },
  features: [
    { key: "community", state: "off" },
    { key: "shop", state: "off" },
  ],
  look: {
    branding: { accent: "default" },
    terms: DEFAULT_TERMS,
    texts: NO_EVENT_TEXTS,
    layout: { ...DEFAULT_LAYOUT, home: { ...DEFAULT_LAYOUT.home, hidden: ["live", "agenda"] } },
  },
  categories: [
    { id: "c1", name: words("The Gate"), quests: [{ id: "q1", title: words("Knock") }] },
  ],
  rewards: [{ id: "r1", name: words("Hoodie") }],
  shop: null,
  rankPrizes: [],
  streak: null,
  sponsors: [],
  maps: [],
  sessions: [],
  pictures: {},
} as unknown as PreviewTeam;

const step = (id: string, threshold: number, more: Partial<StepDraft> = {}): StepDraft => ({
  id,
  threshold,
  kind: "nothing",
  points: Number.NaN,
  momentAr: "",
  momentEn: "",
  opens: "",
  ...more,
});

const draft = (more: Partial<GoalDraft> = {}): GoalDraft => ({
  titleAr: "",
  titleEn: "Light 150 lanterns",
  measure: "completions",
  counts: "",
  startsAt: "2030-11-01T17:00",
  endsAt: "2030-11-01T20:00",
  paidTo: "contributors",
  goal: step("goal", 150, { kind: "points", points: 25 }),
  milestones: [],
  ...more,
});

const shown = (more: Partial<GoalDraft> = {}) => withGoal(TEAM, ID, draft(more)).goal;
/** What the goal alone gives when its step is written like this. */
const gives = (more: Partial<StepDraft>) =>
  shown({ goal: step("goal", 150, more) })?.steps.map(({ reward }) => reward);
const opens = (thing: StepDraft["opens"]) => gives({ kind: "unlock", opens: thing });
const surprise = (momentEn: string) => gives({ kind: "moment", momentEn });

describe("the goal somebody writes, on the phone beside its form", () => {
  it("is there with its name, its hours in the event's own time and what it gives", () => {
    expect(shown()).toEqual({
      id: ID,
      title: { ar: null, en: "Light 150 lanterns" },
      measure: "completions",
      target: 150,
      startsAt: "2030-11-01T14:00:00.000Z",
      endsAt: "2030-11-01T17:00:00.000Z",
      paidTo: "contributors",
      steps: [{ threshold: 150, isGoal: true, reward: { kind: "points", points: 25 } }],
    });
  });

  it("is shown although the event has goals switched off or that part of Home hidden, and nothing else changes", () => {
    const team = withGoal(TEAM, ID, draft());
    expect(team.features).toEqual([
      { key: "community", state: "on" },
      { key: "shop", state: "off" },
    ]);
    expect(team.look.layout.home.hidden).toEqual(["agenda"]);
    expect(TEAM.look.layout.home.hidden).toEqual(["live", "agenda"]);
  });

  it("stands first of what the organizer orders on Home, and the rest keeps its order", () => {
    const { order } = withGoal(TEAM, ID, draft()).look.layout.home;
    expect(order[0]).toBe("live");
    expect(order.slice(1)).toEqual(DEFAULT_LAYOUT.home.order.filter((block) => block !== "live"));
  });

  it("has its milestones in the order of the way, without those that have no place on it", () => {
    const milestones = [
      step("late", 100),
      step("early", 50),
      step("empty", Number.NaN),
      step("beyond", 150),
      step("zero", 0),
      step("again", 50, { kind: "moment", momentEn: "Drums" }),
    ];
    expect(shown({ milestones })?.steps.map(({ threshold }) => threshold)).toEqual([50, 100, 150]);
  });

  it("names what a step opens, a quest, a stage or a reward, and nothing while it is not chosen", () => {
    expect(opens("quest:q1")).toEqual([
      { kind: "unlock", target: { kind: "quest", id: "q1", name: words("Knock") } },
    ]);
    expect(opens("category:c1")).toEqual([
      { kind: "unlock", target: { kind: "category", id: "c1", name: words("The Gate") } },
    ]);
    expect(opens("reward:r1")).toEqual([
      { kind: "unlock", target: { kind: "reward", id: "r1", name: words("Hoodie") } },
    ]);
    expect(opens("")).toEqual([{ kind: "unlock" }]);
  });

  it("has the surprise as it is written, and no empty one", () => {
    expect(surprise("Drums")).toEqual([{ kind: "moment", moment: { ar: null, en: "Drums" } }]);
    expect(surprise("  ")).toEqual([{ kind: "moment" }]);
  });

  it("stands while its numbers and times are still being typed", () => {
    const early = shown({ goal: step("goal", Number.NaN, { kind: "points" }), startsAt: "" });
    expect(early).toMatchObject({
      target: 0,
      startsAt: TEAM.event.startsAt,
      steps: [{ threshold: 0, isGoal: true, reward: { kind: "points", points: 0 } }],
    });
  });

  it("is what the player's app then reads as the running goal", () => {
    const bodies = previewBodies(withGoal(TEAM, ID, draft()), "halfway", NOW);
    expect(bodies?.[`/v1/events/${TEAM.event.id}/live`]).toMatchObject({
      community: { goalId: ID, status: "running", progress: 75, target: 150 },
    });
  });
});
