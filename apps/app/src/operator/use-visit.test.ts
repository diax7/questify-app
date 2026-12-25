import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, keysOf, mode, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { lookupOf, deskInfoOf, type Found } from "#src/operator/desk.ts";

const { useVisit } = await import("#src/operator/use-visit.ts");

const HAND = /hand-over$/u;
const CANCEL = /\/cancel$/u;
const LOOKUP = /desk\/lookup$/u;
/** The desk asks what became of one reservation. */
const ASKED = /redemptions\/[^/]+$/u;
const state = (status: string) => ({ status, offered: false, offerUntil: null });

/** One player at the desk, as the server answers a scan. */
const SARA = { username: "Sara_88", avatar: "falcon" };
const hoodie = (more: object = {}) => ({
  id: "hoodie",
  kind: "item",
  name: { ar: "هودي", en: "Hoodie" },
  ready: true,
  ...more,
});
const cap = { ...hoodie(), id: "cap", name: { ar: "قبعة", en: "Cap" } };
const at = (...items: object[]) => ({ result: "found", player: SARA, active: true, items });
const DESK = { state: "open", confirm: "collect_first" };

async function serve(
  items: object[],
  {
    desk = DESK,
    source = "code" as "code" | "typed",
  }: { desk?: object; source?: "code" | "typed" } = {},
) {
  const found = lookupOf(at(...items)) as Found;
  const info = deskInfoOf(desk);
  if (info === undefined) throw new Error("no desk");
  const [say, leave] = [vi.fn(), vi.fn()];
  const visit = { found, source: { kind: source, value: "sara's code" } };
  const hook = await runHook(() => useVisit({ visit, desk: info, say, leave }));
  const handOver = () =>
    hook.does(async () => {
      const [item] = hook.now().found.items;
      if (item !== undefined) await hook.now().handOver(item);
    });
  return { hook, say, leave, handOver };
}

const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  holdClock();
  newEvening();
});
afterEach(() => void vi.useRealTimers());

