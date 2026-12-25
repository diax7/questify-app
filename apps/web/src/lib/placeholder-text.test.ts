import { MESSAGES, placeholdersOf } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { keepWhole, missingFrom, piecesOf, putBack } from "#src/lib/placeholder-text.ts";

const NAMES = ["points", "player"];

/** What a box holds after `typed` took the place of the marked part: "Hi [there]" with the part in brackets. */
function typing(marked: string, typed: string): Readonly<{ text: string; caret: number }> {
  const start = marked.indexOf("[");
  const end = marked.indexOf("]") - 1;
  const before = marked.replace("[", "").replace("]", "");
  const after = before.slice(0, start) + typed + before.slice(end);
  return keepWhole(before, after, start + typed.length, NAMES);
}

/** The text with a bar where the caret goes. */
const withCaret = ({ text, caret }: Readonly<{ text: string; caret: number }>): string =>
  `${text.slice(0, caret)}|${text.slice(caret)}`;

const after = (marked: string, typed: string): string => withCaret(typing(marked, typed));

describe("a text cut at its placeholders", () => {
  it("keeps every letter, in its place", () => {
    expect(piecesOf("You have {points}, {player}")).toEqual([
      { text: "You have ", at: 0, placeholder: false },
      { text: "{points}", at: 9, placeholder: true },
      { text: ", ", at: 17, placeholder: false },
      { text: "{player}", at: 19, placeholder: true },
    ]);
    expect(piecesOf("")).toEqual([]);
  });

  it("finds the placeholders the texts of the app have, and no other", () => {
    const texts = Object.values(MESSAGES).flatMap(({ ar, en }) => [ar, en]);
    const wrong = texts.filter((text) => {
      const pieces = piecesOf(text);
      const names = pieces.filter((one) => one.placeholder).map((one) => one.text.slice(1, -1));
      return (
        pieces.map((one) => one.text).join("") !== text ||
        [...new Set(names)].toSorted().join() !== placeholdersOf(text).join()
      );
    });
    expect(wrong).toEqual([]);
  });

  it("names those a text lacks", () => {
    expect(missingFrom("{player}: {points}", "{points} for you")).toEqual(["player"]);
    expect(missingFrom("Home", "")).toEqual([]);
  });
});

describe("typing around a placeholder", () => {
  it("changes nothing about plain words", () => {
    expect(after("Hello[]", "!")).toBe("Hello!|");
    expect(after("He[l]lo", "")).toBe("He|lo");
    expect(after("[Hello]", "Bye")).toBe("Bye|");
    expect(after("You have [ten] {points}", "many")).toBe("You have many| {points}");
    expect(after("[]{points}", "+")).toBe("+|{points}");
    expect(after("{points}[]", "!")).toBe("{points}!|");
  });

  it("takes what is typed into one behind it", () => {
    expect(after("Hi {poi[]nts} there", "x")).toBe("Hi {points}x| there");
    expect(after("{[]points}", "x")).toBe("{points}x|");
  });

  it("deletes one whole, from either side", () => {
    expect(after("Hi {points[}] there", "")).toBe("Hi | there");
    expect(after("Hi [{]points} there", "")).toBe("Hi | there");
    expect(after("Hi {po[int]s} there", "")).toBe("Hi | there");
    expect(after("Hi {poi[nts} the]re", "x")).toBe("Hi x|re");
    expect(after("[Hi {poi]nts} there", "Oh")).toBe("Oh| there");
  });

  it("deletes the one that was meant when two are alike", () => {
    expect(after("{points}{points[}]", "")).toBe("{points}|");
    expect(after("[{]points}{points}", "")).toBe("|{points}");
  });
});

describe("pasting", () => {
  it("lets the text's own placeholders in, before, after and over another", () => {
    expect(after("[]{points}", "{player}")).toBe("{player}|{points}");
    expect(after("[]{points}", "{points}")).toBe("{points}|{points}");
    expect(after("{points}[]", " {player}")).toBe("{points} {player}|");
    expect(after("Hi [{points}]!", "{player}")).toBe("Hi {player}|!");
    expect(after("Hi [{points}]!", "{player} and {points}")).toBe("Hi {player} and {points}|!");
  });

  it("drops the braces of anything else", () => {
    expect(after("Hi []", "{")).toBe("Hi |");
    expect(after("Hi []", "{coins} }{")).toBe("Hi coins |");
    expect(after("Hi []", "{points")).toBe("Hi points|");
    expect(after("Hi [{points}]", "{")).toBe("Hi |");
  });

  it("makes one line of several, and leaves out what no text may hold", () => {
    expect(after("Hi []", "\n")).toBe("Hi |");
    expect(after("Hi []", "you\r\n  there\n")).toBe("Hi you there|");
    expect(after("Hi []", "a\tb\u202Ec\u0000")).toBe("Hi a bc|");
  });
});

describe("whatever somebody does", () => {
  it("leaves no half of a placeholder, and none that the text does not have", () => {
    // A fixed series of numbers, so a failure comes back.
    let seed = 7;
    const upTo = (most: number): number => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % (most + 1);
    };
    const typed = ["", "", "a", " ", "{", "}", "{points}", "{coins}", "{points} b", "}{", "\n"];
    let text = "You have {points}, {player}. {points}";
    for (let step = 0; step < 4_000; step += 1) {
      const [one, other] = [upTo(text.length), upTo(text.length)];
      const start = Math.min(one, other);
      const end = upTo(2) === 0 ? start : Math.max(one, other);
      const put = typed[upTo(typed.length - 1)] ?? "";
      const box = text.slice(0, start) + put + text.slice(end);
      // Now and then the caret is not where the change ended, as after an undo.
      const caret = upTo(9) === 0 ? upTo(box.length) : start + put.length;
      const kept = keepWhole(text, box, caret, NAMES);
      const rest = piecesOf(kept.text).filter((piece) => !piece.placeholder);
      expect(rest.map((piece) => piece.text).join("")).not.toMatch(/[{}\n]/);
      expect(placeholdersOf(kept.text).filter((name) => !NAMES.includes(name))).toEqual([]);
      expect(kept.caret).toBeLessThanOrEqual(kept.text.length);
      text = kept.text.length > 400 || kept.text === "" ? "{player} has {points}" : kept.text;
    }
  });

  it("changes nothing that is right already, wherever the caret stands", () => {
    const text = "You have {points}, {player}";
    for (let caret = 0; caret <= text.length; caret += 1) {
      expect(keepWhole(text, text, caret, NAMES).text).toBe(text);
    }
  });
});

describe("putting a lost placeholder back", () => {
  it("puts it where the caret is, over what is selected, and never into another", () => {
    const text = "You have  {player}";
    expect(withCaret(putBack(text, { start: 9, end: 9 }, "points", NAMES))).toBe(
      "You have {points}| {player}",
    );
    expect(withCaret(putBack(text, { start: 4, end: 9 }, "points", NAMES))).toBe(
      "You {points}| {player}",
    );
    expect(withCaret(putBack(text, { start: 13, end: 13 }, "points", NAMES))).toBe(
      "You have  {player}{points}|",
    );
  });
});
