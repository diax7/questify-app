import { draw, type Look } from "#src/testing/draw.ts";
import { DEFAULT_TERMS } from "@questify/shared";
import { createElement as h, type ComponentProps } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { aQuest } from "#src/testing/quests.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({ impactAsync: vi.fn(), notificationAsync: vi.fn() }));
vi.mock("#src/event/QuestRating.tsx", () => ({ QuestRating: () => null }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
  useEvent: () => ({
    terms: DEFAULT_TERMS,
    featureOn: () => true,
    layout: { bar: undefined, looks: { celebration: "calm" } },
  }),
}));

const { awardOf } = await import("#src/event/award.ts");
const { paidExtrasOf } = await import("#src/event/quests-api.ts");
const { SealStage } = await import("#src/seal/SealStage.tsx");
type StageProps = ComponentProps<typeof SealStage>;
type Taken = NonNullable<StageProps["taken"]>;

const word = aQuest("word", {
  type: "enter_code",
  points: 60,
  title: { ar: "كلمة الفانوس", en: "The lantern password" },
});
const camels = aQuest("camels", {
  type: "scan_qr",
  title: { ar: "درب القوافل", en: "Find the caravan path" },
});
const won = awardOf(
  word,
  { ...paidExtrasOf({ balance: 180 }), points: 60 },
  { eventId: "event-1", balance: 120, rank: null },
);
const next: Taken = {
  questId: "word",
  award: won,
  ahead: { kind: "quest", quest: camels },
  continues: false,
};
const souk = { name: { ar: "سوق الليل", en: "The Night Souk" }, points: 40, item: null };

const nothing = () => undefined;
const page = (taken: Taken | null, look?: Look) =>
  draw(
    h(SealStage, {
      eventId: "event-1",
      taken,
      type: "enter_code",
      out: { next: nothing, way: nothing, back: nothing },
    }),
    look,
  );

/** How much of a word or a picture can be seen in this frame: what it stands in may still be waiting for its turn. */
function seen(html: string, name: string, from = html.lastIndexOf(name)): number {
  expect(from, name).toBeGreaterThan(-1);
  const open: number[] = [];
  for (const [tag, style] of html
    .slice(0, from)
    .matchAll(/<\/?[a-z]+(?:[^>]*?style="([^"]*)")?[^>]*>?/gu)) {
    if (tag.startsWith("</")) open.pop();
    else if (!tag.endsWith("/>"))
      open.push(Number(/opacity:([\d.]+)/u.exec(style ?? "")?.[1] ?? 1));
  }
  return open.reduce((all, one) => all * one, 1);
}
const buttons = (html: string) => html.match(/role="button"/gu)?.length ?? 0;

beforeEach(() =>
  Dimensions.set({ window: { width: 390, height: 844, scale: 1, fontScale: 1 } } as never),
);

describe("the first frame of a seal's page", () => {
  it("has the seal in it, held over its place, and the way on by name", () => {
    const html = page(next);
    expect(seen(html, "seal-lantern")).toBe(1);
    expect(seen(html, "Up next")).toBe(1);
    expect(seen(html, "Find the caravan path")).toBe(1);
    expect(html).not.toContain('aria-disabled="true"');
  });

  it("keeps the points until the seal has landed", () => {
    expect(seen(page(next), "The lantern password")).toBe(0);
  });

  it("is the pale outline while the code is still being checked, with the way back alone", () => {
    const html = page(null);
    expect(seen(html, "Checking")).toBe(1);
    expect(seen(html, "seal-lantern")).toBeLessThan(0.2);
    expect(buttons(html)).toBe(1);
    expect(html).toContain("Back to the trail");
  });
});

describe("the way on", () => {
  it("names the stage whose flag goes up next, with the way back under it", () => {
    const finished: Taken = { ...next, continues: true, award: { ...won, stage: souk } };
    const html = page(finished);
    expect(html).toContain("All done: The Night Souk");
    expect(buttons(html)).toBe(2);
    expect(page(finished, { language: "ar" })).toContain("سوق الليل");
  });

  it("is one button after the last quest of the event", () => {
    const html = page({
      ...next,
      ahead: { kind: "nothing" },
      continues: true,
      award: { ...won, last: true },
    });
    expect(html).toContain("Every lantern is lit");
    expect(buttons(html)).toBe(1);
  });
});
