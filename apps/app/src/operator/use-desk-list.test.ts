import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, mode, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

const { useDeskList } = await import("#src/operator/use-desk-list.ts");

const prize = (id: string, ready = false) => ({
  id,
  kind: "item",
  name: { ar: "قبعة", en: "Cap" },
  reservedAt: "2030-01-01T11:00:00Z",
  ready,
  player: { username: `of-${id}`, avatar: "fox", fullName: null },
  active: true,
  hold: null,
});
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);

/** The desk of an event with these prizes; two of them fit on a page. */
async function desk(...ids: string[]) {
  const table = { waits: ids.map((id) => prize(id)) };
  server.says = ({ path }) => {
    const from = Number(/cursor=(\d+)/u.exec(path)?.[1] ?? 0);
    const next = from + 2 < table.waits.length ? String(from + 2) : null;
    return answered({ items: table.waits.slice(from, from + 2), nextCursor: next });
  };
  const hook = await runHook(() => useDeskList(true));
  return { table, hook, shown: () => hook.now().data?.prizes.map(({ id }) => id) };
}

beforeEach(() => {
  holdClock();
  newEvening();
});
afterEach(() => void vi.useRealTimers());

describe("the list on the desk (FR-925)", () => {
  it("is not even asked for by someone who hands over nothing", async () => {
    const hook = await runHook(() => useDeskList(false));
    expect(hook.now().data).toEqual({ prizes: [], more: false });
    expect(server.asked).toHaveLength(0);
    await hook.leaves();
  });

  it("is read again every half minute and on every return, with whoever has come to the desk first", async () => {
    const { table, hook, shown } = await desk("cap", "mug");
    expect(shown()).toEqual(["cap", "mug"]);
    table.waits = [prize("cap"), prize("mug", true)];
    await hook.does(passes(30_000));
    expect(shown()).toEqual(["mug", "cap"]);
    table.waits = [prize("cap")];
    await hook.does(() => screen.away());
    await hook.does(() => screen.back());
    expect(shown()).toEqual(["cap"]);
    await hook.leaves();
  });

  it("stays as long as the person has opened it", async () => {
    const { table, hook, shown } = await desk("cap", "mug", "pin");
    expect(hook.now().data).toMatchObject({ more: true });
    expect(shown()).toEqual(["cap", "mug"]);
    await hook.does(() => hook.now().readMore());
    expect(shown()).toEqual(["cap", "mug", "pin"]);
    expect(hook.now().data).toMatchObject({ more: false });
    table.waits = [...table.waits, prize("hat")];
    await hook.does(passes(30_000));
    expect(shown()).toEqual(["cap", "mug", "pin", "hat"]);
    await hook.leaves();
  });

  it("stays readable without a connection, and is no empty desk where the server knows no list", async () => {
    const { hook, shown } = await desk("cap");
    server.says = () => NOBODY_ANSWERS;
    await hook.does(passes(30_000));
    expect(shown()).toEqual(["cap"]);
    await hook.leaves();
    server.says = () => refused(404, "not_found");
    const older = await runHook(() => useDeskList(true));
    expect(older.now()).toMatchObject({ data: null, failed: true });
    expect(mode.removed).not.toHaveBeenCalled();
    server.says = () => refused(403, "not_operator");
    await older.does(passes(30_000));
    expect(mode.removed).toHaveBeenCalled();
    await older.leaves();
  });
});
