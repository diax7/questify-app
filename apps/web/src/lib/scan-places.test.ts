import { describe, expect, it } from "vitest";
import {
  pairedFor,
  placesOf,
  signsOf,
  unprintedOf,
  waitsForDevice,
  type ScanPlace,
} from "#src/lib/scan-places.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";

type Ways = QuestView["verification"];

const scan = (...verification: Ways) => ({ type: "scan_qr" as const, verification });
const step = (id: string) => ({ id, name: { ar: null, en: id }, position: 0 });

describe("where a quest is scanned", () => {
  it("is at its sign when its code is printed, whatever else is on", () => {
    for (const quest of [scan("quest_qr"), scan("quest_qr", "my_qr", "nfc", "kiosk")]) {
      expect(signsOf(quest)).toBe(1);
      expect(placesOf(quest)).toEqual([]);
    }
  });

  it("is at a station, at a kiosk or by an operator when it is not", () => {
    expect(placesOf(scan("my_qr", "kiosk", "screen_qr"))).toEqual(["station", "kiosk", "operator"]);
    expect(placesOf(scan("kiosk"))).toEqual(["kiosk"]);
    expect(signsOf(scan("screen_qr"))).toBe(0);
  });

  it("is at one sign for every step of a stamp card", () => {
    const card = { type: "passport" as const, verification: [], steps: [step("one"), step("two")] };
    expect(signsOf(card)).toBe(2);
    expect(placesOf(card)).toEqual([]);
    expect(signsOf({ type: "passport", verification: [] })).toBe(0);
  });

  it("is a check-in's sign as well, and nothing for a quest that has none", () => {
    expect(signsOf({ type: "location", verification: ["quest_qr"] })).toBe(1);
    for (const quest of [
      { type: "challenge" as const, verification: ["my_qr" as const] },
      { type: "quiz" as const, verification: [] },
    ]) {
      expect([signsOf(quest), placesOf(quest)]).toEqual([0, []]);
    }
  });
});

const quest = (id: string, verification: Ways, type = "scan_qr") =>
  ({ id, type, verification, title: { ar: null, en: id } }) as unknown as QuestView;
const stage = (id: string, quests: readonly QuestView[]) =>
  ({ id, name: { ar: null, en: id }, quests }) as unknown as CategoryView;

describe("the quests without a printed code", () => {
  it("stand in the order of the trail, each with its stage and where it is scanned", () => {
    const stages = [
      stage("gate", [quest("lantern", ["screen_qr", "kiosk"]), quest("sign", ["quest_qr"])]),
      stage("souk", [quest("coffee", ["my_qr"], "challenge"), quest("door", ["my_qr"])]),
    ];
    expect(unprintedOf(stages)).toEqual([
      {
        id: "lantern",
        stageId: "gate",
        stage: { ar: null, en: "gate" },
        title: { ar: null, en: "lantern" },
        step: null,
        places: ["station", "kiosk"],
      },
      expect.objectContaining({ id: "door", stageId: "souk", places: ["operator"] }),
    ]);
  });
});

const device = (id: string, change: object = {}) => ({
  id,
  kind: "station" as const,
  label: id,
  questId: "lantern",
  status: "active" as const,
  ...change,
});

describe("the devices of a quest", () => {
  const devices = [
    device("gate"),
    device("gone", { status: "revoked" }),
    device("elsewhere", { questId: "other" }),
    device("stage", { kind: "screen", questId: null }),
    device("desk", { kind: "kiosk", questId: "other" }),
  ];
  const waits = (id: string, ...places: ScanPlace[]) => waitsForDevice({ id, places }, devices);

  it("are those of the kind that are paired for it now", () => {
    expect(pairedFor(devices, "lantern", "station").map(({ id }) => id)).toEqual(["gate"]);
    expect(pairedFor(devices, "lantern", "kiosk")).toEqual([]);
    expect(pairedFor(devices, "lantern", "operator")).toEqual([]);
  });

  it("are waited for only when nothing else scans it", () => {
    expect(waits("lantern", "station", "kiosk")).toBe(false);
    expect(waits("lantern", "kiosk")).toBe(true);
    expect(waits("lantern", "kiosk", "operator")).toBe(false);
    expect(waits("nobody", "station")).toBe(true);
  });
});
