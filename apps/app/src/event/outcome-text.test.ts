import { createTranslator, DEFAULT_TERMS, MESSAGES, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { resultAnswerOf, roundAnswerOf } from "#src/event/games.ts";
import { metAnswerOf, passAnswerOf } from "#src/event/meet.ts";
import { toldOf, type Refused } from "#src/event/outcome-text.ts";
import { stampAnswer } from "#src/event/passport.ts";
import { uploadAnswer } from "#src/event/photos.ts";
import { quizStepOf, votedOf } from "#src/event/plays.ts";
import { completionAnswer, type NotOpenReason } from "#src/event/quests-api.ts";
import { revealAnswer } from "#src/event/reveal.ts";
import { sendAnswer } from "#src/event/submissions.ts";
import { surveyPaidOf } from "#src/event/survey-share.ts";
import { withWords } from "#src/i18n/words.ts";
import { tapAnswerOf } from "#src/nfc/nfc-api.ts";
import { refused } from "#src/testing/answers.ts";

const translate = createTranslator(MESSAGES);
const told = (answer: Refused, language: Language = "en") =>
  toldOf(
    answer,
    withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
    language,
  );

const PAUSE = { ar: "نعود بعد الصلاة، الساعة 4:10.", en: "Back after prayer, at 4:10." };

/** Every way a quest is played, as the app reads its door. */
const DOORS = {
  "a code or a scan": completionAnswer,
  "an NFC tag": tapAnswerOf,
  "a stamp of a stamp card": stampAnswer,
  "a secret code": revealAnswer,
  "a meeting": metAnswerOf,
  "a meet code to show": passAnswerOf,
  "a round of a game": (answer: Parameters<typeof completionAnswer>[0]) =>
    roundAnswerOf(answer, "quest-1", 0),
  // It waits and goes out again (Q-180); this is what the player reads meanwhile.
  "a game's result": (answer: Parameters<typeof completionAnswer>[0]) => {
    const read = resultAnswerOf(answer);
    return read.kind === "waits" ? read.why : read;
  },
  "a vote or a share": votedOf,
  "a survey": surveyPaidOf,
  "a quiz": quizStepOf,
  "a sent answer": sendAnswer,
  "a photo": uploadAnswer,
} as const;
const doors = Object.entries(DOORS);

describe("a refusal at every door (CW-03)", () => {
  it.each(doors)("a pause of play at %s shows the admin's sentence, calmly", (_name, read) => {
    const answer = read(refused(503, "maintenance", {}, PAUSE)) as Refused;
    expect(told(answer, "en")).toEqual({ text: PAUSE.en, calm: true });
    expect(told(answer, "ar")).toEqual({ text: PAUSE.ar, calm: true });
  });

  it.each(doors)(
    "a refusal this build does not know at %s says what the server said",
    (_n, read) => {
      const busy = { ar: "الخدمة مشغولة.", en: "The service is busy." };
      const answer = read(refused(503, "a_new_reason", {}, busy)) as Refused;
      expect(told(answer, "en")).toEqual({ text: busy.en, calm: false });
      expect(told(answer, "ar")).toEqual({ text: busy.ar, calm: false });
    },
  );

  it.each(doors)("a server error without a word at %s is a lost connection", (_name, read) => {
    expect(read(refused(502, "bad_gateway", {}, null))).toEqual({ kind: "network" });
  });
});

describe("toldOf", () => {
  const NOT_OPEN: readonly NotOpenReason[] = [
    "event_not_live",
    "hidden",
    "paused",
    "not_started",
    "ended",
    "not_for_you",
    "community_locked",
    "category_not_started",
    "category_locked",
    "order_locked",
  ];

  it("has a sentence of its own for each reason a quest is not open", () => {
    const said = NOT_OPEN.map((reason) => told({ kind: "not_open", reason })?.text);
    expect(new Set(said).size).toBe(NOT_OPEN.length);
    expect(told({ kind: "not_open", reason: undefined })?.text).toBe("Not available right now");
  });

  it("tells a wrong code from one that was used already", () => {
    const problem = { ar: "هذا الرمز لا يعمل هنا.", en: "This code doesn't work here." };
    expect(told({ kind: "wrong_code", problem }, "ar")?.text).toBe(problem.ar);
    expect(told({ kind: "limit" })?.text).toBe("Already done. It won't count again.");
  });

  it("says how far the player is, how long to wait, and that the phone is offline", () => {
    const far = { kind: "location_refused", reason: "not_here", distanceM: 250 } as const;
    expect(told(far)?.text).toContain("250");
    expect(told({ ...far, distanceM: null })?.text).toBe("You're not at the spot yet.");
    expect(told({ kind: "wait", seconds: 120 })?.text).toContain("2");
    expect(told({ kind: "network" })?.text).toMatch(/connection/i);
  });

  it("still says something when the server's sentence is missing", () => {
    const bare = [
      { kind: "wrong_code", problem: null },
      { kind: "failed" },
      { kind: "refused", code: "a_new_reason", message: null },
    ] as const;
    for (const answer of bare) {
      expect(told(answer)?.text).toBe("Couldn't complete the quest. Try again.");
    }
    expect(told({ kind: "paused", problem: null })).toEqual({
      text: "Not available right now",
      calm: true,
    });
  });

  it("leaves to the screen what is not said in words here", () => {
    expect(told({ kind: "reload" })).toBeNull();
    expect(told({ kind: "signed_out" })).toBeNull();
  });
});
