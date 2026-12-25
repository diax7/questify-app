import { describe, expect, it } from "vitest";
import { podiumNames } from "#src/climb/podium-names.ts";
import type { ShownRow } from "#src/event/ranking.ts";

/** The words of a block on a phone of 390 points, and on one of 320. */
const [WIDE, NARROW] = [105, 82];
const both = (fullName: string | null, username: string): ShownRow => ({
  key: username,
  rank: 1,
  username,
  fullName,
  names: "both",
  avatar: "falcon",
  equipment: { character: null, title: null, frame: null },
  score: 400,
  isMe: false,
  hidden: false,
});
const [NOURA, SARA, ALI] = [
  both("نورة الحربي", "Dana_K"),
  both("سارة العتيبي", "Rakan"),
  both("علي", "LamaS"),
];

describe("podiumNames", () => {
  it("gives the name and the username a line each where the event shows both", () => {
    expect(podiumNames([NOURA, SARA, ALI], WIDE)).toEqual({ lines: 2, handles: true });
    // Somebody without a full name is named by the username, and has no second line.
    expect(podiumNames([NOURA, both(null, "Rakan")], WIDE)).toEqual({ lines: 2, handles: true });
  });

  it("leaves all three with their names alone when one of them needs two lines", () => {
    const long = both("عبدالرحمن بن محمد الشمري", "LamaS");
    expect(podiumNames([NOURA, SARA, long], WIDE)).toEqual({ lines: 2, handles: false });
  });

  it("does the same for a username that has no room in its line, and then one line is enough", () => {
    const long = both("علي", "keeper_of_the_lanterns");
    expect(podiumNames([NOURA, SARA, long], WIDE)).toEqual({ lines: 1, handles: false });
    expect(podiumNames([both("علي", "wanderer_99")], NARROW).handles).toBe(false);
  });

  it("needs one line for usernames, and for nobody", () => {
    const row = { ...NOURA, names: "username" } as const;
    expect(podiumNames([row], WIDE)).toEqual({ lines: 1, handles: false });
    expect(podiumNames([{ ...NOURA, hidden: true }], WIDE)).toEqual({ lines: 1, handles: false });
    expect(podiumNames([], WIDE)).toEqual({ lines: 1, handles: false });
  });
});
