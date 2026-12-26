import { DEFAULT_TERMS, MESSAGES } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";
import { balanceOf, emptyPurses } from "#src/event/purse.ts";

type Asked = Parameters<Session["request"]>[0];
type Said = AuthedResult | Promise<AuthedResult>;
const LOST: AuthedResult = { kind: "network" };

/** The server: what it says to each kind of call, and what it was asked. */
const server = vi.hoisted(() => ({ asked: [] as unknown[], says: {} as Record<string, unknown> }));
const event = vi.hoisted(() => ({ paidCount: 0 }));
const alerts = vi.hoisted(() => ({ agree: true }));
const kindOf = ({ method, path }: Asked): string => `${method} ${path.split("/").at(-1)}`;

vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async (asked: Asked) => {
        server.asked.push(asked);
        const say = server.says[kindOf(asked)] as (() => Said) | undefined;
        return say?.() ?? LOST;
      },
    },
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => event,
  useTerms: () => DEFAULT_TERMS,
}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ language: "en", t: (key: string) => key }),
}));
vi.mock("#src/platform/alert.ts", () => ({
  showAlert: (_title: string, _body: string, buttons: readonly { onPress?: () => void }[]) => {
    if (alerts.agree) buttons.at(-1)?.onPress?.();
  },
}));

const { useShop, useShopActions } = await import("#src/event/use-shop.ts");

const NAME = { ar: "فانوس", en: "Lantern" };
const reward = (id: string, stockLeft: number, kind: string, price = 300) => ({
  id,
  kind,
  name: NAME,
  price,
  stockLeft,
});
const redemption = { id: "pass", kind: "item", status: "reserved", price: 300 };
/** The shop as the server's list has it. */
const shop = (
  balance: number,
  redemptions: readonly object[] = [],
  stock = 5,
  kind = "item",
  state = "open",
  price = 300,
) =>
  answered({
    shop: { state, rules: null, reservation: true, desk: { state: "open" } },
    balance,
    goalRewardId: null,
    rewards: [reward("lantern", stock, kind, price), reward("compass", 5, kind)],
    redemptions,
  });
const RESERVED = answered({ redemption, balance: 500, stockLeft: 4, replayed: false });
const calls = (kind: string) => (server.asked as Asked[]).filter((one) => kindOf(one) === kind);
const keys = () => calls("POST reserve").map(({ headers }) => headers?.["idempotency-key"]);
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
const connectionReturns = () => {
  reach.report(false);
  reach.report(true);
};

/** A shop whose list has this prize as the player's goal. */
const savingFor = (goalRewardId: string | null, balance = 800) => {
  const answer = shop(balance) as Extract<AuthedResult, { kind: "ok" }>;
  return { ...answer, body: { ...(answer.body as object), goalRewardId } };
};
const wishes = () => calls("PUT goal").map(({ body }) => body);

/** The Rewards tab of a player with 800 points in front of it. */
async function market(first: () => AuthedResult = () => shop(800)) {
  server.says["GET shop"] = first;
  const hook = await runHook(() => {
    const { confirm, ...read } = useShop("fair");
    return { ...read, actions: useShopActions("fair", read.view, confirm) };
  });
  const view = () => {
    const shown = hook.now().view;
    if (shown === undefined) throw new Error("There is no shop on the screen.");
    return shown;
  };
  const reserve = (id = "lantern") =>
    hook.does(() => {
      const wanted = view().rewards.find((one) => one.id === id)!;
      return hook.now().actions.reserve(wanted, view(), hook.now().now);
    });
  const cancel = () => hook.does(() => hook.now().actions.cancel(view().redemptions[0]!, view()));
  return { hook, view, reserve, cancel };
}

beforeEach(() => {
  holdClock();
  screen.shown();
  reach.report(true);
  router.replace.mockReset();
  router.push.mockReset();
  server.asked.length = 0;
  server.says = {};
  event.paidCount = 0;
  alerts.agree = true;
  emptyPurses();
});
afterEach(() => void vi.useRealTimers());

