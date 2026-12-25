import { describe, expect, it } from "vitest";
import { caseQuestion, type CaseAction } from "#src/components/inbox/case-questions.ts";
import { translatorFor } from "#src/lib/language.ts";

const flag = {
  id: "7",
  paused: false,
  player: { enrollmentId: "e1", username: "sara_88" },
} as const;
const asked = (action: CaseAction, over: Readonly<{ paused?: boolean }> = {}) =>
  caseQuestion(action, {
    flag: { ...flag, ...over },
    name: "@sara_88",
    t: translatorFor("en"),
  });

describe("the question before an action on a case", () => {
  it("clears a case with the note that was written, or none", () => {
    const question = asked("clear");
    expect(question.note).toBe(true);
    expect(question.call("fine")).toEqual({
      method: "POST",
      path: "/flags/7/resolve",
      payload: { resolution: "cleared", note: "fine" },
    });
    expect(question.call("").payload).toEqual({ resolution: "cleared", note: null });
  });

  it("closes a case after points were taken back", () => {
    expect(asked("close").call("")).toEqual({
      method: "POST",
      path: "/flags/7/resolve",
      payload: { resolution: "points_removed", note: null },
    });
  });

  it("pauses redeeming in red, and resumes it plainly", () => {
    const pause = asked("pause");
    expect(pause.tone).toBe("danger");
    expect(pause.title).toContain("@sara_88");
    expect(pause.call("")).toEqual({
      method: "PUT",
      path: "/players/e1/redeem-pause",
      payload: { paused: true },
    });
    const resume = asked("pause", { paused: true });
    expect(resume.tone).toBeUndefined();
    expect(resume.call("").payload).toEqual({ paused: false });
    expect(resume.says).not.toBe(pause.says);
  });

  it("bans in red, by name, and never offers a note the server would not keep", () => {
    const ban = asked("ban");
    expect(ban.tone).toBe("danger");
    expect(ban.note).toBe(false);
    expect(ban.title).toBe("Ban @sara_88?");
    expect(ban.call("")).toEqual({
      method: "PUT",
      path: "/players/e1/ban",
      payload: { banned: true },
    });
  });
});
