import { describe, expect, it } from "vitest";
import {
  clockText,
  codeDigits,
  isWholeCode,
  looksLikeEmail,
  typedOver,
} from "#src/auth/code-entry.ts";

describe("a typed code", () => {
  it.each([
    ["123456", "123456"],
    ["١٢٣٤٥٦", "123456"],
    ["۱۲۳ ۴۵۶", "123456"],
    ["123-456 ", "123456"],
    ["12", "12"],
    ["1234567", "123456"],
    ["code", ""],
  ])("%s is read as %s", (typed, digits) => {
    expect(codeDigits(typed)).toBe(digits);
  });

  it("is whole with its last digit", () => {
    expect(isWholeCode("12345")).toBe(false);
    expect(isWholeCode("123456")).toBe(true);
  });
});

describe("a code that was not right", () => {
  it.each([
    ["the next digit, after it", "1234567", "7"],
    ["the next digit, where the phone had put its mark", "1273456", "7"],
    ["the same digit it began with", "1123456", "1"],
    ["an Arabic digit", "123456٧", "7"],
    ["a pasted code, after it", "123456 987654", "987654"],
    ["a longer paste", "1234569876543", "987654"],
    ["a code the phone suggests, in its place", "987654", "987654"],
    ["the first digit of a field that did mark it", "1", "1"],
    ["a digit taken away at the end", "12345", ""],
    ["a digit taken away in the middle", "12456", ""],
    ["all of it taken away", "", ""],
    ["nothing at all", "123456", "123456"],
  ])("is typed over: %s", (_what, typed, stands) => {
    expect(typedOver("123456", typed)).toBe(stands);
  });
});

describe("the time left", () => {
  it.each([
    [0, "0:00"],
    [9, "0:09"],
    [60, "1:00"],
    [725, "12:05"],
    [3730, "1:02:10"],
  ])("%i seconds are %s", (seconds, text) => {
    expect(clockText(seconds)).toBe(text);
  });
});

describe("an email that may be sent", () => {
  it("has a name, an @ and a domain", () => {
    for (const good of ["noura@lantern.test", " a.b+c@d.co.uk "])
      expect(looksLikeEmail(good)).toBe(true);
    for (const half of ["", "noura", "noura@", "noura@lantern", "@lantern.test", "a b@c.d"])
      expect(looksLikeEmail(half), half).toBe(false);
  });
});
