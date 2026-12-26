import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lookAt = vi.hoisted(() => vi.fn());
vi.mock("#src/platform/look-at.ts", () => ({ lookAt }));

const { useTurn } = await import("#src/souk/use-turn.ts");

beforeEach(() => lookAt.mockClear());

describe("a ticket that takes the place of its prize", () => {
  it("has the focus on its name once it lies there, and only once", async () => {
    let landed = false;
    const name = await runHook(() => useTurn(true, landed));
    expect(lookAt).not.toHaveBeenCalled();
    landed = true;
    await name.draws();
    await name.draws();
    expect(lookAt).toHaveBeenCalledTimes(1);
  });

  it("leaves the focus where the sheet puts it when the ticket was simply opened", async () => {
    await runHook(() => useTurn(false, true));
    expect(lookAt).not.toHaveBeenCalled();
  });
});
