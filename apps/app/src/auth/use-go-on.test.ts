import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Consent } from "#src/join/join-api.ts";

const replace = vi.fn<(to: unknown) => void>();
const dismissTo = vi.fn<(to: unknown) => void>();
/** What the navigation calls when the sign-in is taken off the screen, by whichever way out. */
const leaving = new Set<() => void>();
const navigation = {
  addListener: (event: string, listener: () => void) => {
    expect(event).toBe("beforeRemove");
    leaving.add(listener);
    return () => leaving.delete(listener);
  },
};
vi.mock("expo-router", () => ({
  router: { replace, dismissTo },
  useNavigation: () => navigation,
}));
const player = { status: "signed_out" };
const arrive = vi.fn<() => Promise<void>>();
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: player, arrive }) }));

const { useForgets, useGoOn } = await import("#src/auth/use-go-on.ts");
const { waiting } = await import("#src/join/waiting.ts");

const CARD = "code:LANTERN";
const CONSENT: Consent = {
  cardVersion: "0.4",
  nameNotice: undefined,
  answers: {},
  waitlist: false,
};

/** The sign-in as the page runs it, opened for a join that was tapped on the card. */
async function signIn() {
  const ticket = waiting.hold(CARD, CONSENT);
  const params = { code: "LANTERN", via: "qr", ticket };
  let done = false;
  const page = await runHook(() => {
    useGoOn(done, params);
    useForgets(ticket);
  });
  return {
    goesThrough: async () => {
      done = true;
      await page.draws();
    },
    isLeft: async () => {
      for (const listener of leaving) listener();
      await page.leaves();
    },
    ticket,
  };
}

beforeEach(() => {
  replace.mockReset();
  dismissTo.mockReset();
  arrive.mockReset();
  arrive.mockResolvedValue(undefined);
  leaving.clear();
});

describe("a sign-in opened for a join", () => {
  it("lets the join go out and leads back to its card, once", async () => {
    const page = await signIn();
    expect(dismissTo).not.toHaveBeenCalled();
    await page.goesThrough();
    expect(arrive).toHaveBeenCalledTimes(1);
    expect(dismissTo.mock.calls).toEqual([
      [{ pathname: "/join/[code]", params: { code: "LANTERN", via: "qr" } }],
    ]);
    // The way back takes the sign-in off the screen: the join is the card's by then.
    await page.isLeft();
    expect(waiting.take(CARD)).toEqual(CONSENT);
    expect(waiting.take(CARD)).toBeUndefined();
  });

  it("goes on to the card also when the profile does not come", async () => {
    arrive.mockRejectedValue(new Error("lost"));
    const page = await signIn();
    await page.goesThrough();
    expect(dismissTo).toHaveBeenCalledTimes(1);
    expect(waiting.take(CARD)).toEqual(CONSENT);
  });

  it("forgets the join when a person leaves it, and a sign-in later on joins nothing (ADR-089)", async () => {
    const page = await signIn();
    await page.isLeft();
    waiting.release(page.ticket);
    expect(waiting.take(CARD)).toBeUndefined();
    const later = await runHook(() => useGoOn(true, {}));
    expect(replace).toHaveBeenCalledWith("/");
    expect(waiting.take(CARD)).toBeUndefined();
    await later.leaves();
  });
});
