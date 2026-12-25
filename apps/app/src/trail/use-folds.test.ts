import { describe, expect, it } from "vitest";
import { aQuest, aStage } from "#src/testing/quests.ts";
import { foldedAtFirst, stillFolded } from "#src/trail/use-folds.ts";

const quests = (stage: string, state: "done" | "open") =>
  Array.from({ length: 11 }, (_, at) => aQuest(`${stage}-${at}`, { state, done: 1 }));
const gate = aStage("gate", quests("gate", "done"));
const souk = aStage("souk", quests("souk", "done"));
const oasis = aStage("oasis", quests("oasis", "open"));
const event = [gate, souk, oasis];

describe("the stages under their signs", () => {
  it("puts the finished stages of a long event away, but not the one where a lantern catches light", () => {
    expect(foldedAtFirst(event, ["oasis-0", null])).toEqual(["gate", "souk"]);
    expect(foldedAtFirst(event, ["oasis-0", "souk-10"])).toEqual(["gate"]);
    expect(foldedAtFirst([souk], [null, null])).toEqual([]);
  });

  it("opens the stage of the next stop and of the one that catches light, and no other", () => {
    const folded = ["gate", "souk", "oasis"];
    expect(stillFolded(folded, event, ["oasis-3", null])).toEqual(["gate", "souk"]);
    expect(stillFolded(folded, event, ["oasis-3", "gate-2"])).toEqual(["souk"]);
    expect(stillFolded(folded, event, [null, null])).toEqual(folded);
  });
});
