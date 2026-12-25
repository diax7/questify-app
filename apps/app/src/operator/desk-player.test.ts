import { draw } from "#src/testing/draw.ts";
import { EXPEDITION as c } from "@questify/shared";
import { createElement as h, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deskInfoOf, lookupOf, type Found } from "#src/operator/desk.ts";

const desk = vi.hoisted(() => ({
  signal: undefined as "lost" | undefined,
  at: { busy: null as string | null, done: {} as Record<string, string> },
  /** The offer to sell on the player's phone; `free` is what taking it back comes to. */
  shop: { waits: false, busy: null as string | null, free: true, asked: 0 },
  left: null as (() => void) | null,
}));
// No button here has a price, and its coin brings the whole event along.
vi.mock("#src/components/Amount.tsx", () => ({ CurrencyIcon: () => null }));
vi.mock("#src/api/signal.ts", () => ({ useSignal: () => desk.signal }));
vi.mock("#src/components/Sheet.tsx", () => ({ Sheet: () => null }));
vi.mock("#src/operator/DeskSale.tsx", () => ({
  DeskSale: () => null,
  useShop: () => ({
    ...desk.shop,
    clear: () => {
      desk.shop.asked += 1;
      return Promise.resolve(desk.shop.free);
    },
  }),
}));
vi.mock("#src/operator/OperatorContext.tsx", async () => {
  const { DEFAULT_TERMS } = await import("@questify/shared");
  return { useOperator: () => ({ terms: DEFAULT_TERMS }) };
});
vi.mock("#src/operator/use-answer.tsx", () => ({
  Answered: ({ children }: { children: ReactNode }) => children,
  useAnswer: () => ({ say: () => undefined, over: null }),
}));
vi.mock("#src/operator/use-step-back.ts", () => ({
  useStepBack: (step: () => void) => {
    desk.left = step;
  },
}));
vi.mock("#src/components/Screen.tsx", () => ({
  Screen: ({ children, footer }: { children: ReactNode; footer: ReactNode }) =>
    h("main", {}, children, footer),
}));
vi.mock("#src/operator/use-visit.ts", () => ({
  useVisit: ({ visit }: { visit: { found: Found } }) => ({ found: visit.found, ...desk.at }),
}));

const { DeskPlayer } = await import("#src/operator/DeskPlayer.tsx");

const hoodie = { id: "hoodie", name: { ar: "هودي", en: "Hoodie" }, ready: true };
const cap = { id: "cap", name: { ar: "قبعة", en: "Cap" }, ready: true };
const answer = { result: "found", player: { username: "sara", avatar: "fox" }, active: true };
const leave = vi.fn<() => void>();

/** The player's page with these prizes, or a look-up of its own. */
function page(items: readonly object[] = [hoodie], more: object = {}): string {
  const found = lookupOf({ ...answer, ...more, items }) as Found;
  const visit = { found, source: { kind: "code", value: "c" } } as const;
  const info = deskInfoOf({ state: "open", confirm: "collect_first" })!;
  return draw(h(DeskPlayer, { visit, desk: info, leave }));
}

const GREEN = [1, 3, 5].map((from) => Number.parseInt(c.pine.slice(from, from + 2), 16)).join(",");

type Drawn = Readonly<{ name: string; can: boolean; main: boolean }>;
/** Its buttons from the top to the bottom: whether each can be pressed, and whether it is the main one, in green. */
const drawn = (html: string): readonly Drawn[] =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gu)].map(([, tag = "", inside = ""]) => ({
    // The event's own word for a player is filled in by the app around the page.
    name: inside.replaceAll(/<[^>]*>/gu, "").replace("{playerOne}", "player"),
    can: !tag.includes('aria-disabled="true"'),
    main: tag.includes(`background-color:rgba(${GREEN},1.00)`),
  }));
const buttons = (html = page()): Readonly<Record<string, boolean>> =>
  Object.fromEntries(drawn(html).map(({ name, can }) => [name, can]));

beforeEach(() => {
  desk.signal = undefined;
  desk.at = { busy: null, done: {} };
  desk.shop = { waits: false, busy: null, free: true, asked: 0 };
  leave.mockReset();
});

describe("what stands under the thumb", () => {
  it("is the only prize there is, with the next player over it as the second way", () => {
    expect(drawn(page()).slice(-2)).toEqual([
      { name: "Next player", can: true, main: false },
      { name: "Hand over", can: true, main: true },
    ]);
  });

  it("keeps its place while the player still has to collect it in their app", () => {
    const [next, give] = drawn(page([{ ...hoodie, ready: false }])).slice(-2);
    expect(next).toEqual({ name: "Next player", can: true, main: false });
    expect(give).toMatchObject({ name: "Hand over", can: false });
  });

  it("is the next player when each of several prizes has a button of its own", () => {
    const several = drawn(page([hoodie, cap]));
    expect(several.filter(({ name }) => name === "Hand over")).toHaveLength(2);
    expect(several.at(-1)).toEqual({ name: "Next player", can: true, main: false });
  });

  it("does not move the last of several prizes there: its button stays where the thumb knows it", () => {
    desk.at.done = { hoodie: "handed_over" };
    const rest = drawn(page([hoodie, cap])).map(({ name }) => name);
    expect(rest).toEqual(["Hand over", "Cancel reservation", "Next player"]);
  });

  it("is the next player, in green, as soon as nothing can be handed over", () => {
    const next = { name: "Next player", can: true, main: true };
    desk.at.done = { hoodie: "cancelled" };
    expect(drawn(page())).toEqual([next]);
    desk.at.done = {};
    expect(drawn(page([hoodie], { hold: "held" })).at(-1)).toEqual(next);
    expect(drawn(page([hoodie], { active: false }))).toEqual([next]);
    expect(drawn(page([]))).toEqual([next]);
  });
});

describe("the player at the prize desk (FR-925)", () => {
  it("can be given their prize, and the next one can come", () => {
    expect(buttons()).toEqual({
      "Hand over": true,
      "Cancel reservation": true,
      "Next player": true,
    });
    desk.left?.();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("takes the offer off their phone before the next one comes, and stays when they have just paid", async () => {
    desk.shop.waits = true;
    expect(drawn(page([])).at(-1)).toMatchObject({ name: "Next player", main: false });
    desk.left?.();
    expect(leave).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(leave).toHaveBeenCalledOnce();

    leave.mockReset();
    desk.shop.free = false;
    page([]);
    desk.left?.();
    await Promise.resolve();
    expect(desk.shop.asked).toBe(2);
    expect(leave).not.toHaveBeenCalled();
  });

  it("keeps nobody at the desk for an offer that cannot be taken back without a connection", () => {
    desk.signal = "lost";
    desk.shop.waits = true;
    page([]);
    desk.left?.();
    expect(leave).toHaveBeenCalledOnce();
    expect(desk.shop.asked).toBe(0);
  });

  it("stays while a tap is on its way, so that a no is seen before the next one comes", () => {
    desk.at.busy = "hoodie";
    const now = buttons();
    expect(now["Next player"]).toBe(false);
    expect(Object.values(now)).not.toContain(true);
    desk.left?.();
    expect(leave).not.toHaveBeenCalled();
  });

  it("offers nothing that cannot be done without a connection, but the way on", () => {
    desk.signal = "lost";
    expect(buttons()).toEqual({
      "Hand over": false,
      "Cancel reservation": false,
      "Next player": true,
    });
  });
});