describe("a purchase in a crowded hall", () => {
  it("shows the new balance and the pass by its own answer when every later read is lost", async () => {
    const { hook, view, reserve } = await market();
    expect(balanceOf("fair")).toBe(800);
    server.says["GET shop"] = () => LOST;
    server.says["POST reserve"] = () => RESERVED;
    await reserve();
    expect(view()).toMatchObject({
      balance: 500,
      rewards: [{ id: "lantern", stockLeft: 4, heldByMe: 1 }, { id: "compass" }],
      redemptions: [{ id: "pass", rewardId: "lantern", status: "reserved", name: NAME }],
    });
    expect(hook.now().actions).toMatchObject({
      step: { stage: "ticket", id: "pass", out: "made" },
      pending: null,
      problem: null,
      returned: false,
    });
    expect(balanceOf("fair")).toBe(500);

    // The list is asked for at once, after a second and three seconds later; then it waits for the connection.
    expect(calls("GET shop")).toHaveLength(2);
    await hook.does(passes(1_000));
    expect(calls("GET shop")).toHaveLength(3);
    await hook.does(passes(3_000));
    expect(calls("GET shop")).toHaveLength(4);
    await hook.does(passes(60_000));
    expect(calls("GET shop")).toHaveLength(4);
    expect(view().balance).toBe(500);

    server.says["GET shop"] = () => shop(520, [{ ...redemption, rewardId: "lantern" }]);
    await hook.does(connectionReturns);
    expect(view()).toMatchObject({ balance: 520, redemptions: [{ id: "pass" }] });
    expect(calls("POST reserve")).toHaveLength(1);
    await hook.leaves();
  });

  it("asks for its list as often when the reads before it were lost too", async () => {
    const { hook, reserve } = await market();
    server.says["GET shop"] = () => LOST;
    for (const wait of [0, 1_000, 3_000]) {
      await hook.does(() => (wait === 0 ? hook.now().again() : passes(wait)()));
    }
    const before = calls("GET shop").length;
    server.says["POST reserve"] = () => RESERVED;
    await reserve();
    await hook.does(passes(1_000));
    await hook.does(passes(3_000));
    expect(calls("GET shop")).toHaveLength(before + 3);
    await hook.leaves();
  });

  it("does not bring the points back with a list that was asked for before it", async () => {
    const { hook, view, reserve } = await market();
    const slow: { ends?: (answer: AuthedResult) => void } = {};
    server.says["GET shop"] = () =>
      new Promise<AuthedResult>((resolve) => {
        slow.ends = resolve;
      });
    await hook.does(() => void hook.now().again());
    server.says["GET shop"] = () => LOST;
    server.says["POST reserve"] = () => RESERVED;
    await reserve();
    await hook.does(() => slow.ends?.(shop(800)));
    expect(view()).toMatchObject({ balance: 500, redemptions: [{ id: "pass" }] });
    await hook.leaves();
  });

  it("sends an unheard purchase again under its own key, whatever is bought in between", async () => {
    const { hook, reserve } = await market();
    await reserve();
    expect(hook.now().actions.problem).not.toBeNull();
    server.says["POST reserve"] = () => refused(409, "request_in_progress");
    await reserve();
    expect(hook.now().actions.problem).toEqual({ ar: "خطأ", en: "Error" });
    server.says["POST reserve"] = () => RESERVED;
    await reserve("compass");
    await reserve();
    // The list has it, so the next tap is a new wish.
    server.says["GET shop"] = () => shop(500, [{ ...redemption, id: "new", rewardId: "lantern" }]);
    await hook.does(() => hook.now().again());
    await reserve();
    const [first, second, compass, heard, next] = keys();
    expect([second, heard]).toEqual([first, first]);
    expect(new Set([first, compass, next]).size).toBe(3);
    await hook.leaves();
  });

  it("changes nothing and says why when the server refuses", async () => {
    const { hook, view, reserve } = await market();
    server.says["POST reserve"] = () => refused(409, "sold_out");
    await reserve();
    await reserve();
    expect(view()).toMatchObject({ balance: 800, redemptions: [] });
    expect(hook.now().actions).toMatchObject({ step: undefined, problem: { en: "Error" } });
    // A refusal decided it: the next tap is a new wish.
    expect(new Set(keys()).size).toBe(2);
    await hook.leaves();
  });

  it("takes the words of a plain no away with its sheet, and leaves those of a lost answer on the page", async () => {
    const { hook, reserve } = await market();
    server.says["POST reserve"] = () => refused(409, "sold_out");
    await reserve();
    await hook.does(() => hook.now().actions.close());
    expect(hook.now().actions.problem).toBeNull();
    server.says["POST reserve"] = () => LOST;
    await reserve();
    await hook.does(() => hook.now().actions.close());
    expect(hook.now().actions.problem).toEqual(MESSAGES["signIn.offline"]);
    await hook.leaves();
  });

  it("says in general words what the server's no does not explain, not that the shop is missing", async () => {
    const { hook, reserve } = await market();
    server.says["POST reserve"] = () => refused(409, "sold_out", {}, null);
    await reserve();
    expect(hook.now().actions.problem).toEqual(MESSAGES["error.generic"]);
    await hook.leaves();
  });

  it("shows after a refusal what the shop really has by now", async () => {
    const { hook, view, reserve } = await market();
    server.says["POST reserve"] = () => refused(409, "sold_out");
    server.says["GET shop"] = () => shop(800, [], 0);
    await reserve();
    expect(view().rewards[0]).toMatchObject({ id: "lantern", stockLeft: 0 });
    // The sheet knows it without another call, and asks the player to look again.
    const asked = calls("POST reserve").length;
    await reserve();
    expect(calls("POST reserve")).toHaveLength(asked);
    expect(hook.now().actions.problem).toEqual(MESSAGES["market.changed"]);
    await hook.leaves();
  });

  it("asks for a reward at the price on its button only, and anew at each price", async () => {
    const { hook, view, reserve } = await market();
    const [lantern] = view().rewards;
    await hook.does(() => hook.now().actions.open({ stage: "offer", reward: lantern! }));
    server.says["POST reserve"] = () => refused(409, "price_changed");
    server.says["GET shop"] = () => shop(800, [], 5, "item", "open", 350);
    await reserve();
    expect(view()).toMatchObject({
      balance: 800,
      rewards: [{ price: 350 }, { price: 300 }],
      redemptions: [],
    });
    // The deal they looked at still lies open, so the sheet tells that there is another one now.
    expect(hook.now().actions).toMatchObject({
      step: { stage: "offer", reward: { price: 300 } },
      pending: null,
    });
    server.says["POST reserve"] = () => RESERVED;
    await reserve();
    expect(calls("POST reserve").map(({ body }) => body)).toEqual([{ price: 300 }, { price: 350 }]);
    expect(new Set(keys()).size).toBe(2);
    await hook.leaves();
  });

  it("keeps the sheet as it is until the server has answered, and takes one tap only", async () => {
    const { hook, view } = await market();
    const slow: { ends?: (answer: AuthedResult) => void } = {};
    server.says["POST reserve"] = () =>
      new Promise<AuthedResult>((resolve) => {
        slow.ends = resolve;
      });
    const [lantern, compass] = view().rewards;
    await hook.does(() => hook.now().actions.open({ stage: "offer", reward: lantern! }));
    await hook.does(() => {
      const { reserve: pay } = hook.now().actions;
      void pay(lantern!, view(), hook.now().now);
      void pay(lantern!, view(), hook.now().now);
    });
    expect(hook.now().actions.pending).toBe("reserve");
    await hook.does(() => hook.now().actions.close());
    await hook.does(() => hook.now().actions.open({ stage: "offer", reward: compass! }));
    expect(hook.now().actions.step).toEqual({ stage: "offer", reward: lantern });
    await hook.does(() => slow.ends?.(RESERVED));
    expect(calls("POST reserve")).toHaveLength(1);
    expect(hook.now().actions).toMatchObject({ pending: null, step: { stage: "ticket" } });
    await hook.does(() => hook.now().actions.close());
    expect(hook.now().actions.step).toBeUndefined();
    await hook.leaves();
  });

  it("leads to its ticket also when a code could not be opened, for the ticket says it", async () => {
    const { hook, view, reserve } = await market(() => shop(800, [], 5, "digital"));
    server.says["GET shop"] = () => LOST;
    server.says["POST reserve"] = () =>
      answered({
        redemption: { ...redemption, kind: "digital", status: "delivered", codeUnavailable: true },
        balance: 500,
        stockLeft: 4,
      });
    await reserve();
    expect(hook.now().actions.step).toEqual({ stage: "ticket", id: "pass", out: "made" });
    expect(view().redemptions).toMatchObject([{ status: "delivered", codeUnavailable: true }]);
    await hook.leaves();
  });
});

