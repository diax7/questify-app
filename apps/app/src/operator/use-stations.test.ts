import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { mode, newEvening, server } from "#src/testing/operator.ts";
import { answered } from "#src/testing/answers.ts";
import { screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { PickedStation } from "#src/operator/kept-shift.ts";

const { useStations } = await import("#src/operator/use-stations.ts");

const at = (questId: string): PickedStation => ({ questId, title: { ar: null, en: questId } });
const row = (questId: string) => ({ ...at(questId), points: 10, doneToday: 0, doneTotal: 0 });

/** An operator with the stations that are open, and the one this phone kept from the last time. */
async function shift(open: readonly string[], kept: PickedStation | null = null) {
  const evening = { open };
  server.says = () => answered({ stations: evening.open.map(row) });
  const hook = await runHook(() => {
    const [station, pickStation] = useState(kept);
    const picker = { station, pickStation, removed: mode.removed };
    return { station, pickStation, stations: useStations("event", true, picker) };
  });
  return {
    hook,
    /** The owner opens and closes stations while the phone is in a pocket. */
    becomes: async (...now: string[]) => {
      await hook.does(() => screen.away());
      evening.open = now;
      await hook.does(() => screen.back());
    },
    standsAt: () => hook.now().station?.questId ?? null,
  };
}

beforeEach(newEvening);

describe("the station an operator stands at (FR-921, FR-923)", () => {
  it("is the only one there is without a tap, and theirs to pick among several", async () => {
    const one = await shift(["coffee"]);
    expect(one.standsAt()).toBe("coffee");
    await one.hook.leaves();
    const two = await shift(["coffee", "tea"]);
    expect(two.standsAt()).toBeNull();
    await two.hook.leaves();
  });

  it("is never another one by itself: when it is gone, the next is picked by hand, however few are left", async () => {
    const { hook, becomes, standsAt } = await shift(["coffee", "tea"], at("tea"));
    expect(standsAt()).toBe("tea");
    await becomes("coffee");
    expect(standsAt()).toBeNull();
    await becomes("coffee");
    expect(standsAt()).toBeNull();
    await hook.does(() => hook.now().pickStation(at("coffee")));
    await becomes("coffee", "tea");
    expect(standsAt()).toBe("coffee");
    await hook.leaves();
  });

  it("does not come back by itself either, for whoever kept it on this phone", async () => {
    const { hook, standsAt } = await shift(["coffee"], at("tea"));
    expect(standsAt()).toBeNull();
    await hook.leaves();
  });
});
