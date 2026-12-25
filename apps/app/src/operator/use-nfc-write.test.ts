import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, keysOf, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { Say } from "#src/operator/use-answer.tsx";

vi.hoisted(() => vi.stubGlobal("__DEV__", false));
vi.mock("#src/nfc/native.ts", () => ({
  writeTag: async () => ({ kind: "written", locked: true, uid: "04a1" }),
  stopReading: async () => undefined,
}));

const { useNfcWrite } = await import("#src/operator/use-nfc-write.ts");

const CONFIRM = /quests\/[^/]+\/nfc-tags$/u;
const LANTERN = { id: "lantern", title: { ar: "الفانوس", en: "Lantern" }, tags: 0 };

/** A tag was written and locked, and nobody has said yet that the server knows it. */
async function written() {
  const desk = { confirm: NOBODY_ANSWERS };
  server.says = ({ path }) => {
    if (CONFIRM.test(path)) return desk.confirm;
    if (path.endsWith("/prepare")) return answered({ url: "https://tag.example/1", ticket: "t1" });
    return answered({ quests: [LANTERN], tags: [] });
  };
  const say = vi.fn<Say>();
  const hook = await runHook(() => useNfcWrite(say));
  await hook.does(() => hook.now().write());
  const again = () =>
    hook.does(async () => {
      const { step, confirm } = hook.now();
      if (step.kind === "unconfirmed") await confirm(step.pending);
    });
  return { desk, say, hook, again };
}

beforeEach(newEvening);

describe("a tag that is written and not registered yet (FR-312)", () => {
  it("is sent again under its key until the server has it, also after a no nobody had looked at it for", async () => {
    const { desk, say, hook, again } = await written();
    expect(hook.now().step.kind).toBe("unconfirmed");
    desk.confirm = refused(429, "too_many_requests");
    await again();
    expect(say).toHaveBeenLastCalledWith({ look: "red", word: "Error" });
    expect(hook.now().step.kind).toBe("unconfirmed");

    desk.confirm = answered({ replaced: null });
    await again();
    expect(hook.now().step.kind).toBe("idle");
    const sent = server.sent(CONFIRM);
    expect(sent).toHaveLength(3);
    expect(new Set(keysOf(sent)).size).toBe(1);
    await hook.leaves();
  });

  it("is let go when the server itself says no", async () => {
    const { desk, hook, again } = await written();
    desk.confirm = refused(409, "ticket_used");
    await again();
    expect(hook.now().step.kind).toBe("idle");
    await hook.leaves();
  });
});
