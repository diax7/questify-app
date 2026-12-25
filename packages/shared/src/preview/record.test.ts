import { describe, expect, it } from "vitest";
import { eventRecapSchema } from "#src/questify/recap";
import { playerQuests } from "./quests";
import { activityBody, recapBody } from "./record";
import { sampleOf, type PreviewStanding } from "./sample";
import type { PreviewCategory, PreviewEvent } from "./team";

const NOW = new Date("2026-12-24T09:00:00.000Z");
const both = (text: string) => ({ ar: `${text} ع`, en: text });

const EVENT: PreviewEvent = {
  id: "00000000-0000-4000-8000-000000000100",
  joinCode: "LANTERN",
  name: { ar: null, en: "Lantern" },
  kind: "physical",
  access: "public",
  venue: both("Hall"),
  venuePin: null,
  timezone: "Asia/Riyadh",
  // Past midnight in Riyadh: the day of the event is the city's own.
  startsAt: "2027-01-10T22:00:00.000Z",
  endsAt: "2027-01-12T20:00:00.000Z",
};

const CATEGORY: PreviewCategory = {
  id: "stage",
  name: both("Start"),
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 25,
  refresh: "none",
  hidden: false,
  quests: [1, 2, 3, 4].map((n) => ({
    id: `quest-${n}`,
    type: "scan_qr",
    title: { ar: null, en: `Quest ${n}` },
    description: both("What to do"),
    points: n * 10,
    repeatCap: 1,
    opensAt: null,
    closesAt: null,
    visible: true,
    config: {},
    verification: ["quest_qr"],
    place: null,
  })),
};

const at = (standing: PreviewStanding) => {
  const sample = sampleOf(EVENT, standing, NOW);
  return { sample, quests: playerQuests([CATEGORY], () => true, sample) };
};
const linesAt = (standing: PreviewStanding) => {
  const { sample, quests } = at(standing);
  return { sample, quests, ...activityBody(EVENT, sample, quests) };
};

describe("the points record of the player on the phone", () => {
  it("is empty until they have done something", () => {
    expect(linesAt("before").entries).toEqual([]);
    expect(linesAt("first").entries).toEqual([]);
  });

  it("adds up to their score, a finished stage's own points among them", () => {
    const { entries, quests } = linesAt("done");
    expect(entries.map(({ kind, scoreDelta }) => [kind, scoreDelta])).toEqual([
      ["bonus", 25],
      ["quest", 40],
      ["quest", 30],
      ["quest", 20],
      ["quest", 10],
    ]);
    expect(entries.reduce((sum, { balanceDelta }) => sum + balanceDelta, 0)).toBe(quests.score);
  });

  it("names every line in both languages, the newest first and none before the event began", () => {
    const { entries, sample } = linesAt("halfway");
    expect(entries.map(({ title }) => title)).toEqual([
      { ar: "Quest 2", en: "Quest 2" },
      { ar: "Quest 1", en: "Quest 1" },
    ]);
    const times = entries.map((entry) => Date.parse(entry.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(times.every((time) => time < sample.now)).toBe(true);
    // The event has only just begun: its oldest lines stand at its first moment.
    const early = activityBody(
      EVENT,
      { ...sample, now: Date.parse(EVENT.startsAt) },
      at("done").quests,
    );
    expect(new Set(early.entries.map((entry) => entry.at))).toEqual(new Set([EVENT.startsAt]));
  });
});

describe("the recap of the event on the phone", () => {
  const { sample, quests } = at("after");

  it("is one the app can read, on the event's own day in its own city", () => {
    const recap = recapBody(EVENT, sample, quests, true);
    expect(eventRecapSchema.parse(recap)).toEqual(recap);
    expect(recap).toMatchObject({
      event: { name: { ar: "Lantern", en: "Lantern" }, date: "2027-01-11" },
      rank: { state: "final" },
      questsDone: 3,
    });
  });

  it("names no place where there is no ranking", () => {
    const { rank } = recapBody(EVENT, sample, quests, false);
    expect(rank).toEqual({ state: "unranked", value: null });
  });
});
