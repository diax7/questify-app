import { describe, expect, it } from "vitest";
import { eventCalendar } from "#src/lib/event-calendar.ts";

const event = {
  id: "public-id",
  name: "Riyadh, lights",
  venue: "Wadi; Riyadh",
  startsAt: "2026-12-13T20:00:00+03:00",
  endsAt: "2026-12-13T22:30:00+03:00",
};
const stamp = new Date("2026-12-10T01:02:03Z");

describe("event invitation calendar", () => {
  it("encodes the venue and absolute times without the player's join data", () => {
    const text = eventCalendar(
      { ...event, joinCode: "PRIVATE", email: "guest@example.test" } as typeof event,
      stamp,
    );
    expect(text).toContain("DTSTART:20261213T170000Z\r\nDTEND:20261213T193000Z");
    expect(text).toContain("SUMMARY:Riyadh\\, lights\r\nLOCATION:Wadi\\; Riyadh");
    expect(text).not.toContain("PRIVATE");
    expect(text).not.toContain("guest@example.test");
  });
  it("folds long Arabic and emoji lines by bytes and escapes line breaks inside a title", () => {
    const label = "درب الفوانيس 🌙 ".repeat(10);
    const text = eventCalendar({ ...event, name: label + "\r\nALARM:1" }, stamp);
    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(text.replaceAll("\r\n ", "")).toContain("SUMMARY:" + label + "\\nALARM:1");
    expect(text).not.toContain("\r\nALARM:");
  });
});
