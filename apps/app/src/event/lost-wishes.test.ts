import { DEFAULT_TERMS, MESSAGES } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";
import { emptyPurses } from "#src/event/purse.ts";

type Asked = Parameters<Session["request"]>[0];

/** What the server has, and which of its answers do not reach the phone. */
const server = vi.hoisted(() => ({
  rows: [] as { id: string; status: string; price: number; collectUntil?: string }[],
  answers: new Map<string, unknown>(),
  keys: [] as string[],
  goal: null as string | null,
  price: 0,
  lost: {} as Record<string, unknown>,
  /** What a kind of call comes to before it has reached the server. */
  stopped: {} as Record<string, unknown>,
  handle: (_asked: unknown): unknown => undefined,
}));
const kindOf = ({ method, path }: Asked): string => `${method} ${path.split("/").at(-1)}`;

vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async (asked: Asked) => {
        const stopped = server.stopped[kindOf(asked)];
        if (stopped !== undefined) return stopped;
        const answer = server.handle(asked);
        return server.lost[kindOf(asked)] ?? answer;
      },
    },
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ paidCount: 0 }),
  useTerms: () => DEFAULT_TERMS,
}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ language: "en", t: (key: string) => key }),
}));
vi.mock("#src/platform/alert.ts", () => ({
  showAlert: (_title: string, _body: string, buttons: readonly { onPress?: () => void }[]) =>
    buttons.at(-1)?.onPress?.(),
}));

const { useShop, useShopActions } = await import("#src/event/use-shop.ts");

const LOST: AuthedResult = { kind: "network" };
/** So long the desk has a prize ready after a Collect; then the list says nothing of it any more. */
const READY_MS = 5 * 60_000;
const paid = () => server.rows.filter(({ status }) => status !== "cancelled");
const balance = () => paid().reduce((left, { price }) => left - price, 800);
const redemptionOf = ({ collectUntil = "", ...row }: (typeof server.rows)[number]) => ({
  ...row,
  rewardId: "lantern",
  kind: "item",
  source: "shop",
  collectUntil: Date.parse(collectUntil) > Date.now() ? collectUntil : null,
});
const settled = (row: (typeof server.rows)[number]) =>
  answered({
    redemption: redemptionOf(row),
    balance: balance(),
    stockLeft: 5 - paid().length,
    replayed: false,
  });

/** A key is granted once, at the price of now, and answered with the same words however often it comes. */
function reserve(key: string, price: number): unknown {
  server.keys.push(key);
  if (!server.answers.has(key)) {
    if (price !== server.price) return refused(409, "price_changed");
    const row = { id: `R${server.rows.length + 1}`, status: "reserved", price };
    server.rows.unshift(row);
    server.answers.set(key, settled(row));
  }
  return server.answers.get(key);
}
const prize = (id: string, heldByMe: number) => ({
  id,
  kind: "item",
  name: { en: id, ar: id },
  price: server.price,
  stockLeft: 5,
  heldByMe,
});
const list = () =>
  answered({
    shop: { state: "open", reservation: true, desk: { state: "open" } },
    balance: balance(),
    goalRewardId: server.goal,
    rewards: [prize("lantern", paid().length), prize("compass", 0)],
    redemptions: server.rows.map(redemptionOf),
  });
server.handle = (raw) => {
  const { method, path, headers, body } = raw as Asked;
  if (method === "GET") return list();
  if (method === "PUT") {
    server.goal = (body as Readonly<{ rewardId: string | null }>).rewardId;
    return answered({ goalRewardId: server.goal });
  }
  if (path.endsWith("/reserve"))
    return reserve(headers!["idempotency-key"]!, (body as Readonly<{ price: number }>).price);
  const row = server.rows.find(({ id }) => path.includes(`/${id}/`))!;
  if (path.endsWith("/collect")) {
    row.collectUntil = new Date(Date.now() + READY_MS).toISOString();
    return answered({ collectUntil: row.collectUntil });
  }
  row.status = "cancelled";
  return settled(row);
};

