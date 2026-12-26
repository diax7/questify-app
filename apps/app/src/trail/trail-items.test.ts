import { DEFAULT_TERMS, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Category, Quest } from "#src/event/quests-api.ts";
import { NO_SPONSORS, lookupOf } from "#src/event/sponsors.ts";
import { withWords } from "#src/i18n/words.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";
import { PRESENTED } from "#src/testing/road.ts";
import { countsTime, isOver, trailOf, type Trail } from "#src/trail/trail-items.ts";
import { changes, playingOf, stageFinishedBy, takesPart } from "#src/trail/trail-light.ts";
import { SPANS, type Playing } from "#src/trail/trail-moment.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const DONE: Partial<Quest> = { state: "done", done: 1, earned: 10 };
const quests = (stage: string, ...fields: Partial<Quest>[]) =>
  fields.map((field, index) => aQuest(`${stage}${index}`, field));

const counts = (more: Partial<Category>, ...fields: Partial<Quest>[]) =>
  countsTime([aStage("a", quests("a", ...fields), more)]);

const trail = (stages: readonly Category[], more: Partial<Trail> = {}): Trail => ({
  stages: stages.map((category) => ({ category, folded: false })),
  nextId: null,
  open: false,
  speech: {
    t: withWords((key, params) => translate(key, "en", params), DEFAULT_TERMS, "en"),
    language: "en",
    timeZone: "Asia/Riyadh",
    terms: DEFAULT_TERMS,
    live: [],
    now: Date.parse("2026-12-24T12:00:00Z"),
  },
  sponsors: NO_SPONSORS,
  width: 354,
  words: 1,
  view: 600,
  ...more,
});

/** What stands on the trail of an event with one stage of one quest. */
const alone = (rules: Partial<Category>, more?: Partial<Trail>) =>
  trailOf(trail([aStage("a", quests("a", {}), rules)], more)).map((item) => item.kind);

const clock = {} as Playing["clock"];

describe("the rows of a trail", () => {
  it("say everything they show, from the first sign to the gate", () => {
    const stages = [aStage("a", quests("a", DONE, {})), aStage("b", quests("b", {}))];
    const items = trailOf(trail(stages, { nextId: "a1" }));
    expect(items.map((item) => item.id)).toEqual(["a", "a0", "a1", "b", "b0", "end"]);
    expect(items.map((item) => item.kind)).toEqual([
      "stage",
      "stop",
      "stop",
      "stage",
      "stop",
      "end",
    ]);
    expect(items[1]).toMatchObject({ view: { look: "done", points: "\u2066+10\u2069" } });
    expect(items[2]).toMatchObject({ row: { next: true } });
  });

  it("leave out the stops of a stage that is folded", () => {
    const stage = aStage("a", quests("a", DONE, DONE));
    const two = { ...trail([stage]), stages: [{ category: stage, folded: true }] };
    const other = { category: aStage("b", quests("b", {})), folded: false };
    const items = trailOf({ ...two, stages: [...two.stages, other] });
    expect(items.map((item) => item.id)).toEqual(["a", "b", "b0", "end"]);
  });

  it("give the only stage a sign when it has more to say than its name", () => {
    expect(alone({})).toEqual(["stop", "end"]);
    const bonus = { points: 50, earned: 0, settled: false, item: null };
    expect(alone({ bonus })).toEqual(["stage", "stop", "end"]);
    expect(alone({}, { sponsors: PRESENTED })).toEqual(["stage", "stop", "end"]);
  });

  it("keep the only stage on the road when no sign is there to bring it back", () => {
    const only = { category: aStage("a", quests("a", DONE, DONE)), folded: true };
    const items = trailOf({ ...trail([]), stages: [only] });
    expect(items.map((item) => item.id)).toEqual(["a0", "a1", "end"]);
  });

  it("make room for a sponsor on its stop", () => {
    const stage = aStage("a", quests("a", {}, {}));
    const plain = trailOf(trail([stage]));
    const sponsor = { id: "s", name: { ar: null, en: "Lamps" }, logo: null, banner: null };
    const sponsors = lookupOf({
      sponsors: [sponsor],
      tags: [{ kind: "quest", targetId: "a0", sponsorId: "s" }],
    } as unknown as Parameters<typeof lookupOf>[0]);
    const named = trailOf(trail([stage], { sponsors }));
    expect(named[0]?.row.height).toBeGreaterThan(plain[0]?.row.height ?? Number.POSITIVE_INFINITY);
    expect(named[1]?.row.height).toBe(plain[1]?.row.height);
  });

  it("are told anew each minute only while something counts time", () => {
    expect(counts({}, {}, DONE)).toBe(false);
    expect(counts({}, { state: "not_yet" })).toBe(true);
    expect(counts({}, { flash: { closesAt: "2026-12-24T13:00:00Z" } })).toBe(true);
    expect(counts({ resetsAt: "2026-12-24T21:00:00Z" }, DONE)).toBe(true);
  });
});