describe("handing a prize over (FR-507, FR-925)", () => {
  it("sends it again under the same key until it is answered, and never says it happened before", async () => {
    const { hook, say, leave, handOver } = await serve([hoodie()]);
    server.says = () => NOBODY_ANSWERS;
    await handOver();
    expect(say).toHaveBeenLastCalledWith({ look: "lost", word: "crew.notSaved" });
    expect(hook.now()).toMatchObject({ busy: null, done: {} });

    server.says = () => answered({ status: "handed_over" });
    await handOver();
    const [first, second] = keysOf(server.sent(HAND));
    expect(first).toEqual(expect.any(String));
    expect(second).toBe(first);
    expect(leave).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("keeps the key, and goes on asking, when the next try is turned away at a door", async () => {
    const { hook, say, handOver } = await serve([hoodie()]);
    server.says = () => NOBODY_ANSWERS;
    await handOver();
    server.says = ({ path }) =>
      HAND.test(path) ? refused(403, "legal_acceptance_required") : NOBODY_ANSWERS;
    await handOver();
    expect(say).toHaveBeenLastCalledWith({ look: "red", word: "Error" });
    await handOver();
    const sent = server.sent(HAND);
    expect(sent).toHaveLength(3);
    expect(new Set(keysOf(sent)).size).toBe(1);

    // The first one had arrived after all.
    server.says = ({ path }) =>
      ASKED.test(path) ? answered(state("handed_over")) : NOBODY_ANSWERS;
    await hook.does(passes(2_000));
    expect(hook.now().done).toEqual({ hoodie: "handed_over" });
    await hook.leaves();
  });

  it("goes on to the next player with the answer once nothing waits for this one, and not before", async () => {
    server.says = () => answered({ status: "handed_over" });
    const { hook, say, leave, handOver } = await serve([hoodie(), cap]);
    await handOver();
    const green = { look: "green", word: "operator.desk.done", lines: ["Hoodie"] };
    expect(say).toHaveBeenLastCalledWith(expect.objectContaining(green));
    expect(leave).not.toHaveBeenCalled();

    await hook.does(async () => {
      const item = hook.now().found.items.find(({ id }) => id === "cap");
      if (item !== undefined) await hook.now().handOver(item);
    });
    expect(leave).toHaveBeenCalledWith(expect.objectContaining({ lines: ["Cap"] }));
    expect(say).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("says why the server refused, and looks at the player again", async () => {
    server.says = ({ path }) =>
      HAND.test(path)
        ? refused(409, "not_ready", {}, { ar: "لا", en: "Not yet" })
        : answered(at(hoodie({ ready: false }), cap));
    const { hook, say, handOver } = await serve([hoodie()]);
    await handOver();
    expect(say).toHaveBeenCalledWith({ look: "red", word: "Not yet" });
    expect(server.sent(LOOKUP)).toHaveLength(1);
    expect(hook.now().found.items.map(({ id, ready }) => [id, ready])).toEqual([
      ["hoodie", false],
      ["cap", true],
    ]);
    await hook.leaves();
  });

  it("leaves operator mode with someone who does not work here any more (FR-905)", async () => {
    server.says = () => refused(403, "not_operator");
    const { hook, say, handOver } = await serve([hoodie()]);
    await handOver();
    expect(mode.removed).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
    await hook.leaves();
  });
});

/** No tap is answered. The look-up gives `list`, and the desk's own question what became of the prize. */
const silent = ({ list, status }: Readonly<{ list: object[]; status: string }>) => {
  server.says = ({ path }) => {
    if (HAND.test(path) || CANCEL.test(path)) return NOBODY_ANSWERS;
    return answered(LOOKUP.test(path) ? at(...list) : state(status));
  };
};

describe("a look at the player's prizes again", () => {
  it("says that it failed, not that something was not saved, and keeps the ones it knows", async () => {
    const { hook, say } = await serve([hoodie()]);
    server.says = () => NOBODY_ANSWERS;
    await hook.does(async () => {
      hook.now().pull.pull();
      await passes(0)();
    });
    expect(say).toHaveBeenLastCalledWith({ look: "lost", word: "state.failed" });
    expect(hook.now().found.items.map(({ id }) => id)).toEqual(["hoodie"]);
    await hook.leaves();
  });
});

describe("a tap that got no answer", () => {
  it("is asked after until the desk knows: the prize was handed over, and says so", async () => {
    const waiting = { ...cap, ready: false };
    const { hook, say, leave, handOver } = await serve([hoodie(), waiting]);
    // It was handed over, so the list has it no more; only the answer was lost.
    silent({ list: [waiting], status: "reserved" });
    await handOver();
    expect(say).toHaveBeenLastCalledWith({ look: "lost", word: "crew.notSaved" });
    await hook.does(passes(3_000));
    expect(hook.now().found.items.map(({ id }) => id)).toEqual(["hoodie", "cap"]);
    expect(hook.now().done).toEqual({});

    silent({ list: [waiting], status: "handed_over" });
    await hook.does(passes(2_000));
    const green = { look: "green", word: "operator.desk.done", lines: ["Hoodie"] };
    expect(say).toHaveBeenLastCalledWith(expect.objectContaining(green));
    expect(hook.now().done).toEqual({ hoodie: "handed_over" });
    expect(leave).not.toHaveBeenCalled();
    const [told, questions] = [say.mock.calls.length, server.sent(ASKED).length];
    await hook.does(passes(20_000));
    expect(say).toHaveBeenCalledTimes(told);
    expect(server.sent(ASKED)).toHaveLength(questions);
    await hook.leaves();
  });

  it("leaves the prize open while the server still has it reserved", async () => {
    const { hook, say, handOver } = await serve([hoodie()]);
    silent({ list: [hoodie()], status: "reserved" });
    await handOver();
    await hook.does(passes(6_000));
    expect(hook.now()).toMatchObject({ busy: null, done: {} });
    expect(say).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("tells a prize that was cancelled by it from one that was handed over", async () => {
    const { hook } = await serve([hoodie(), cap]);
    silent({ list: [cap], status: "cancelled" });
    await hook.does(async () => {
      const [item] = hook.now().found.items;
      if (item !== undefined) await hook.now().cancel(item);
    });
    await hook.does(passes(2_000));
    expect(hook.now().done).toEqual({ hoodie: "cancelled" });
    await hook.leaves();
  });

  it("holds the desk only until it knows, and takes nothing back when the tap itself fails later", async () => {
    const { hook, say } = await serve([hoodie(), cap]);
    /** What was sent and has no answer yet, by prize. */
    const waiting = new Map<string, (answer: typeof NOBODY_ANSWERS) => void>();
    server.says = ({ path }) =>
      HAND.test(path)
        ? new Promise((resolve) => waiting.set(path.includes("hoodie") ? "hoodie" : "cap", resolve))
        : answered(state(path.includes("hoodie") ? "handed_over" : "reserved"));
    const taps = (row: number) =>
      hook.does(() => {
        const item = hook.now().found.items[row];
        if (item !== undefined) void hook.now().handOver(item);
      });
    await taps(0);
    expect(hook.now().busy).toBe("hoodie");
    await hook.does(passes(2_000));
    expect(hook.now()).toMatchObject({ busy: null, done: { hoodie: "handed_over" } });
    expect(say).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ look: "green" }));

    await taps(1);
    await hook.does(() => waiting.get("hoodie")?.(NOBODY_ANSWERS));
    // The first one is known by now, and the second one is still on its way.
    expect(say).toHaveBeenCalledOnce();
    expect(hook.now().busy).toBe("cap");
    await hook.leaves();
  });
});

describe("waiting for the player's own tap", () => {
  it("sees by itself that they tapped Collect", async () => {
    const { hook } = await serve([hoodie({ ready: false })]);
    server.says = () => answered(at(hoodie()));
    await hook.does(passes(3_000));
    expect(hook.now().found.items[0]?.ready).toBe(true);
    await hook.does(passes(30_000));
    expect(server.asked).toHaveLength(1);
    await hook.leaves();
  });

  it("does not search for a typed name again and again: finds are counted", async () => {
    const { hook } = await serve([hoodie({ ready: false })], { source: "typed" });
    await hook.does(passes(30_000));
    expect(server.asked).toHaveLength(0);
    await hook.leaves();
  });

  it("asks after an offer until they accept, and says so once (FR-509)", async () => {
    const live = { status: "reserved", offered: true, offerUntil: "2099-01-01T00:00:00Z" };
    const answers = { poll: live as object };
    server.says = ({ path }) =>
      answered(HAND.test(path) ? { status: "offered", offerUntil: live.offerUntil } : answers.poll);
    const desk = { ...DESK, confirm: "desk_offer" };
    const { hook, leave, handOver } = await serve([hoodie({ ready: false })], { desk });
    await handOver();
    expect(hook.now().found.items[0]?.offered).toBe(true);
    await hook.does(passes(4_000));
    expect(leave).not.toHaveBeenCalled();

    answers.poll = { status: "handed_over", offered: false, offerUntil: null };
    await hook.does(passes(2_000));
    expect(leave).toHaveBeenCalledOnce();
    const polls = server.asked.length;
    await hook.does(passes(20_000));
    expect(server.asked).toHaveLength(polls);
    await hook.leaves();
  });
});

describe("giving a reservation up (FR-513)", () => {
  it("closes the row as cancelled, and an unanswered one stays open under its key", async () => {
    const { hook, say } = await serve([hoodie(), cap]);
    const cancel = () =>
      hook.does(async () => {
        const [item] = hook.now().found.items;
        if (item !== undefined) await hook.now().cancel(item);
      });
    server.says = () => NOBODY_ANSWERS;
    await cancel();
    expect(hook.now().done).toEqual({});
    expect(say).toHaveBeenCalledWith({ look: "lost", word: "crew.notSaved" });
    server.says = () => answered({ status: "cancelled" });
    await cancel();
    expect(hook.now().done).toEqual({ hoodie: "cancelled" });
    const [first, second] = keysOf(server.asked);
    expect(second).toBe(first);
    await hook.leaves();
  });

  it("looks at the player again when the server refuses it", async () => {
    const { hook, say } = await serve([hoodie(), cap]);
    server.says = ({ path }) =>
      CANCEL.test(path) ? refused(409, "redemption_closed") : answered(at(cap));
    await hook.does(async () => {
      const [item] = hook.now().found.items;
      if (item !== undefined) await hook.now().cancel(item);
    });
    expect(say).toHaveBeenCalledWith({ look: "red", word: "Error" });
    expect(hook.now().found.items.map(({ id }) => id)).toEqual(["cap"]);
    await hook.leaves();
  });
});
