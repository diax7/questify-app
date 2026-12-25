import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Station } from "#src/operator/operator-api.ts";

/** How far the server's clock is ahead of this phone's. */
const clock = vi.hoisted(() => ({ aheadMs: 0 }));
vi.mock("#src/operator/OperatorContext.tsx", () => ({
  useOperator: () => ({ event: { timezone: "Asia/Riyadh" }, station: null, stations: clock }),
}));
vi.mock("#src/operator/use-station-today.ts", () => ({ useHalfMinutes: () => 0 }));

const { StationRows } = await import("#src/operator/StationRows.tsx");

const COFFEE: Station = {
  questId: "q1",
  title: { ar: "القهوة", en: "Coffee" },
  points: 50,
  doneToday: 3,
  doneTotal: 9,
  challenge: true,
  opensAt: "2026-12-24T15:00:00.000Z",
  closesAt: "2026-12-24T20:30:00.000Z",
};
/** The one row there is, in words, with its hourglass or without. */
function row(more: Partial<Station> = {}, language: "ar" | "en" = "en") {
  const html = draw(h(StationRows, { stations: [{ ...COFFEE, ...more }] }), { language });
  const [, words = ""] =
    /<i data-icon="hourglass-outline"[^>]*><\/i>(.*?)<\/div>/u.exec(html) ?? [];
  return { hours: words.replaceAll(/<[^>]*>/gu, ""), told: html.includes("hourglass") };
}

// 17:00 in Riyadh, an hour before the station opens.
beforeEach(() => {
  clock.aheadMs = 0;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T14:00:00.000Z") });
});
afterEach(() => void vi.useRealTimers());

describe("a station in the list", () => {
  it("says from when its scans count, on the clock of the hall, and then until when", () => {
    expect(row().hours).toBe("From 18:00");
    expect(row({}, "ar").hours).toBe("من 18:00");
    vi.setSystemTime(new Date("2026-12-24T15:00:00.000Z"));
    expect(row().hours).toBe("Until 23:30");
    expect(row({}, "ar").hours).toBe("حتى 23:30");
    vi.setSystemTime(new Date("2026-12-24T20:30:00.000Z"));
    expect(row().hours).toBe("Ended");
  });

  it("goes by the server's clock, which is the one a scan is judged by", () => {
    clock.aheadMs = 60 * 60_000;
    expect(row().hours).toBe("Until 23:30");
    clock.aheadMs = -60_000;
    vi.setSystemTime(new Date("2026-12-24T15:00:00.000Z"));
    expect(row().hours).toBe("From 18:00");
  });

  it("looks as it always did when it is always open", () => {
    expect(row({ opensAt: null, closesAt: null }).told).toBe(false);
  });
});