describe("what else a player changes in the shop", () => {
  const CANCELLED = answered({
    redemption: { id: "pass", status: "cancelled", price: 300 },
    balance: 800,
    stockLeft: 5,
    replayed: false,
  });

  it("gives a reservation back after the player has agreed, and lays its prize there again", async () => {
    const { hook, view, reserve, cancel } = await market();
    server.says["POST reserve"] = () => RESERVED;
    server.says["GET shop"] = () => LOST;
    await reserve();
    alerts.agree = false;
    await cancel();
    expect(calls("POST cancel")).toHaveLength(0);
    alerts.agree = true;
    server.says["POST cancel"] = () => CANCELLED;
    await cancel();
    expect(view()).toMatchObject({
      balance: 800,
      rewards: [{ stockLeft: 5, heldByMe: 0 }, {}],
      redemptions: [{ id: "pass", status: "cancelled", name: NAME }],
    });
    expect(hook.now().actions).toMatchObject({
      step: { stage: "offer", reward: { id: "lantern" }, back: true },
      returned: false,
    });
    expect(balanceOf("fair")).toBe(800);
    await hook.leaves();
  });

  it("says in a word that it was given back when the shop has no such prize to show any more", async () => {
    const mine = { ...redemption, rewardId: "lantern" };
    for (const first of [
      () => shop(500, [{ ...mine, rewardId: "gone" }]),
      () => shop(500, [mine], 5, "item", "closed"),
    ]) {
      const { hook, cancel } = await market(first);
      server.says["POST cancel"] = () => CANCELLED;
      server.says["GET shop"] = () => LOST;
      await cancel();
      expect(hook.now().actions).toMatchObject({ step: undefined, returned: true });
      await hook.leaves();
    }
  });

  it("leaves the ticket where it is when the server refuses to take it back", async () => {
    const mine = { ...redemption, rewardId: "lantern" };
    const { hook, view, cancel } = await market(() => shop(500, [mine]));
    await hook.does(() => hook.now().actions.open({ stage: "ticket", id: "pass" }));
    server.says["POST cancel"] = () => refused(409, "redemption_not_open");
    server.says["GET shop"] = () => shop(500, [{ ...mine, status: "handed_over" }]);
    await cancel();
    expect(hook.now().actions).toMatchObject({
      step: { stage: "ticket", id: "pass" },
      problem: { en: "Error" },
    });
    expect(view().redemptions).toMatchObject([{ id: "pass", status: "handed_over" }]);
    await hook.leaves();
  });

  it("tells the desk and opens My QR, and the ticket lies there again when the player comes back", async () => {
    const mine = { ...redemption, rewardId: "lantern" };
    const { hook, view } = await market(() => shop(500, [mine]));
    const show = () => hook.does(() => hook.now().actions.collect(view().redemptions[0]!));
    await hook.does(() => hook.now().actions.open({ stage: "ticket", id: "pass" }));
    // The desk is closed: nothing opens, and the ticket says why.
    server.says["POST collect"] = () => refused(403, "desk_closed");
    await show();
    expect(router.push).not.toHaveBeenCalled();
    expect(hook.now().actions).toMatchObject({
      step: { stage: "ticket", id: "pass" },
      problem: { en: "Error" },
    });
    server.says["POST collect"] = () => answered({ collectUntil: "2030-01-01T10:05:00Z" });
    await show();
    expect(router.push.mock.calls).toEqual([["/my-qr"]]);
    // The sheet falls by itself while another page is in front, and rises again with what it held.
    expect(hook.now().actions).toMatchObject({
      step: { stage: "ticket", id: "pass" },
      pending: null,
      problem: null,
    });
    await hook.leaves();
  });

  it("pins the goal by the server's answer, and leaves the balance alone", async () => {
    const { hook, view } = await market();
    server.says["GET shop"] = () => LOST;
    server.says["PUT goal"] = () => answered({ goalRewardId: "compass" });
    await hook.does(() => hook.now().actions.pin("compass"));
    expect(view()).toMatchObject({ goalRewardId: "compass", balance: 800 });
    await hook.leaves();
  });
});

