import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ANALYTICS_CACHE_MS, createAnalyticsReader } from "#src/analytics/analytics";
import { fakePool, pgError } from "#test/support/fake-pool";

const TEAM = { staffUserId: randomUUID(), organizerId: randomUUID() };
const EVENT = "event-1";
const panelOf = (joined: number) => ({ joined, categories: [] });

/** A reader over a database whose doors answer what `doors` says, and a clock the test moves. */
function setup(doors: Readonly<{ authorize?: () => unknown; quests: () => unknown }>) {
  let time = 1000;
  const { pool, queries } = fakePool((sql) => ({
    rows: [
      {
        answer: sql.includes("analytics_authorize") ? (doors.authorize?.() ?? "") : doors.quests(),
      },
    ],
  }));
  const reader = createAnalyticsReader({ pool }, () => time);
  return {
    read: (event = EVENT) => reader.read(TEAM, event, "quests"),
    reads: () => queries.filter((sql) => sql.includes("analytics_quests")).length,
    pass: (ms: number) => {
      time += ms;
    },
  };
}

const refused = () => {
  throw pgError({ code: "AN404" });
};

describe("an event's figures, shared by its team", () => {
  it("reads once for everybody who asks within half a minute, and each event by itself", async () => {
    let joined = 0;
    const { read, reads, pass } = setup({ quests: () => panelOf((joined += 1)) });
    expect(await Promise.all([read(), read()])).toEqual([panelOf(1), panelOf(1)]);
    pass(ANALYTICS_CACHE_MS - 1);
    expect(await read()).toEqual(panelOf(1));
    expect(await read("event-2")).toEqual(panelOf(2));
    expect(reads()).toBe(2);
    pass(1);
    expect(await read()).toEqual(panelOf(3));
  });

  it("answers nothing kept to a caller the database refuses", async () => {
    let gone = false;
    const { read, reads } = setup({
      authorize: () => (gone ? refused() : ""),
      quests: () => panelOf(4),
    });
    expect(await read()).toEqual(panelOf(4));
    gone = true;
    expect(await read()).toBeUndefined();
    expect(reads()).toBe(1);
  });

  it("forgets a read that failed at once", async () => {
    let broken = true;
    const { read } = setup({
      quests: () => {
        if (broken) {
          throw pgError({ code: "57014" });
        }
        return panelOf(5);
      },
    });
    await expect(read()).rejects.toMatchObject({ code: "57014" });
    broken = false;
    expect(await read()).toEqual(panelOf(5));
  });

  it("reads for itself when the one whose read is shared lost their place meanwhile", async () => {
    let first = true;
    const { read, reads } = setup({
      quests: () => {
        if (first) {
          first = false;
          return refused();
        }
        return panelOf(6);
      },
    });
    expect(await Promise.all([read(), read()])).toEqual([undefined, panelOf(6)]);
    expect(await read()).toEqual(panelOf(6));
    expect(reads()).toBe(2);
  });
});
