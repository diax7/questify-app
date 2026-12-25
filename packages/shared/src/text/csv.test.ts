import { describe, expect, it } from "vitest";
import { csvCell, csvFile } from "./csv";

describe("csvCell", () => {
  it("leaves a plain value and a number as they are", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(42)).toBe("42");
    expect(csvCell(-3)).toBe("-3");
  });

  it("quotes a value with a comma, a semicolon, a quote or a line break, doubling the quotes", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("one\ntwo")).toBe('"one\ntwo"');
  });

  it("makes a text that starts like a formula inert", () => {
    for (const formula of [
      "=1+1",
      "+1",
      "-1",
      "@SUM(A1)",
      "\tcmd",
      "\rcmd",
      "\n=1+1",
      " =1+1",
      "\u00a0@x",
      " plain",
    ]) {
      expect(csvCell(formula).replace(/^"/u, "").startsWith("'"), formula).toBe(true);
    }
    expect(csvCell("\n=1+1")).toBe('"\'\n=1+1"');
    expect(csvCell("a =1")).toBe("a =1");
  });

  it.each([
    ["a full-width equals sign", "\uFF1D1+1"],
    ["a full-width plus sign", "\uFF0B1"],
    ["a full-width minus sign", "\uFF0D1"],
    ["a full-width at sign", "\uFF20SUM(A1)"],
    ["a zero-width space before the sign", "\u200B=1+1"],
    ["a right-to-left mark before the sign", "\u200F+1"],
    ["a word joiner and a zero-width space before a full-width sign", "\u2060\u200B\uFF1D1"],
    ["a soft hyphen before the sign", "\u00AD@x"],
    ["a zero-width space and a space before the sign", "\u200B =1"],
    ["a byte-order mark before the sign", "\uFEFF-1"],
  ])("makes a text with %s inert, and keeps what was typed after the apostrophe", (_name, text) => {
    expect(csvCell(text)).toBe(`'${text}`);
  });

  it.each([
    ["starts with an unseen mark and then a letter", "\u200Fنورة"],
    ["holds a sign later on", "نورة\u200B=1"],
    ["holds a full-width sign later on", "a\uFF1Db"],
    ["is empty", ""],
    ["is one unseen mark", "\u200B"],
  ])("leaves a text alone that %s", (_name, text) => {
    expect(csvCell(text)).toBe(text);
  });
});

describe("csvFile", () => {
  it("starts with a byte-order mark and ends each row with a carriage return and a line feed", () => {
    const file = csvFile([
      ["a", 1],
      ["b,c", 2],
    ]);
    expect(file).toBe('﻿a,1\r\n"b,c",2\r\n');
  });
});
