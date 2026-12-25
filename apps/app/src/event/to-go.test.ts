import { draw } from "#src/testing/draw.ts";
import { EXPEDITION as c } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it } from "vitest";
import { OnTone } from "#src/components/Tone.tsx";
import { ToGo } from "#src/event/ToGo.tsx";

const way = h(ToGo, { price: 1500, missing: 1360 });

/** The colour the number is written in, and how a colour of the design is written there. */
const inkOf = (html: string) => /color: ?(rgba?\([^)]+\))[^>]*>1,360/u.exec(html)?.[1];
const written = (hex: string) =>
  `rgba(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(",")},1.00)`;

describe("what is still to earn for a prize", () => {
  it.each([
    ["en", "1,360 more to go"],
    ["ar", "ينقصك 1,360"],
  ] as const)("is an exact number over the track, said once (%s)", (language, words) => {
    const html = draw(way, { language });
    expect(html.split(words)).toHaveLength(2);
    const track = html.indexOf('role="progressbar"');
    expect(track).toBeGreaterThan(html.indexOf(words));
    // The track shows the same to the eye, so nobody hears it a second time.
    expect(html.slice(html.indexOf(words), track)).toContain('aria-hidden="true"');
  });

  it.each([
    ["paper", c.brassInk],
    ["night", c.gleam],
  ] as const)("is written in brass on %s", (tone, ink) => {
    expect(inkOf(draw(h(OnTone, { tone }, way)))).toBe(written(ink));
  });
});
