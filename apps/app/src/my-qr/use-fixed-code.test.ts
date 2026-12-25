import { beforeEach, describe, expect, it, vi } from "vitest";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { screen } from "#src/testing/screen.ts";

const world = vi.hoisted(() => ({
  kept: null as string | null,
  answer: {} as unknown,
  keys: [] as (string | undefined)[],
}));
vi.mock("#src/platform/my-qr-store.ts", () => ({
  myQrStore: {
    read: async () => world.kept,
    write: async (token: string) => {
      world.kept = token;
    },
  },
}));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async ({ headers }: { headers?: Record<string, string> }) => {
        if (headers !== undefined) world.keys.push(headers["idempotency-key"]);
        return world.answer;
      },
    },
  },
}));

const { useFixedCode, useReset } = await import("#src/my-qr/use-fixed-code.ts");

/** A code as the server makes it: its kind, whose it is, and what proves it. */
const codeOf = (player: string, proof: number): string =>
  Buffer.from([
    2,
    ...Buffer.from(player.replaceAll("-", ""), "hex"),
    ...Array(20).fill(proof),
  ]).toString("base64url");
const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const LOST = { kind: "network" };

beforeEach(() => {
  screen.shown();
  Object.assign(world, { kept: null, answer: LOST, keys: [] });
});

describe("the player's own code", () => {
  it("is there without a connection once the phone has kept it", async () => {
    world.kept = codeOf(ME, 1);
    const hook = await runHook(() => useFixedCode(ME));
    expect(hook.now().code).toBe(codeOf(ME, 1));
  });

  it("is never the one of the person who used the phone before", async () => {
    world.kept = codeOf(OTHER, 1);
    const hook = await runHook(() => useFixedCode(ME));
    expect(hook.now().code).toBeNull();
  });

  it("comes with the next try, and the phone keeps it", async () => {
    const hook = await runHook(() => useFixedCode(ME));
    expect(hook.now().code).toBeNull();
    world.answer = answered({ token: codeOf(ME, 2) });
    await hook.does(() => hook.now().again());
    expect(hook.now().code).toBe(codeOf(ME, 2));
    expect(world.kept).toBe(codeOf(ME, 2));
  });
});

describe("a new code", () => {
  it("is asked for with one key until an answer is heard, so it changes once", async () => {
    const taken = vi.fn(async () => undefined);
    const hook = await runHook(() => useReset(taken));
    await hook.does(async () => expect(await hook.now().reset()).not.toBeNull());
    world.answer = answered({ token: codeOf(ME, 3) });
    await hook.does(async () => expect(await hook.now().reset()).toBeNull());
    expect(taken).toHaveBeenCalledExactlyOnceWith(codeOf(ME, 3));
    expect(new Set(world.keys).size).toBe(1);
    await hook.does(() => hook.now().reset());
    expect(new Set(world.keys).size).toBe(2);
  });
});