/** The Rewards tab of a player with 800 points, with the lantern open in front of them. */
async function market() {
  const hook = await runHook(() => {
    const { answer, view, now, again, confirm } = useShop("fair");
    return { answer, view, now, again, actions: useShopActions("fair", view, confirm) };
  });
  const view = () => hook.now().view!;
  const named = (id: string) => view().rewards.find((one) => one.id === id)!;
  const opens = (id = "lantern") =>
    hook.does(() => hook.now().actions.open({ stage: "offer", reward: named(id) }));
  const reserves = (id = "lantern") =>
    hook.does(() => hook.now().actions.reserve(named(id), view(), hook.now().now));
  const cancels = () => hook.does(() => hook.now().actions.cancel(view().redemptions[0]!, view()));
  const collects = () => hook.does(() => hook.now().actions.collect(view().redemptions[0]!));
  const listComes = () => hook.does(() => hook.now().again());
  const passes = (ms: number) => hook.does(() => vi.advanceTimersByTimeAsync(ms));
  await opens();
  const actions = () => hook.now().actions;
  return { hook, view, opens, reserves, cancels, collects, listComes, passes, actions };
}

beforeEach(() => {
  holdClock();
  screen.shown();
  reach.report(true);
  emptyPurses();
  server.rows.length = 0;
  server.answers.clear();
  server.keys.length = 0;
  server.goal = null;
  server.price = 300;
  server.lost = {};
  server.stopped = {};
});
afterEach(() => void vi.useRealTimers());

describe("a reservation whose answer was lost", () => {
  it("lets its ticket come out as soon as the shop's list shows it, and ends the goal", async () => {
    server.goal = "lantern";
    const { hook, view, reserves, actions } = await market();
    server.lost = { "POST reserve": LOST };
    await reserves();
    expect(actions()).toMatchObject({
      step: { stage: "ticket", id: "R1", out: "made" },
      problem: null,
      pending: null,
    });
    expect(view()).toMatchObject({ balance: 500, redemptions: [{ id: "R1" }] });
    expect(server.goal).toBeNull();
    await hook.leaves();
  });

  it("is asked about after a server in trouble too, whose words stay until the list tells", async () => {
    const { hook, reserves, actions, listComes } = await market();
    server.lost = { "POST reserve": refused(504, "unknown_error"), "GET shop": LOST };
    await reserves();
    expect(actions()).toMatchObject({ step: { stage: "offer" }, problem: { en: "Error" } });
    server.lost = {};
    await listComes();
    expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
    await hook.leaves();
  });

  it("is sent again with its key, and believed only once a list says the same", async () => {
    server.goal = "lantern";
    const { hook, view, reserves, actions } = await market();
    server.lost = { "POST reserve": LOST, "GET shop": LOST };
    await reserves();
    server.lost = { "GET shop": LOST };
    await reserves();
    expect(new Set(server.keys).size).toBe(1);
    expect(server.rows).toHaveLength(1);
    // The first answer has come once more. It tells how things were then, so nothing is shown and nothing is ended.
    expect(actions()).toMatchObject({
      step: { stage: "offer" },
      problem: MESSAGES["signIn.offline"],
      pending: null,
    });
    expect(view()).toMatchObject({ balance: 800, redemptions: [] });
    expect(server.goal).toBe("lantern");
    server.lost = {};
    await hook.does(() => vi.advanceTimersByTimeAsync(1_000));
    expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
    expect(server.goal).toBeNull();
    await hook.leaves();
  });

  it("leaves nothing behind for the next one, which has a key of its own", async () => {
    const { hook, view, reserves, cancels, actions } = await market();
    server.lost = { "POST reserve": LOST };
    await reserves();
    server.lost = {};
    await cancels();
    expect(actions().step).toMatchObject({ stage: "offer", back: true });
    await reserves();
    expect(new Set(server.keys).size).toBe(2);
    expect(actions().step).toMatchObject({ stage: "ticket", id: "R2", out: "made" });
    expect(view()).toMatchObject({
      balance: 500,
      redemptions: [
        { id: "R2", status: "reserved" },
        { id: "R1", status: "cancelled" },
      ],
    });
    await hook.leaves();
  });

  it("is sent again at the price it was made for, also when the reward is dearer since", async () => {
    const { hook, view, reserves, actions } = await market();
    server.lost = { "POST reserve": LOST, "GET shop": LOST };
    await reserves();
    server.price = 350;
    server.lost = {};
    await reserves();
    expect(new Set(server.keys).size).toBe(1);
    expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
    expect(view()).toMatchObject({ balance: 500, redemptions: [{ price: 300 }] });
    await hook.leaves();
  });

  it("is a new wish once the shop shows another price: the old one can take nothing any more", async () => {
    const { hook, view, opens, reserves, actions, listComes } = await market();
    server.stopped = { "POST reserve": LOST };
    await reserves();
    server.price = 350;
    await listComes();
    // It arrives after all, or it is lost again: nobody is asked to pay what they have not seen.
    server.stopped = {};
    await opens();
    await reserves();
    expect(server.keys).toHaveLength(1);
    expect(actions().step).toMatchObject({ stage: "ticket", id: "R1", out: "made" });
    expect(view()).toMatchObject({ balance: 450, redemptions: [{ price: 350 }] });
    await hook.leaves();
  });

  it("brings no ticket out when it was given back or handed over before the list came", async () => {
    for (const status of ["cancelled", "handed_over"]) {
      server.rows.length = 0;
      server.goal = "lantern";
      const { hook, reserves, actions, listComes } = await market();
      server.lost = { "POST reserve": LOST, "GET shop": LOST };
      await reserves();
      server.rows[0]!.status = status;
      server.lost = {};
      await listComes();
      expect(actions()).toMatchObject({ step: { stage: "offer" }, problem: null });
      // Nobody saves for what they have; what went back can still be saved for.
      expect(server.goal).toBe(status === "cancelled" ? "lantern" : null);
      await hook.leaves();
    }
  });

  it("does not take away what the player has opened since, nor what was said of it", async () => {
    const { hook, view, opens, reserves, actions, listComes } = await market();
    server.lost = { "POST reserve": LOST, "GET shop": LOST };
    await reserves();
    await opens("compass");
    server.stopped = { "POST reserve": refused(422, "not_enough_balance") };
    await reserves("compass");
    server.lost = {};
    await listComes();
    expect(actions()).toMatchObject({
      step: { stage: "offer", reward: { id: "compass" } },
      problem: { en: "Error" },
    });
    expect(view().redemptions).toMatchObject([{ id: "R1", status: "reserved" }]);
    await hook.leaves();
  });

  it("is paid once, whoever says no to the second try before the server looks at it", async () => {
    for (const no of [
      refused(429, "too_many_requests"),
      refused(403, "unknown_error", {}, null),
      refused(403, "legal_acceptance_required"),
      // One this app does not know yet.
      refused(403, "door_shut"),
    ]) {
      server.rows.length = 0;
      server.keys.length = 0;
      const { hook, reserves, actions } = await market();
      server.lost = { "POST reserve": LOST, "GET shop": LOST };
      await reserves();
      server.lost = { "GET shop": LOST };
      server.stopped = { "POST reserve": no };
      await reserves();
      expect(actions().problem).not.toBeNull();
      server.lost = {};
      server.stopped = {};
      await reserves();
      expect(server.rows).toHaveLength(1);
      expect(new Set(server.keys).size).toBe(1);
      expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
      await hook.leaves();
    }
  });
});

