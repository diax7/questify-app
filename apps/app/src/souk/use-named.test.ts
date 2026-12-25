import { notificationRoute } from "@questify/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { opened, router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { ShopView } from "#src/event/shop-api.ts";
import type { ShopPending, Step } from "#src/event/use-shop.ts";
import { leaveFor } from "#src/event/ways.ts";
import { useNamed } from "#src/souk/use-named.ts";

const EVENT = "11111111-1111-4111-8111-111111111111";
const TICKET = "22222222-2222-4222-8222-222222222222";
const PRIZE = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";

type Listed = Readonly<{ tickets?: readonly string[]; prizes?: readonly string[]; state?: string }>;
const rows = (ids: readonly string[]) => ids.map((id) => ({ id }));
const shop = ({ tickets = [], prizes = [], state = "open" }: Listed) =>
  ({ shop: { state }, redemptions: rows(tickets), rewards: rows(prizes) }) as unknown as ShopView;

/** The page is opened with what an address says. */
const opens = (href: string | undefined): void => {
  const { pathname, searchParams } = new URL(href ?? "", "http://app");
  expect(pathname).toBe(`/event/${EVENT}/rewards`);
  Object.assign(opened, Object.fromEntries(searchParams));
};
/** The person taps a notice about this ticket, or this prize on its sponsor's page. */
const taps = {
  notice: (id: string, kind = "reward_ready") => {
    const route = notificationRoute(kind, EVENT, { redemption: id });
    opens(route.kind === "route" ? route.href : undefined);
  },
  prize: (id: string) => {
    leaveFor("rewards", EVENT, id);
    opens(router.dismissTo.mock.lastCall?.[0]);
  },
} as const;

const TICKET_OPEN: Step = { stage: "ticket", id: TICKET };
const PRIZE_OPEN = { stage: "offer", reward: { id: PRIZE }, named: true };
/** Both ways into the shop, what it has to have for them, and what opens then. */
const WAYS = [
  ["the ticket of a notice", () => taps.notice(TICKET), { tickets: [OTHER, TICKET] }, TICKET_OPEN],
  ["the prize of a sponsor", () => taps.prize(PRIZE), { prizes: [OTHER, PRIZE] }, PRIZE_OPEN],
] as const;

/** The Rewards tab; what it has and does later is put in `page`. */
async function lane(first: ShopView | undefined) {
  const page: { shop: ShopView | undefined; pending: ShopPending } = { shop: first, pending: null };
  const steps: Step[] = [];
  const open = (step: Step) => void steps.push(step);
  const hook = await runHook(() => useNamed(page.shop, { open, pending: page.pending }));
  return { page, steps, hook };
}

beforeEach(() => {
  screen.shown();
  router.dismissTo.mockReset();
  for (const name of Object.keys(opened)) delete opened[name];
  router.setParams.mockReset().mockImplementation((next) => {
    for (const name of Object.keys(next)) delete opened[name];
  });
});

describe.each(WAYS)("%s", (_what, tap, listed, step) => {
  it("opens as soon as the shop has come, and only once", async () => {
    tap();
    const { page, steps, hook } = await lane(undefined);
    expect(steps).toEqual([]);
    page.shop = shop(listed);
    await hook.draws();
    expect(steps).toEqual([step]);
    expect(opened).toEqual({});
    page.shop = shop(listed);
    await hook.draws();
    expect(steps).toHaveLength(1);
    await hook.leaves();
  });

  it("opens again when it is tapped again, on the page that is still there", async () => {
    const { steps, hook } = await lane(shop(listed));
    expect(steps).toEqual([]);
    for (const times of [1, 2]) {
      tap();
      await hook.draws();
      expect(steps).toHaveLength(times);
      // The router draws the page once more: its address has changed.
      await hook.draws();
    }
    await hook.leaves();
  });

  it("waits until a call has its answer, and until its page is the one in front", async () => {
    const { page, steps, hook } = await lane(shop(listed));
    page.pending = "reserve";
    tap();
    await hook.draws();
    await hook.does(screen.covered);
    page.pending = null;
    await hook.draws();
    expect(steps).toEqual([]);
    expect(router.setParams).not.toHaveBeenCalled();
    await hook.does(screen.shown);
    expect(steps).toEqual([step]);
    await hook.leaves();
  });

  it("opens nothing where the shop does not have it", async () => {
    tap();
    const { steps, hook } = await lane(shop({ tickets: [OTHER], prizes: [OTHER] }));
    await hook.draws();
    expect(steps).toEqual([]);
    await hook.leaves();
  });
});

describe("what a notice names", () => {
  it.each(["reward_ready", "reward_ending", "rank_prize"])(
    "is found for one of the kind %s",
    async (kind) => {
      taps.notice(TICKET, kind);
      const { steps, hook } = await lane(shop({ tickets: [TICKET] }));
      expect(steps).toEqual([TICKET_OPEN]);
      await hook.leaves();
    },
  );

  it("opens after the next look at the shop when the prize was only just given", async () => {
    taps.notice(TICKET, "rank_prize");
    const { page, steps, hook } = await lane(shop({ tickets: [OTHER] }));
    expect(steps).toEqual([]);
    page.shop = shop({ tickets: [TICKET, OTHER] });
    await hook.draws();
    expect(steps).toEqual([TICKET_OPEN]);
    await hook.leaves();
  });
});

it("leaves the prizes of a closed shop alone, and still opens its tickets", async () => {
  const closed = shop({ tickets: [TICKET], prizes: [PRIZE], state: "closed" });
  taps.prize(PRIZE);
  const { steps, hook } = await lane(closed);
  expect(steps).toEqual([]);
  taps.notice(TICKET);
  await hook.draws();
  expect(steps).toEqual([TICKET_OPEN]);
  await hook.leaves();
});