describe("the goal once its prize is the player's (ADR-893)", () => {
  it("ends with the server's yes to the reservation, and not a moment before", async () => {
    const { hook, view, reserve } = await market(() => savingFor("lantern"));
    const slow: { ends?: (answer: AuthedResult) => void } = {};
    server.says["POST reserve"] = () =>
      new Promise<AuthedResult>((resolve) => {
        slow.ends = resolve;
      });
    server.says["PUT goal"] = () => answered({ goalRewardId: null });
    await hook.does(() => {
      void hook.now().actions.reserve(view().rewards[0]!, view(), hook.now().now);
    });
    expect(wishes()).toEqual([]);
    server.says["GET shop"] = () => LOST;
    await hook.does(() => slow.ends?.(RESERVED));
    expect(wishes()).toEqual([{ rewardId: null }]);
    expect(view()).toMatchObject({ goalRewardId: null, balance: 500 });

    // Another prize was never what they saved for.
    server.says["POST reserve"] = () => RESERVED;
    await reserve("compass");
    expect(calls("POST reserve")).toHaveLength(2);
    expect(wishes()).toHaveLength(1);
    await hook.leaves();
  });

  it("stays when the reservation is refused, when nobody heard of it, and when another prize is reserved", async () => {
    const { hook, view, reserve } = await market(() => savingFor("lantern"));
    server.says["POST reserve"] = () => refused(409, "sold_out");
    await reserve();
    server.says["POST reserve"] = () => LOST;
    await reserve();
    server.says["POST reserve"] = () => RESERVED;
    await reserve("compass");
    expect(wishes()).toEqual([]);
    expect(view().goalRewardId).toBe("lantern");
    await hook.leaves();
  });

  it("stays without a word or a second try when its end does not arrive", async () => {
    for (const says of [LOST, refused(409, "event_over")]) {
      server.asked.length = 0;
      const { hook, view, reserve } = await market(() => savingFor("lantern"));
      server.says["POST reserve"] = () => RESERVED;
      server.says["PUT goal"] = () => says;
      await reserve();
      await hook.does(passes(60_000));
      await hook.does(connectionReturns);
      expect(wishes()).toEqual([{ rewardId: null }]);
      expect(view().goalRewardId).toBe("lantern");
      expect(hook.now().actions).toMatchObject({
        step: { stage: "ticket", id: "pass" },
        pending: null,
        problem: null,
      });
      await hook.leaves();
    }
  });

  it("does not end the next goal when its own end is slow: the last wish stays", async () => {
    const { hook, view, reserve } = await market(() => savingFor("lantern"));
    const slow: { ends?: (answer: AuthedResult) => void } = {};
    server.says["GET shop"] = () => LOST;
    server.says["POST reserve"] = () => RESERVED;
    server.says["PUT goal"] = () =>
      new Promise<AuthedResult>((resolve) => {
        slow.ends = resolve;
      });
    await reserve();
    expect(hook.now().actions).toMatchObject({ step: { stage: "ticket" }, pending: null });
    await hook.does(() => {
      void hook.now().actions.pin("compass");
    });
    expect(wishes()).toEqual([{ rewardId: null }]);
    server.says["PUT goal"] = () => answered({ goalRewardId: "compass" });
    await hook.does(() => slow.ends?.(answered({ goalRewardId: null })));
    expect(wishes()).toEqual([{ rewardId: null }, { rewardId: "compass" }]);
    expect(view().goalRewardId).toBe("compass");
    expect(hook.now().actions.pending).toBeNull();
    await hook.leaves();
  });
});

