import { describe, expect, it, vi } from "vitest";
import { fitWords } from "#src/story/paint.ts";

// The registry requires the pictures themselves, which only a bundler can read.
vi.mock("#src/art/registry.ts", () => ({ ART: {} }));

/** Every letter is ten wide here. */
const measure = (text: string) => Array.from(text).length * 10;

describe("fitWords", () => {
  it("leaves words that fit as they are", () => {
    expect(fitWords("Najd Meetup", { width: 200, lines: 1 }, measure)).toEqual({
      size: 1,
      lines: ["Najd Meetup"],
    });
  });

  it("breaks them between words into as many lines as there may be", () => {
    expect(fitWords("Lantern Nights in Diriyah", { width: 150, lines: 2 }, measure)).toEqual({
      size: 1,
      lines: ["Lantern Nights", "in Diriyah"],
    });
  });

  it("makes the letters smaller before it cuts anything", () => {
    const { size, lines } = fitWords("Lantern Nights", { width: 120, lines: 1 }, measure);
    expect(size).toBeLessThan(1);
    expect(size).toBeGreaterThanOrEqual(0.6);
    expect(lines).toEqual(["Lantern Nights"]);
  });

  it("cuts the end of what does not fit in the smallest letters, and says so", () => {
    const { size, lines } = fitWords(
      "a b c d e f g h i j k l m n",
      { width: 60, lines: 2 },
      measure,
    );
    expect(size).toBe(0.6);
    expect(lines).toHaveLength(2);
    expect(lines.at(-1)).toMatch(/…$/);
    for (const line of lines) expect(measure(line) * size).toBeLessThanOrEqual(60);
  });
});
