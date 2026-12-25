import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, keysOf, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

const { useSale } = await import("#src/operator/use-sale.ts");

const MUG = { id: "mug", kind: "item", name: { ar: "كوب", en: "Mug" }, price: 80, can: "ok" };
const WITHDRAW = /\/withdraw$/u;
const OFFER = /desk\/sales$/u;
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);

/** A mug is for sale. `offer` answers the desk, and `status` is what became of the offer on the player's phone. */
async function counter() {
  const phone = {
    offer: answered({ result: "offered", sale: { id: "s1" } }),
    status: "offered",
    withdraw: answered({ withdrawn: true }),
  };
  server.says = ({ path }) => {
    if (path.endsWith("sale-rewards")) return answered({ result: "found", rewards: [MUG] });
    if (OFFER.test(path)) return phone.offer;
    return WITHDRAW.test(path) ? phone.withdraw : answered({ status: phone.status });
  };
  const [say, paid] = [vi.fn(), vi.fn()];
  const hook = await runHook(() => useSale("sara's code", say, paid));
  const offer = () =>
    hook.does(async () => {
      const { list, offer: send } = hook.now();
      const mug = list?.kind === "rewards" ? list.rewards[0] : undefined;
      if (mug !== undefined) await send(mug);
    });
  return { phone, say, paid, hook, offer };
}

/** The desk has offered a mug. */
async function offered() {
  const { phone, say, paid, hook, offer } = await counter();
  await offer();
  const withdraw = () =>
    hook.does(async () => {
      const { sale } = hook.now();
      if (sale !== null) await hook.now().withdraw(sale);
    });
  return { phone, say, paid, hook, withdraw, outcome: () => hook.now().sale?.outcome };
}

beforeEach(() => {
  holdClock();
  newEvening();
});
afterEach(() => void vi.useRealTimers());

describe("selling at the desk (FR-1834)", () => {
  it("says once that the player paid", async () => {
    const { phone, paid, hook, outcome } = await offered();
    expect(outcome()).toBe("waiting");
    phone.status = "accepted";
    await hook.does(passes(10_000));
    expect(outcome()).toBe("paid");
    expect(paid).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "mug" }));
    await hook.leaves();
  });

  it("offers once, however often a try is lost or turned away at a door", async () => {
    const { phone, say, hook, offer } = await counter();
    const offers = phone.offer;
    phone.offer = NOBODY_ANSWERS;
    await offer();
    phone.offer = refused(404, "event_unavailable");
    await offer();
    expect(say).toHaveBeenLastCalledWith({ look: "red", word: "Error" });
    phone.offer = offers;
    await offer();
    expect(hook.now().sale?.outcome).toBe("waiting");
    const sent = server.sent(OFFER);
    expect(sent).toHaveLength(3);
    expect(new Set(keysOf(sent)).size).toBe(1);
    await hook.leaves();
  });

  it("takes an offer back", async () => {
    const { paid, hook, withdraw, outcome } = await offered();
    await withdraw();
    expect(outcome()).toBe("withdrawn");
    expect(hook.now().busy).toBeNull();
    expect(paid).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("does not call an offer withdrawn that the player paid in that very moment", async () => {
    const { phone, say, paid, hook, withdraw, outcome } = await offered();
    phone.withdraw = answered({ withdrawn: false });
    phone.status = "accepted";
    await withdraw();
    expect(outcome()).toBe("paid");
    await hook.does(passes(10_000));
    expect(paid).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("is over for the next player only once the offer is off this one's phone", async () => {
    const { phone, paid, hook, outcome } = await offered();
    const cleared = async () => {
      let free: boolean | undefined;
      await hook.does(async () => {
        free = await hook.now().clear();
      });
      return free;
    };
    expect(hook.now().waits).toBe(true);
    phone.withdraw = NOBODY_ANSWERS;
    expect(await cleared()).toBe(false);
    phone.withdraw = answered({ withdrawn: true });
    expect(await cleared()).toBe(true);
    expect(outcome()).toBe("withdrawn");
    // With nothing on their phone the way is free, and nobody is asked.
    const asked = server.asked.length;
    expect(await cleared()).toBe(true);
    expect(server.asked).toHaveLength(asked);
    expect(paid).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("does not go on to the next player when this one has just paid: their prize is still on the table", async () => {
    const { phone, paid, hook } = await offered();
    phone.withdraw = answered({ withdrawn: false });
    phone.status = "accepted";
    let free: boolean | undefined;
    await hook.does(async () => {
      free = await hook.now().clear();
    });
    expect(free).toBe(false);
    expect(paid).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("asks nothing where nothing is for sale", async () => {
    const hook = await runHook(() => useSale(null, vi.fn(), vi.fn()));
    await hook.does(passes(10_000));
    expect(server.asked).toEqual([]);
    expect(hook.now()).toMatchObject({ list: null, failed: false, waits: false });
    await hook.leaves();
  });

  it("goes on asking when it is not known how the offer ended", async () => {
    const { phone, say, hook, withdraw, outcome } = await offered();
    phone.withdraw = NOBODY_ANSWERS;
    await withdraw();
    expect(say).toHaveBeenCalledWith({ look: "lost", word: "crew.notSaved" });
    expect(outcome()).toBe("waiting");
    phone.status = "withdrawn";
    await hook.does(passes(2_000));
    expect(outcome()).toBe("withdrawn");
    await hook.leaves();
  });
});