describe("the light that runs from a finished stop", () => {
  const stages = [aStage("a", quests("a", DONE, DONE)), aStage("b", quests("b", {}, {}))];
  const road = (nextId: string | null, open = false) => ({
    items: trailOf(trail(stages, { nextId, open })),
    stages,
    open,
    width: 354,
    words: 1,
  });

  it("leaves its lamp and ends in the middle of the stop after it, also past a sign", () => {
    const { items, ...rest } = road("b0");
    const from = items.find((item) => item.id === "a1");
    const to = items.find((item) => item.id === "b0");
    const playing = playingOf({ id: "a1", clock, walks: true }, { items, ...rest });
    expect(playing?.run.times[0]).toBe(SPANS.road[0]);
    expect(playing?.run.times.at(-1)).toBeCloseTo(SPANS.road[1]);
    const goal = (to?.row.top ?? 0) + (to?.row.height ?? 0) - 40 - 58 - (from?.row.top ?? 0);
    expect(playing?.run.y.at(-1)).toBe(goal);
    expect(playing?.run.x.at(-1)).toBe(354 - 60);
    expect(playing?.steps).toBe(playing === undefined ? 0 : playing.run.x.length - 2);
  });

  it("ends at the gate after the last stop, and opens it only when that was the last quest", () => {
    const playing = playingOf({ id: "b1", clock, walks: true }, road(null, true));
    expect(playing?.last).toBe(true);
    expect(playing?.run.x.at(-1)).toBe(177);
    expect(playingOf({ id: "b1", clock, walks: true }, road(null))?.last).toBe(false);
  });

  it("is not drawn for a stop that is put away under its sign", () => {
    expect(playingOf({ id: "gone", clock, walks: true }, road("b0"))).toBeUndefined();
  });

  it("raises the flag of the stage that the quest finished, and of no other", () => {
    expect(stageFinishedBy("a1", stages)).toBe("a");
    expect(stageFinishedBy("b0", stages)).toBeNull();
    expect(stageFinishedBy("gone", stages)).toBeNull();
    const flash = { ...DONE, flash: { closesAt: "2026-12-24T13:00:00Z" } };
    expect(stageFinishedBy("a1", [aStage("a", quests("a", DONE, flash))])).toBeNull();
    // One that can be done three times finished its stage the first time.
    const third = { ...DONE, repeatCap: 3, done: 3 };
    expect(stageFinishedBy("a1", [aStage("a", quests("a", DONE, third))])).toBeNull();
  });

  it("touches only the rows it passes, the finished sign, and the next stop when the fennec walks on", () => {
    const { items, ...rest } = road("b1");
    const moving = (walks: boolean) => {
      const playing = playingOf({ id: "a1", clock, walks }, { items, ...rest });
      return items.filter((item) => playing !== undefined && takesPart(item, playing));
    };
    expect(moving(true).map((item) => item.id)).toEqual(["a", "a1", "b1"]);
    expect(moving(false).map((item) => item.id)).toEqual(["a", "a1"]);
  });

  it("reaches a gate that stays shut: the road before it is lit, the gate itself does not change", () => {
    const items = trailOf(trail(stages, { nextId: "b0" }));
    const playing = playingOf(
      { id: "b1", clock, walks: false },
      { items, stages, open: false, width: 354, words: 1 },
    );
    const gate = items.at(-1);
    if (playing === undefined || gate === undefined) throw new Error("the road ends at the gate");
    expect([takesPart(gate, playing), changes(gate, playing)]).toEqual([true, false]);
    expect(changes(gate, { ...playing, last: true })).toBe(true);
  });
});

describe("an event's trail", () => {
  it.each([
    ["draft", false],
    ["scheduled", false],
    ["live", false],
    ["ended", true],
    ["archived", true],
  ])("in a %s event is over: %s", (statusNow, over) => {
    expect(isOver(statusNow)).toBe(over);
  });
});
