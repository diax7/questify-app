import { describe, expect, it } from "vitest";
import { contrast } from "#src/design/contrast";
import { EXPEDITION as c } from "#src/design/expedition";

/** What words are written in on each ground, the way the app's `AppText` and buttons choose it. */
const WORDS = {
  paper: { text: c.ink, quiet: c.shade, link: c.pine },
  night: { text: c.cream, quiet: c.sand, link: c.gleam },
} as const;

const GROUNDS = [
  ["the page", c.page, "paper"],
  ["paper", c.paper, "paper"],
  ["a card", c.ivory, "paper"],
  ["a round tool", c.cream, "paper"],
  ["a resting button", c.disabled, "paper"],
  ["the night", c.night, "night"],
] as const;

describe("words on every ground", () => {
  it.each(GROUNDS)("are readable on %s (WCAG AA, 4.5:1)", (_, ground, tone) => {
    const words = WORDS[tone];
    expect(contrast(words.text, ground)).toBeGreaterThanOrEqual(7);
    expect(contrast(words.quiet, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(words.link, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("are readable on the buttons and for what went wrong", () => {
    expect(contrast(c.cream, c.pine)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.cream, c.error)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.error, c.ivory)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.brassInk, c.ivory)).toBeGreaterThanOrEqual(4.5);
  });
});

/** How much colour a ground has: 0 for a grey, 255 for a pure hue. */
const colourful = (hex: string): number => {
  const parts = [1, 3, 5].map((from) => Number.parseInt(hex.slice(from, from + 2), 16));
  return Math.max(...parts) - Math.min(...parts);
};

describe("what an operator's scan came to", () => {
  const { counted, before, refused, lost } = c.result;

  it.each(Object.entries(c.result))("has big readable words when %s", (_, { ground, tone }) => {
    expect(contrast(WORDS[tone].text, ground)).toBeGreaterThanOrEqual(5.5);
    expect(contrast(WORDS[tone].link, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("sets 'done before' apart by its light as well, for eyes that mix up green and red", () => {
    expect(contrast(before.ground, counted.ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(before.ground, refused.ground)).toBeGreaterThanOrEqual(3);
  });

  it("gives 'no answer' no colour at all, so nobody in passing takes it for the green", () => {
    expect(colourful(lost.ground)).toBeLessThanOrEqual(8);
    for (const { ground } of [counted, before, refused])
      expect(colourful(ground)).toBeGreaterThanOrEqual(80);
  });
});

describe("how long things take", () => {
  it("answers a press at once, and lets nothing a person waits for run past a second", () => {
    const { press, arrive, stamp, reveal, fly, count } = c.motion;
    expect(press).toBeLessThanOrEqual(100);
    for (const time of [arrive, stamp, reveal, fly, count]) expect(time).toBeLessThan(1000);
  });
});
