import { describe, expect, it } from "vitest";
import { createKeys } from "#src/operator/keys.ts";
import { PENDING_MS } from "#src/operator/station-flow.ts";

function keys(clock = { now: 0 }) {
  let made = 0;
  return createKeys(
    () => `k${(made += 1)}`,
    () => clock.now,
  );
}

describe("createKeys", () => {
  it("asks again under the same key while there is no answer", () => {
    const kept = keys();
    expect(kept.of("hand:1")).toBe("k1");
    kept.answered("hand:1", { kind: "network" });
    expect(kept.of("hand:1")).toBe("k1");
  });

  it("makes a new one after an answer of any kind, and for anything else that is asked", () => {
    const kept = keys();
    kept.of("hand:1");
    expect(kept.of("cancel:1")).toBe("k2");
    kept.answered("hand:1", { kind: "refused" });
    expect(kept.of("hand:1")).toBe("k3");
    expect(kept.of("cancel:1")).toBe("k2");
  });

  it("keeps it after an answer that says nothing of what was asked", () => {
    const kept = keys();
    kept.of("hand:1");
    kept.answered("hand:1", { kind: "refused", open: true });
    expect(kept.of("hand:1")).toBe("k1");
    kept.answered("hand:1", { kind: "signed_out" });
    expect(kept.of("hand:1")).toBe("k1");
  });

  it("takes the same wish much later for a new one", () => {
    const clock = { now: 0 };
    const kept = keys(clock);
    kept.of("award:sara");
    clock.now = PENDING_MS - 1;
    expect(kept.of("award:sara")).toBe("k1");
    clock.now += PENDING_MS;
    expect(kept.of("award:sara")).toBe("k2");
  });
});
