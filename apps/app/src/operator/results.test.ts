import { createTranslator, DEFAULT_TERMS, MESSAGES, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { withWords } from "#src/i18n/words.ts";
import type { ScanAnswer } from "#src/operator/operator-api.ts";
import { awardWords, deskWords, doorWords, stationWords, tagWords } from "#src/operator/results.ts";

type Speech = Parameters<typeof stationWords>[2];
type Scanned = Extract<ScanAnswer, { kind: "result" }>;
const translate = createTranslator(MESSAGES);
const speech = (language: Language): Speech => ({
  language,
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
});
const [en, ar] = [speech("en"), speech("ar")];
const NOURA = { username: "noura", avatar: "falcon", fullName: null };
const green = (more: Partial<Scanned> = {}, bonusPoints: number | null = null): Scanned => ({
  kind: "result",
  practice: false,
  result: { color: "green", points: 1250, player: NOURA, bonusPoints },
  ...more,
});

describe("what a station scan says (FR-924)", () => {
  it("shows the points as large digits, who it was, and the station", () => {
    expect(stationWords(green(), "Coffee", en)).toEqual({
      look: "green",
      word: "+1,250",
      digits: true,
      player: NOURA,
      lines: ["Coffee"],
    });
  });

  it("puts the plus before the number in Arabic too", () => {
    expect(stationWords(green(), "القهوة", ar).word).toBe("\u200e+1,250");
  });

  it("says in words that it was done before, or why it was refused", () => {
    const before: Scanned = {
      kind: "result",
      practice: false,
      result: { color: "orange", player: NOURA },
    };
    expect(stationWords(before, "Coffee", en)).toMatchObject({
      look: "orange",
      word: "Already completed",
    });
    const refused: Scanned = {
      kind: "result",
      practice: false,
      result: { color: "red", reason: "operator.red.selfScan", player: null },
    };
    expect(stationWords(refused, "Coffee", en)).toMatchObject({
      look: "red",
      word: "You can't scan your own code",
      player: null,
    });
  });

  it("says of a practice scan that nothing was saved, and what the first ones would also earn", () => {
    const { lines } = stationWords(green({ practice: true }, 20), "Coffee", en);
    expect(lines).toHaveLength(3);
    expect(lines?.[1]).toContain("20");
    expect(lines?.[2]).toBe("Practice · not saved");
    expect(stationWords(green({ practice: true }), "Coffee", en).lines).toHaveLength(2);
  });
});

const door = (more: Partial<Parameters<typeof doorWords>[0]>) =>
  doorWords(
    { color: "green", message: "door.checkedIn", player: NOURA, points: 0, ...more },
    "Meet the falcons",
    en,
    DEFAULT_TERMS,
  );

describe("what a session's door says (FR-1791)", () => {
  it("says that the person is in, and what the session pays", () => {
    expect(door({ points: 50 })).toEqual({
      look: "green",
      word: "Checked in",
      player: NOURA,
      lines: ["Meet the falcons", expect.stringContaining("+50")],
    });
    expect(door({}).lines).toEqual(["Meet the falcons"]);
  });

  it("promises no points to someone who was in before", () => {
    expect(door({ color: "orange", message: "door.already", points: 50 })).toMatchObject({
      look: "orange",
      lines: ["Meet the falcons"],
    });
  });
});

describe("what the desk says before it opens a player's page (FR-925)", () => {
  const cap = {
    id: "r1",
    kind: "item",
    name: { ar: "قبعة", en: "Cap" },
    photo: null,
    reservedUntil: null,
    ready: false,
    offered: false,
    offerUntil: null,
    rank: null,
    questReward: false,
  } as const;
  const found = { kind: "found", player: NOURA, active: true, hold: null, items: [] } as const;

  it("says that nothing waits, and names the player once, so the next one can step up without a tap", () => {
    expect(deskWords(found, { sells: false }, en)).toEqual({
      look: "orange",
      word: "No prize due",
      player: NOURA,
    });
  });

  it("opens the page for a prize, for a desk that sells, and while the desk is not known", () => {
    expect(deskWords({ ...found, items: [cap] }, { sells: false }, en)).toBeNull();
    expect(deskWords(found, { sells: true }, en)).toBeNull();
    expect(deskWords(found, null, en)).toBeNull();
  });

  it("turns someone away who is no longer in the event, also at a desk that sells", () => {
    const gone = { ...found, active: false };
    expect(deskWords(gone, { sells: true }, en)).toMatchObject({ look: "red", player: NOURA });
    expect(deskWords({ ...gone, items: [cap] }, { sells: false }, en)).toBeNull();
  });
});

describe("what an award by hand says (FR-308)", () => {
  const form = {
    capEach: 200,
    capDay: 500,
    leftToday: 450,
    live: true,
    quests: [{ id: "q1", title: { ar: "القهوة", en: "Coffee" }, points: 40, type: "challenge" }],
  };
  const draft = {
    mode: "points",
    questId: "q1",
    points: "50",
    reason: " Helped the team ",
  } as const;

  it("shows the points as a scan does, to whom, and why", () => {
    expect(awardWords({ points: 50 }, draft, { form, player: NOURA }, en)).toEqual({
      look: "green",
      word: "+50",
      digits: true,
      player: NOURA,
      lines: ["Helped the team"],
    });
  });

  it("names the quest when its points were given, and only then", () => {
    const quest = { ...draft, mode: "quest" } as const;
    const { lines } = awardWords({ points: 40 }, quest, { form, player: NOURA }, ar);
    expect(lines).toEqual(["القهوة", "Helped the team"]);
    const gone = awardWords({ points: 40 }, quest, { form: null, player: NOURA }, en);
    expect(gone.lines).toEqual(["Helped the team"]);
  });
});

describe("what a written tag says (FR-312)", () => {
  const quest = { ar: "القهوة", en: "Coffee" };

  it("is ready for its quest", () => {
    expect(tagWords({ lockMissed: false, quest }, { replaced: null }, en)).toEqual({
      look: "green",
      word: "Tag ready for Coffee",
      lines: [],
    });
  });

  it("asks for another look when the lock did not take, and names the tag it replaced", () => {
    const replaced = { label: "", quest: { ar: "البوابة", en: "Gate" } };
    const said = tagWords({ lockMissed: true, quest }, { replaced }, en);
    expect(said.look).toBe("orange");
    expect(said.lines).toEqual([
      "The tag wasn't locked. Write it again to lock it.",
      "It replaces Unnamed tag (Gate)",
    ]);
    const named = tagWords(
      { lockMissed: false, quest },
      { replaced: { ...replaced, label: "Door" } },
      en,
    );
    expect(named).toMatchObject({ look: "green", lines: ["It replaces Door (Gate)"] });
  });
});
