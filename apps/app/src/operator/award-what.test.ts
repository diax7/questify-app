import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_DRAFT } from "#src/operator/award.ts";

vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name }: { name: string }) => h("i", { "data-art": name }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
// The list of quests lies in it, open.
vi.mock("#src/components/Sheet.tsx", () => ({
  Sheet: ({ children }: { children: unknown }) => h("ul", {}, children as never),
}));

const { AwardWhat } = await import("#src/operator/AwardWhat.tsx");

/** The pictures on the page while a quest's points are given: the chosen one, then those in the list. */
function pictures(types: readonly (string | null)[], questId: string | null) {
  const quests = types.map((type, index) => ({
    id: `q${index}`,
    title: { ar: "الفانوس", en: "Lantern" },
    points: 50,
    type,
  }));
  const form = { capEach: 200, capDay: 500, leftToday: 450, live: true, quests };
  const draft = { ...EMPTY_DRAFT, mode: "quest", questId } as const;
  const html = draw(h(AwardWhat, { form, draft, change: () => undefined }));
  return [...html.matchAll(/data-art="([^"]*)"/gu)].map(([, name]) => name);
}

describe("the quest whose points are given", () => {
  it("carries the picture of its kind, in the form and in the list", () => {
    expect(pictures(["quiz", "vote"], "q1")).toEqual(["quest-vote", "quest-quiz", "quest-vote"]);
    expect(pictures(["quiz"], null)).toEqual(["tab-quests", "quest-quiz"]);
  });

  it("keeps the general picture while the server does not say which kind it is", () => {
    expect(pictures([null, null], "q1")).toEqual(["tab-quests"]);
  });
});
