import { describe, expect, it } from "vitest";
import { banQuestion, pauseQuestion } from "#src/components/players/standing-questions.ts";
import { translatorFor } from "#src/lib/language.ts";

const t = translatorFor("en");
const sara = { id: "e1", name: "@sara_88" };

describe("the question before a player's standing changes", () => {
  it("pauses redeeming in red, by name, and resumes it plainly", () => {
    const pause = pauseQuestion(sara, true, t);
    expect(pause.tone).toBe("danger");
    expect(pause.title).toContain("@sara_88");
    expect(pause.call).toEqual({
      method: "PUT",
      path: "/players/e1/redeem-pause",
      payload: { paused: true },
    });
    const resume = pauseQuestion(sara, false, t);
    expect(resume.tone).toBeUndefined();
    expect(resume.call.payload).toEqual({ paused: false });
    expect([resume.title, resume.go, resume.says]).not.toEqual([pause.title, pause.go, pause.says]);
  });

  it("bans in red, by name, and lifts a ban plainly", () => {
    const ban = banQuestion(sara, true, t);
    expect(ban.tone).toBe("danger");
    expect(ban.title).toBe("Ban @sara_88?");
    expect(ban.call).toEqual({
      method: "PUT",
      path: "/players/e1/ban",
      payload: { banned: true },
    });
    const lift = banQuestion(sara, false, t);
    expect(lift.tone).toBeUndefined();
    expect(lift.call.payload).toEqual({ banned: false });
    expect([lift.title, lift.go, lift.says]).not.toEqual([ban.title, ban.go, ban.says]);
  });
});
