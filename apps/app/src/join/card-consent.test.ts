import { runHook } from "#src/testing/run-hook.ts";
import { createElement, useImperativeHandle, type Ref } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JoinCard } from "#src/join/join-api.ts";

const PART = { part: "what the organizer sees" };
const bring = vi.fn<(part: unknown) => void>();
const nothing = () => null;
vi.mock("react-native", () => ({
  StyleSheet: { create: (styles: unknown) => styles },
  View: ({ ref }: Readonly<{ ref?: Ref<unknown> }>) => {
    useImperativeHandle(ref, () => PART);
    return null;
  },
}));
vi.mock("@expo/vector-icons/Ionicons", () => ({ default: nothing }));
vi.mock("#src/components/AppText.tsx", () => ({ AppText: nothing }));
vi.mock("#src/components/Card.tsx", () => ({ Card: nothing }));
vi.mock("#src/components/PageBody.tsx", () => ({ useBring: () => bring }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ t: (key: string) => key, language: "en" }),
}));

const { CardConsent } = await import("#src/join/CardConsent.tsx");

const WORDS = { ar: "م", en: "M" };
const CARD: JoinCard = { version: "0.4", title: WORDS, receives: [WORDS], nameNotice: null };

/** The card on its page, and the same page once the card was read again. */
async function shown(first: JoinCard) {
  let card = first;
  const page = await runHook(
    () => card,
    (now) => createElement(CardConsent, { card: now, asksName: false }),
  );
  return {
    leaves: page.leaves,
    reads: async (next: JoinCard) => {
      card = next;
      await page.draws();
    },
  };
}

beforeEach(() => {
  bring.mockClear();
});

describe("what the organizer will see", () => {
  it("comes into view when it says something else than before, and only then", async () => {
    const page = await shown(CARD);
    await page.reads({ ...CARD });
    expect(bring).not.toHaveBeenCalled();
    await page.reads({ ...CARD, version: "0.5" });
    expect(bring.mock.calls).toEqual([[PART]]);
    await page.leaves();
  });

  it("comes into view also when only who will see the full name is new", async () => {
    const page = await shown({ ...CARD, nameNotice: { audience: "staff", text: WORDS } });
    await page.reads({ ...CARD, nameNotice: { audience: "everyone", text: WORDS } });
    expect(bring.mock.calls).toEqual([[PART]]);
    await page.leaves();
  });
});
