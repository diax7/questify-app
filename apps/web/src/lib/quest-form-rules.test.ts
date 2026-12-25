import { QUEST_TYPE_NAMES, QUEST_TYPES, type QuestVerification } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { NEW_LIVE_BLOCK } from "#src/lib/polls.ts";
import {
  clashes,
  flashChange,
  hoursPatch,
  pollChange,
  toggledVerification,
  typeChangePatch,
} from "#src/lib/quest-form-rules.ts";

const SCAN_ALL = QUEST_TYPES.scan_qr.verifications;

describe("which verification methods clash (ADR-240)", () => {
  const all: readonly QuestVerification[] = ["quest_qr", "my_qr", "nfc", "screen_qr", "kiosk"];
  const clashing = all.flatMap((method) =>
    all.filter((item) => clashes(method, item)).map((item) => `${method}|${item}`),
  );
  it("only the screen QR against a printed code or its NFC tag, both ways", () => {
    expect(clashing).toEqual([
      "quest_qr|screen_qr",
      "nfc|screen_qr",
      "screen_qr|quest_qr",
      "screen_qr|nfc",
    ]);
  });
});

describe("ticking and unticking a verification method", () => {
  const cases: readonly [string, QuestVerification[], QuestVerification, boolean, string[]][] = [
    ["ticking My QR keeps the others", ["quest_qr"], "my_qr", true, ["quest_qr", "my_qr"]],
    ["unticking My QR", ["quest_qr", "my_qr"], "my_qr", false, ["quest_qr"]],
    ["ticking NFC ticks the quest QR", ["my_qr"], "nfc", true, ["quest_qr", "my_qr", "nfc"]],
    ["unticking NFC leaves the QR", ["quest_qr", "nfc"], "nfc", false, ["quest_qr"]],
    [
      "ticking the screen QR unticks the QR and NFC",
      ["quest_qr", "nfc"],
      "screen_qr",
      true,
      ["screen_qr"],
    ],
    ["the screen QR keeps My QR", ["quest_qr", "my_qr"], "screen_qr", true, ["my_qr", "screen_qr"]],
    [
      "ticking the quest QR unticks the screen QR",
      ["screen_qr", "my_qr"],
      "quest_qr",
      true,
      ["quest_qr", "my_qr"],
    ],
    ["ticking NFC unticks the screen QR", ["screen_qr"], "nfc", true, ["quest_qr", "nfc"]],
    ["unticking the last method leaves none", ["my_qr"], "my_qr", false, []],
    ["ticking the kiosk keeps the quest QR", ["quest_qr"], "kiosk", true, ["quest_qr", "kiosk"]],
  ];
  it.each(cases)("%s", (_name, current, method, on, expected) => {
    expect(toggledVerification(SCAN_ALL, current, method, on)).toEqual(expected);
  });

  it("follows the order the type offers, not the order ticked", () => {
    expect(toggledVerification(SCAN_ALL, ["nfc", "my_qr"], "quest_qr", true)).toEqual([
      "quest_qr",
      "my_qr",
      "nfc",
    ]);
  });
});

describe("what changing the type resets", () => {
  it("sets the type, the config and the first verification method", () => {
    const config = { a: 1 };
    for (const type of QUEST_TYPE_NAMES) {
      const patch = typeChangePatch(type, config);
      expect(patch.type).toBe(type);
      expect(patch.config).toBe(config);
      expect(patch.verification).toEqual(QUEST_TYPES[type].verifications.slice(0, 1));
      expect("repeatCap" in patch).toBe(type === "meet");
    }
  });
  it("starts a meet quest at its default daily cap", () => {
    expect(typeChangePatch("meet", {}).repeatCap).toBe(10);
  });
});

describe("when a flash quest is seen", () => {
  const from = "2030-11-01T10:00";
  const until = "2030-11-01T10:10";
  const none = { opensAt: "", closesAt: "" };
  const both = { opensAt: from, closesAt: until };

  it("is exactly when it has both its hours", () => {
    const draft = { ...none, opensAt: from, flash: true };
    expect(hoursPatch({ closesAt: until }, draft)).toEqual({ closesAt: until, visible: true });
    expect(hoursPatch({ opensAt: "" }, { ...draft, closesAt: until })).toEqual({
      opensAt: "",
      visible: false,
    });
  });

  it("leaves it to its own setting for any other quest", () => {
    expect(hoursPatch({ closesAt: until }, { ...none, flash: false })).toEqual({ closesAt: until });
  });

  it("follows from ticking Flash, and what it was comes back when the tick goes", () => {
    const seen = { flash: false, visible: true };
    const hidden = { flash: false, visible: false };
    expect(flashChange(true, none, seen)).toEqual({ flash: true, visible: false });
    expect(flashChange(true, both, hidden)).toEqual({ flash: true, visible: true });
    expect(flashChange(false, none, seen)).toEqual({ flash: false, visible: true });
    expect(flashChange(false, none, hidden)).toEqual({ flash: false, visible: false });
    // One that was saved as a waiting flash quest was hidden for that alone.
    expect(flashChange(false, none, { flash: true, visible: false })).toEqual({
      flash: false,
      visible: true,
    });
  });

  it("is as it was when Live poll is ticked and the tick goes again", () => {
    const waiting = { ...none, config: { options: [] }, flash: true, visible: false };
    const live = { ...waiting, ...pollChange(true, waiting, waiting, false) };
    expect(live).toMatchObject({ flash: false, visible: true, config: { live: NEW_LIVE_BLOCK } });
    expect({ ...live, ...pollChange(false, live, waiting, true) }).toEqual(waiting);
    // Hours that were typed meanwhile count.
    expect(pollChange(false, { ...live, ...both }, waiting, true)).toMatchObject({ visible: true });
  });

  it("is not touched by Live poll on a vote that is no flash quest", () => {
    const hidden = { ...none, config: { options: [] }, flash: false, visible: false };
    const live = pollChange(true, hidden, hidden, false);
    expect(live).toEqual({ config: { options: [], live: NEW_LIVE_BLOCK } });
    expect(pollChange(false, { ...hidden, ...live }, hidden, false)).toEqual({
      config: { options: [] },
    });
  });
});
