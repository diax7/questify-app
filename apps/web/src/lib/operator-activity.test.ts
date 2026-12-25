import { MESSAGES, type OperatorActivityRow, type OperatorRecent } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  actSays,
  actionKey,
  isQuiet,
  issueKey,
  messageMax,
  messageProblem,
  minutesQuiet,
  nextRecent,
  readActivity,
  refusedMessage,
  summaryOf,
} from "#src/lib/operator-activity.ts";

const AS_OF = "2026-11-02T10:00:00+00:00";
const row = (over: Partial<OperatorActivityRow> = {}): OperatorActivityRow => ({
  id: "7d1c9d3e-5b0a-4c9e-8d31-5a3f6c2b9e11",
  username: "nora",
  scansHour: 0,
  scans: 0,
  awards: 0,
  handOvers: 0,
  handled: 0,
  lastAt: null,
  lastAction: null,
  stations: [],
  ...over,
});
const act = (over: Partial<OperatorRecent>): OperatorRecent => ({
  at: AS_OF,
  action: "hand_over",
  operatorId: "7d1c9d3e-5b0a-4c9e-8d31-5a3f6c2b9e11",
  username: "nora",
  questId: null,
  titleAr: null,
  titleEn: null,
  ...over,
});
/** The line without the marks that keep a name's own direction. */
const said = (one: OperatorRecent, language: "ar" | "en"): string =>
  actSays(one, language, translatorFor(language)).replace(/[\u2068\u2069]/gu, "");
const refusal = (details: unknown) => ({ code: "invalid_briefing", details });
const minutesAgo = (minutes: number): string =>
  new Date(new Date(AS_OF).getTime() - minutes * 60_000).toISOString();

describe("how long an operator has been quiet", () => {
  it("counts whole minutes on the read's own clock, and none for an operator who never acted", () => {
    expect(minutesQuiet(minutesAgo(12), AS_OF)).toBe(12);
    expect(minutesQuiet(minutesAgo(12.9), AS_OF)).toBe(12);
    expect(minutesQuiet(AS_OF, AS_OF)).toBe(0);
    expect(minutesQuiet("2026-11-02T10:00:05+00:00", AS_OF)).toBe(0);
    expect(minutesQuiet(null, AS_OF)).toBeNull();
  });

  it("calls an operator quiet from 30 minutes, and one who never acted quiet too", () => {
    expect(isQuiet(row({ lastAt: minutesAgo(29) }), AS_OF)).toBe(false);
    expect(isQuiet(row({ lastAt: minutesAgo(30) }), AS_OF)).toBe(true);
    expect(isQuiet(row({ lastAt: minutesAgo(45) }), AS_OF)).toBe(true);
    expect(isQuiet(row(), AS_OF)).toBe(true);
  });
});

describe("the tiles", () => {
  it("adds the event's numbers and counts the operators who are not quiet", () => {
    const rows = [
      row({ lastAt: minutesAgo(2), scansHour: 5, scans: 40, awards: 1, handOvers: 2 }),
      row({ lastAt: minutesAgo(31), scansHour: 0, scans: 12, awards: 0, handOvers: 1 }),
      row(),
    ];
    expect(summaryOf(rows, AS_OF)).toEqual({
      active: 1,
      scansHour: 5,
      scans: 52,
      awards: 1,
      handOvers: 3,
    });
    expect(summaryOf([], AS_OF)).toEqual({
      active: 0,
      scansHour: 0,
      scans: 0,
      awards: 0,
      handOvers: 0,
    });
  });
});

describe("the latest-actions steps", () => {
  it("grows 5, 25, 50 and then stops", () => {
    expect(nextRecent(5)).toBe(25);
    expect(nextRecent(25)).toBe(50);
    expect(nextRecent(50)).toBeNull();
    expect(nextRecent(1)).toBe(5);
  });
});

describe("words", () => {
  it("names every action and every issue", () => {
    for (const action of [
      "scan",
      "check_in",
      "award",
      "hand_over",
      "cancel",
      "review",
      "answer",
    ] as const) {
      expect(actionKey(action)).toMatch(/^operatorActivity\.action\.[a-z][a-zA-Z]*$/);
      expect(MESSAGES[actionKey(action)]).toBeDefined();
    }
    expect(issueKey("too_long")).toBe("briefing.issue.tooLong");
    expect(issueKey("looks_like_phone")).toBe("briefing.issue.looksLikePhone");
  });
});

describe("one of the latest actions", () => {
  it("says what was handed over and to whom", () => {
    const coffee = act({ player: "sara", rewardAr: "قهوة", rewardEn: "Coffee" });
    expect(said(coffee, "en")).toBe("Handed over: Coffee → @sara");
    expect(said(coffee, "ar")).toBe("تسليم جائزة: قهوة ← @sara");
  });

  it("names the station of a scan, and whoever deleted the account since", () => {
    const quest = { questId: "9a1c9d3e-5b0a-4c9e-8d31-5a3f6c2b9e22", titleAr: "البوابة" };
    expect(said(act({ action: "scan", ...quest, player: null }), "en")).toBe(
      "Scanned: البوابة → Deleted account",
    );
  });

  it("leaves out what is not known of it", () => {
    expect(said(act({ action: "answer", player: "sara" }), "en")).toBe("Replied → @sara");
    expect(said(act({ action: "review" }), "en")).toBe("Reviewed");
  });
});

describe("readActivity", () => {
  it("takes the API's answer, and nothing that is not one", () => {
    const answer = { asOf: AS_OF, reachable: 1, operators: [row()], recent: [], briefings: [] };
    expect(readActivity(answer)).toEqual(answer);
    expect(readActivity({ ...answer, reachable: "1" })).toBeUndefined();
    expect(readActivity(null)).toBeUndefined();
  });
});

describe("a message to the operators", () => {
  const draft = { titleAr: "اجتماع", titleEn: "Meeting", bodyAr: "الآن", bodyEn: "Now" };

  it("has a title of 60 and a text of 140 characters at most", () => {
    expect(messageMax("titleAr")).toBe(60);
    expect(messageMax("bodyEn")).toBe(140);
    expect(messageProblem(draft, "titleEn")).toBeNull();
    expect(messageProblem({ ...draft, titleEn: "  " }, "titleEn")).toBeNull();
    expect(messageProblem({ ...draft, titleAr: "", titleEn: "  " }, "titleEn")).toBe("required");
    expect(messageProblem({ ...draft, titleEn: "x".repeat(61) }, "titleEn")).toBe("too_long");
    expect(messageProblem({ ...draft, bodyEn: "x".repeat(140) }, "bodyEn")).toBeNull();
  });

  it("that was refused says for which field and why", () => {
    expect(refusedMessage(refusal({ field: "bodyAr", issue: "looks_like_phone" }))).toEqual({
      field: "bodyAr",
      issue: "looks_like_phone",
    });
    expect(refusedMessage(refusal({ field: "bodyAr", issue: "something_new" }))).toBeNull();
    expect(refusedMessage(refusal({ field: "other", issue: "required" }))).toBeNull();
    expect(refusedMessage({ code: "event_closed" })).toBeNull();
    expect(refusedMessage(undefined)).toBeNull();
  });
});
