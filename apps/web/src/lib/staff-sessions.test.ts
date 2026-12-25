import { describe, expect, it } from "vitest";
import { deviceIcon, deviceIn, readStaffSessions } from "#src/lib/staff-sessions.ts";

const session = (id: string, lastSeenAt: string, current = false) => ({
  id,
  createdAt: "2026-12-20T08:00:00.000Z",
  lastSeenAt,
  userAgent: null,
  ip: "192.0.2.7",
  current,
});

describe("the browsers signed in to an account", () => {
  it("come with this one first, then the one used last", () => {
    const sessions = readStaffSessions({
      sessions: [
        session("old", "2026-12-21T08:00:00.000Z"),
        session("new", "2026-12-24T08:00:00.000Z"),
        session("here", "2026-12-23T08:00:00.000Z", true),
      ],
    });
    expect(sessions?.map(({ id }) => id)).toEqual(["here", "new", "old"]);
  });

  it("leave out what cannot be read, and are nothing at all for another answer", () => {
    expect(readStaffSessions({ sessions: [{ id: "a" }, null] })).toEqual([]);
    expect(readStaffSessions({ sessions: "many" })).toBeUndefined();
    expect(readStaffSessions(undefined)).toBeUndefined();
  });

  it("are a phone or a larger screen", () => {
    expect(deviceIcon("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)")).toBe("phone");
    expect(deviceIcon("Mozilla/5.0 (Linux; Android 15; Pixel 9)")).toBe("phone");
    expect(deviceIcon("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("screen");
    expect(deviceIcon(null)).toBe("screen");
  });

  it("are named in the order each language is read", () => {
    const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.5 Safari/605.1.15";
    expect(deviceIn(safari, "en")).toBe("Safari on macOS");
    expect(deviceIn(safari, "ar")).toBe("\u200FSafari على macOS");
    expect(deviceIn(null, "en")).toBe("Unknown device");
  });
});