describe("the shop on the screen", () => {
  it("reads when it is looked at again, when the connection returns and after a payment over it", async () => {
    const { hook } = await market();
    await hook.does(screen.covered);
    await hook.does(screen.shown);
    expect(calls("GET shop")).toHaveLength(2);
    await hook.does(connectionReturns);
    expect(calls("GET shop")).toHaveLength(3);
    event.paidCount = 1;
    await hook.draws();
    expect(calls("GET shop")).toHaveLength(4);
    await hook.leaves();
  });

  it("tries a lost first read again, and stops when the player has left", async () => {
    const hook = await runHook(() => useShop("fair"));
    expect(hook.now().answer).toEqual({ kind: "network" });
    await hook.does(passes(1_000));
    expect(calls("GET shop")).toHaveLength(2);
    await hook.leaves();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls("GET shop")).toHaveLength(2);
  });

  it("goes with the server's no when it is switched off, and is not asked for again", async () => {
    const { hook } = await market();
    server.says["GET shop"] = () => refused(403, "feature_off");
    await hook.does(() => hook.now().again());
    expect(hook.now()).toMatchObject({ view: undefined, answer: { refused: true } });
    const reads = calls("GET shop").length;
    await hook.does(passes(60_000));
    expect(calls("GET shop")).toHaveLength(reads);
    await hook.leaves();
  });

  it("notes nothing to spend once the shop is closed, and goes home when the sign-in has ended", async () => {
    const { hook } = await market();
    server.says["GET shop"] = () =>
      answered({ shop: { state: "closed" }, balance: 800, rewards: [], redemptions: [] });
    await hook.does(() => hook.now().again());
    expect(balanceOf("fair")).toBeNull();
    server.says["GET shop"] = () => ({ kind: "signed_out" });
    await hook.does(() => hook.now().again());
    expect(router.replace).toHaveBeenCalledWith("/home");
    await hook.leaves();
  });
});
