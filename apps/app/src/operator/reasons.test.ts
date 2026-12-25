import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { Reasons } = await import("#src/operator/Reasons.tsx");

const choices = [
  { id: "scan", label: "Scan didn't work" },
  { id: "helped", label: "Helped the team" },
];
const reasons = (chosen: string | null) =>
  [
    ...draw(h(Reasons, { label: "Reason", choices, chosen, onChoose: () => undefined })).matchAll(
      /<(?:div|button)[^>]*role="radio"[^>]*>.*?(?=<(?:div|button)[^>]*role="radio"|$)/gu,
    ),
  ].map(([html]) => ({
    chosen: html.includes('aria-checked="true"'),
    check: html.includes('data-icon="checkmark"'),
  }));

describe("the reason for an award", () => {
  it("is one of several, and the chosen one is told by a sign of its own, not by its colour alone", () => {
    expect(reasons(null)).toEqual([
      { chosen: false, check: false },
      { chosen: false, check: false },
    ]);
    expect(reasons("helped")).toEqual([
      { chosen: false, check: false },
      { chosen: true, check: true },
    ]);
  });
});
