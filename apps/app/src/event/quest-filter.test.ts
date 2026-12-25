import { expect, it } from "vitest";
import { filterQuests } from "#src/event/quest-filter.ts";
import { aQuest } from "#src/testing/quests.ts";

const quests = [
  aQuest("locked", { state: "locked" }),
  aQuest("open"),
  aQuest("done", { state: "done" }),
  aQuest("later", { state: "not_yet" }),
  aQuest("begun", { repeatCap: 3, done: 1 }),
  aQuest("sent", { waiting: 1 }),
  aQuest("newer", { type: "hologram" }),
];
const shown = (choice: "all" | "open" | "done") => filterQuests(quests, choice).map(({ id }) => id);

it("keeps every quest among all, in the organizer's order", () => {
  expect(filterQuests(quests, "all")).toBe(quests);
  expect(filterQuests([], "done")).toEqual([]);
});

it("counts as open what can be played now: not an answer in review, nor a type this app does not know", () => {
  expect(shown("open")).toEqual(["open", "begun"]);
  expect(shown("done")).toEqual(["done"]);
});
