import { draw, type Look } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RowProps } from "#src/components/Row.tsx";
import type { WaitingPrize } from "#src/operator/desk-list.ts";
import type { useDeskList } from "#src/operator/use-desk-list.ts";
import { heardIn, namedButtons } from "#src/testing/names.ts";

const page = vi.hoisted(() => ({
  signal: undefined as "lost" | undefined,
  rows: [] as unknown[],
  went: [] as unknown[],
}));
vi.mock("expo-router", () => ({ router: { navigate: (to: unknown) => page.went.push(to) } }));
vi.mock("#src/api/signal.ts", () => ({ useSignal: () => page.signal }));
vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name }: { name: string }) => h("i", { "data-art": name }),
}));
// No button here has a price, and its coin brings the whole event along.
vi.mock("#src/components/Amount.tsx", () => ({ CurrencyIcon: () => null }));
vi.mock("#src/operator/OperatorContext.tsx", () => ({ useOperator: () => ({ eventId: "e1" }) }));
// Drawn as it is; what it was given is what a finger and a screen reader meet.
vi.mock("#src/components/Row.tsx", async (actual) => {
  const real = await actual<typeof import("#src/components/Row.tsx")>();
  const Row = (props: RowProps) => {
    page.rows.push(props);
    return h(real.Row, props);
  };
  return { ...real, Row };
});

const { WaitingPrizes } = await import("#src/operator/WaitingPrizes.tsx");

const CAP: WaitingPrize = {
  id: "cap",
  kind: "item",
  name: { ar: "قبعة", en: "Cap" },
  photo: null,
  reservedAt: "2030-01-01T10:00:00Z",
  reservedUntil: null,
  ready: false,
  offered: false,
  offerUntil: null,
  rank: null,
  questReward: false,
  player: { username: "sara 88", avatar: "fox", fullName: "Sara Ahmed" },
  active: true,
  hold: null,
};
const words = (html: string) =>
  html
    .replaceAll(/<[^>]*>/gu, " ")
    .replaceAll(/[\u2066-\u2069]/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim();

/** The list on the desk with these prizes; null before anything was read. */
function list(prizes: readonly Partial<WaitingPrize>[] | null, look: Look = {}, more = false) {
  page.rows.length = 0;
  const data =
    prizes === null
      ? null
      : { prizes: prizes.map((some, n) => ({ ...CAP, id: `${n}`, ...some })), more };
  const read = { data, failed: data === null, retrying: false } as ReturnType<typeof useDeskList>;
  const html = draw(h(WaitingPrizes, { list: read }), look);
  return { html, says: words(html), rows: page.rows as readonly RowProps[] };
}

beforeEach(() => {
  page.signal = undefined;
  page.went.length = 0;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2030-01-01T12:30:00Z") });
});
afterEach(() => void vi.useRealTimers());

describe("what waits at the desk (FR-925)", () => {
  it("says how many, and of each one what it is, whose, and since when", () => {
    const { says, rows } = list([
      {},
      { name: { ar: "كوب", en: "Mug" }, reservedAt: "2030-01-01T12:18:00Z" },
    ]);
    expect(says).toBe("Waiting: 2 Cap @sara 88 · Sara Ahmed 2 h Mug @sara 88 · Sara Ahmed 12 min");
    expect(words(rows[0]?.label ?? "")).toBe("Cap, @sara 88, Sara Ahmed, 2 h");
    expect(list([{}], { language: "ar" }).says).toContain("بانتظارك: 1 قبعة");
  });

  it("marks who stands at the desk now, and what may not be handed over", () => {
    expect(list([{ ready: true }]).says).toContain("Ready to collect");
    expect(list([{ hold: "held", ready: true }]).says).toContain("On hold");
    expect(list([{ active: false }]).says).toContain("On hold");
    expect(list([{}]).says).not.toMatch(/Ready|hold/u);
  });

  it("opens that player at the desk, and nothing without a connection", () => {
    list([{}]).rows[0]?.onPress?.();
    expect(page.went).toEqual(["/operator/e1/desk-scan?player=sara%2088"]);
    page.signal = "lost";
    const { rows, says } = list([{}]);
    expect(rows[0]?.onPress).toBeUndefined();
    expect(says).toContain("Cap");
  });

  it("tells a screen reader the same with a connection and without", () => {
    const held = { hold: "held" } as const;
    expect(namedButtons(list([held]).html)[0]?.name).toBe(
      "Cap, @sara 88, Sara Ahmed, On hold, 2 h",
    );
    page.signal = "lost";
    const { html } = list([held]);
    expect(namedButtons(html)).toEqual([]);
    expect(heardIn(html)).toContain("Cap @sara 88 · Sara Ahmed On hold 2 h");
  });

  it("shows the organizer's photo, and a drawing where there is none", () => {
    const photo = { url: "https://s3.test/cap.jpg", until: "2030-01-01T12:35:00Z" };
    expect(list([{}]).html).toContain("data-art");
    expect(list([{ photo }]).html).not.toContain("data-art");
  });

  it("says that more wait behind the last one, and shows them on a tap", () => {
    expect(list([{}], {}, true).says).toMatch(/^Waiting: 1\+ .* More$/u);
    expect(list([{}]).says).not.toContain("More");
  });

  it("says that nothing waits, and nothing at all while nobody has answered", () => {
    expect(list([]).says).toBe("No prize due");
    expect(list(null).says).toBe("");
  });
});
