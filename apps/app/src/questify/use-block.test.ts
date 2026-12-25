import { alerts, answers } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBlock } from "#src/questify/use-block.ts";

const server = vi.hoisted(() => ({ saves: true, asked: [] as unknown[] }));
vi.mock("#src/questify/blocks-api.ts", () => ({
  setBlocked: async (_session: unknown, username: string, blocked: boolean) => {
    server.asked.push([username, blocked]);
    return server.saves;
  },
}));

const onChange = vi.fn<(blocked: boolean) => void>();
const page = () => runHook(() => useBlock("sara", onChange));

beforeEach(() => {
  alerts.mockClear();
  onChange.mockClear();
  Object.assign(server, { saves: true, asked: [] });
});

describe("blocking a player", () => {
  it("is asked once, and heard of only when the server has saved it", async () => {
    const menu = await page();
    await menu.does(() => menu.now().ask());
    expect(alerts).toHaveBeenCalledExactlyOnceWith(
      "block.action",
      "block.confirm",
      expect.anything(),
    );
    expect(server.asked).toEqual([]);
    await menu.does(() => answers("block.action"));
    expect(server.asked).toEqual([["sara", true]]);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(menu.now().busy).toBe(false);
    await menu.leaves();
  });

  it("is taken back without a question", async () => {
    const menu = await page();
    await menu.does(() => menu.now().undo());
    expect(alerts).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    await menu.leaves();
  });

  it("says so when it was not saved, and nothing changes", async () => {
    server.saves = false;
    const menu = await page();
    await menu.does(() => menu.now().undo());
    expect(alerts).toHaveBeenCalledExactlyOnceWith("block.failed");
    expect(onChange).not.toHaveBeenCalled();
    expect(menu.now().busy).toBe(false);
    await menu.leaves();
  });
});
