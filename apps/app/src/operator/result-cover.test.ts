import { draw, stylesIn } from "#src/testing/draw.ts";
import { EXPEDITION as c } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";

const PHONE = vi.hoisted(() => ({ still: false }));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => PHONE.still }));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));

const { ResultCover } = await import("#src/operator/ResultCover.tsx");
type Look = Parameters<typeof ResultCover>[0]["result"]["look"];

const icons = (look: Look, checking?: boolean) => {
  const result = { look, word: "Word" };
  const more = checking === undefined ? {} : { checking };
  const html = draw(h(ResultCover, { result, onClear: () => undefined, ...more }));
  return { html, icon: /data-icon="([^"]*)"/u.exec(html)?.[1] };
};

/** The first frame of the cover, before any movement has begun. */
const first = (still = false) => {
  PHONE.still = still;
  const result = { look: "green", word: "+50", digits: true, lines: ["Coffee"] } as const;
  return draw(h(ResultCover, { result, onClear: () => undefined }));
};
const moved = (html: string) =>
  stylesIn(html).flatMap(({ transform = "none" }) => (transform === "none" ? [] : [transform]));
const rgb = (hex: string) =>
  `rgba(${[1, 3, 5].map((from) => Number.parseInt(hex.slice(from, from + 2), 16)).join(",")},1.00)`;

describe("the answer over the whole screen (FR-924)", () => {
  it("is full in its first frame, however late a movement begins on a busy phone", () => {
    const html = first();
    const [cover = ""] = /<div[^>]*role="alert"[^>]*>/u.exec(html) ?? [];
    expect(stylesIn(cover)).toEqual([{ "background-color": rgb(c.result.counted.ground) }]);
    expect(html).toContain("+50");
    expect(stylesIn(html).filter(({ opacity }) => opacity !== undefined)).toEqual([]);
  });

  it("moves nothing but its sign, and with Reduce Motion not even that", () => {
    expect(moved(first())).toEqual(["scale(0.7)"]);
    expect(moved(first(true))).toEqual(["scale(1)"]);
  });

  it("has a shape of its own for each answer, and a check for the green alone", () => {
    const looks = ["green", "orange", "red", "lost"] as const;
    const shapes = looks.map((look) => icons(look).icon);
    expect(shapes).toEqual(["checkmark", "warning", "close", "cloud-offline"]);
  });

  it("says under 'not counted' that the scan is out again, in room that is always there", () => {
    const [rests, checks] = [icons("lost", false).html, icons("lost", true).html];
    expect(rests).toContain("min-height:40px");
    expect(rests).not.toContain("Checking…");
    expect(checks).toContain("Checking…");
    expect(checks.split("min-height:40px")).toHaveLength(2);
    // Nothing is asked again under an answer, nor on a page without a scanner.
    expect(icons("green", true).html).not.toContain("Checking…");
    expect(icons("lost").html).not.toContain("min-height:40px");
  });
});
