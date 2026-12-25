import { expect, it } from "vitest";
import { written } from "#src/operator/written.ts";

it("gives every line of someone's words its own direction, and changes none of them", () => {
  const text = "I came with my grandfather.\nمعه الدلة!\n\nThank you.";
  const isolates = /[\u2068\u2069]/gu;
  expect(written(text).replaceAll(isolates, "")).toBe(text);
  expect(written(text).split("\n")).toEqual([
    "\u2068I came with my grandfather.\u2069",
    "\u2068معه الدلة!\u2069",
    "\u2068\u2069",
    "\u2068Thank you.\u2069",
  ]);
});
