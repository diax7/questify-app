import { alerts, answers } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUnsaved } from "#src/screens/use-unsaved.ts";

type Leaving = Readonly<{ data: Readonly<{ action: object }> }>;
/** The router: whether it holds the page, whom it asks when somebody leaves, and where they were sent. */
const nav = vi.hoisted(() => ({
  holds: false,
  asks: (_leaving: unknown): void => undefined,
  sent: [] as unknown[],
}));
vi.mock("expo-router", () => ({
  useNavigation: () => ({ dispatch: (action: unknown) => nav.sent.push(action) }),
}));
vi.mock("expo-router/react-navigation", () => ({
  usePreventRemove: (holds: boolean, asks: (leaving: Leaving) => void) =>
    Object.assign(nav, { holds, asks }),
}));

const BACK = { type: "POP" };
const swipesBack = () => nav.asks({ data: { action: BACK } });

beforeEach(() => {
  alerts.mockClear();
  nav.sent = [];
});

describe("leaving a page with an unsaved change", () => {
  it("is held back only while there is one, so that a swipe comes to a stop as well", async () => {
    const page = { changed: false };
    const hook = await runHook(() => useUnsaved(page.changed));
    expect(nav.holds).toBe(false);
    page.changed = true;
    await hook.draws();
    expect(nav.holds).toBe(true);
    page.changed = false;
    await hook.draws();
    expect(nav.holds).toBe(false);
    await hook.leaves();
  });

  it("is asked once: whoever stays stays, whoever goes gets where they wanted to", async () => {
    const asked = vi.fn();
    const hook = await runHook(() => useUnsaved(true, asked));
    await hook.does(swipesBack);
    expect(alerts).toHaveBeenCalledExactlyOnceWith(
      "setup.unsaved.title",
      undefined,
      expect.anything(),
    );
    expect(asked).toHaveBeenCalledOnce();
    answers("common.cancel");
    expect(nav.sent).toEqual([]);
    answers("setup.unsaved.confirm");
    expect(nav.sent).toEqual([BACK]);
    await hook.leaves();
  });
});