describe("the words of a lost answer", () => {
  it("go with the list that shows the ticket, also when the sheet was closed before it came", async () => {
    const { hook, view, reserves, actions, listComes } = await market();
    server.lost = { "POST reserve": LOST, "GET shop": LOST };
    await reserves();
    await hook.does(() => actions().close());
    expect(actions()).toMatchObject({ step: undefined, problem: MESSAGES["signIn.offline"] });
    server.lost = {};
    await listComes();
    expect(view().redemptions).toMatchObject([{ id: "R1", status: "reserved" }]);
    expect(actions()).toMatchObject({ step: undefined, problem: null });
    await hook.leaves();
  });

  it.each([
    ["is lost", LOST],
    ["is refused on its way to the server", refused(403, "door_shut")],
  ])(
    "are not said when the list has shown the ticket and then the second try %s",
    async (_, no) => {
      server.goal = "lantern";
      const { hook, view, reserves, actions, listComes } = await market();
      server.lost = { "POST reserve": LOST, "GET shop": LOST };
      await reserves();
      const slow: { ends?: (answer: AuthedResult) => void } = {};
      server.lost = {
        "POST reserve": new Promise<AuthedResult>((resolve) => {
          slow.ends = resolve;
        }),
      };
      await hook.does(() => {
        void actions().reserve(view().rewards[0]!, view(), hook.now().now);
      });
      await listComes();
      expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, pending: "reserve" });
      expect(server.goal).toBeNull();
      // They save for it once more, and the late loss does not end that.
      server.goal = "lantern";
      await hook.does(() => slow.ends?.(no));
      expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
      expect(server.goal).toBe("lantern");
      expect(server.rows).toHaveLength(1);
      await hook.leaves();
    },
  );

  it("go from under the ticket the list brings, also those of a no to the second try", async () => {
    const { hook, reserves, passes, actions } = await market();
    server.lost = { "POST reserve": LOST, "GET shop": LOST };
    await reserves();
    server.stopped = { "POST reserve": refused(403, "door_shut") };
    await reserves();
    expect(actions().problem).toEqual({ ar: "خطأ", en: "Error" });
    server.lost = {};
    await passes(5_000);
    expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
    await hook.leaves();
  });

  it("do not come back when the shop changes again after the list has shown what was done", async () => {
    // The desk was told, which held for five minutes.
    const { hook, view, reserves, collects, listComes, passes, actions } = await market();
    await reserves();
    server.lost = { "POST collect": LOST };
    await collects();
    expect(view().redemptions).toMatchObject([{ collectUntil: expect.any(String) as unknown }]);
    expect(actions().problem).toBeNull();
    await passes(READY_MS + 60_000);
    await listComes();
    expect(view().redemptions).toMatchObject([{ status: "reserved", collectUntil: null }]);
    expect(actions().problem).toBeNull();
    await hook.leaves();
  });

  it("do not come back when the ticket a lost Reserve brings ends the goal a lost wish had set", async () => {
    const { hook, reserves, listComes, actions } = await market();
    server.lost = { "POST reserve": LOST, "PUT goal": LOST, "GET shop": LOST };
    await reserves();
    await hook.does(() => actions().pin("lantern"));
    expect(actions().problem).toEqual(MESSAGES["signIn.offline"]);
    server.lost = {};
    await listComes();
    expect(server.goal).toBeNull();
    expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
    await hook.leaves();
  });

  it("stay when the list shows only that an earlier Collect has run out", async () => {
    const { hook, view, reserves, collects, listComes, passes, actions } = await market();
    await reserves();
    await collects();
    await listComes();
    expect(view().redemptions).toMatchObject([{ collectUntil: expect.any(String) as unknown }]);
    await passes(READY_MS + 2_000);
    server.stopped = { "POST collect": LOST };
    await collects();
    expect(view().redemptions).toMatchObject([{ status: "reserved", collectUntil: null }]);
    expect(actions().problem).toEqual(MESSAGES["signIn.offline"]);
    await hook.leaves();
  });

  it("stay when the list shows only that the desk has the ticket ready, and it was to go back", async () => {
    const { hook, view, reserves, cancels, passes, actions } = await market();
    await reserves();
    server.stopped = { "POST cancel": LOST, "GET shop": LOST };
    await cancels();
    // The desk took it out meanwhile. It is as little given back as before.
    server.rows[0]!.collectUntil = new Date(Date.now() + READY_MS).toISOString();
    server.stopped = {};
    await passes(1_000);
    expect(view().redemptions).toMatchObject([{ collectUntil: expect.any(String) as unknown }]);
    expect(actions().problem).toEqual(MESSAGES["signIn.offline"]);
    await hook.leaves();
  });

  it("stay while the list says that nothing was done", async () => {
    const { hook, view, reserves, actions } = await market();
    server.stopped = { "POST reserve": LOST };
    await reserves();
    expect(view()).toMatchObject({ balance: 800, redemptions: [] });
    expect(actions().problem).toEqual(MESSAGES["signIn.offline"]);
    await hook.leaves();
  });

  it("go with the list that shows a ticket given back or ready at the desk after all", async () => {
    for (const [call, now] of [
      ["cancel", { status: "cancelled" }],
      ["collect", { status: "reserved", collectUntil: expect.any(String) as unknown }],
    ] as const) {
      server.rows.length = 0;
      const { hook, view, reserves, cancels, collects, actions } = await market();
      await reserves();
      server.lost = { [`POST ${call}`]: refused(504, "unknown_error", {}, null) };
      server.stopped = { "GET shop": LOST };
      await (call === "cancel" ? cancels() : collects());
      expect(actions().problem).toEqual(MESSAGES["signIn.offline"]);
      // Nobody has to look again for it: the shop is read by itself.
      server.stopped = {};
      await hook.does(() => vi.advanceTimersByTimeAsync(1_000));
      expect(view().redemptions).toMatchObject([now]);
      expect(actions()).toMatchObject({ step: { stage: "ticket", id: "R1" }, problem: null });
      await hook.leaves();
    }
  });
});
