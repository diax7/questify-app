import { describe, expect, it } from "vitest";
import {
  devicesOf,
  isSilent,
  isWholeCode,
  pairingCode,
  previewOf,
  questsFor,
  refusedCode,
  statusOf,
  takesQuest,
  type DeviceLine,
} from "#src/lib/devices.ts";
import type { CategoryView } from "#src/lib/quests.ts";

const LINE = {
  id: "d1",
  kind: "station",
  label: "Hall B TV",
  questId: "q1",
  quest: { ar: null, en: "Hall B" },
  client: "Chrome on Android",
  pairedBy: { type: "staff", name: "owner@najd.sa" },
  pairedAt: "2026-10-24T10:00:00.000Z",
  lastSeenAt: "2026-10-24T10:05:00.000Z",
  activated: true,
  status: "active",
  paused: false,
  revokedAt: null,
};

const quest = (id: string, type: string, verification: string[]) => ({
  id,
  type,
  verification,
  title: { ar: null, en: id },
});

describe("a device that has gone quiet", () => {
  const seen = Date.parse(LINE.lastSeenAt);
  const line = { status: "active", lastSeenAt: LINE.lastSeenAt } as const;
  it("is one that is paired and was not heard from for five minutes", () => {
    expect(isSilent(line, seen + 4 * 60_000)).toBe(false);
    expect(isSilent(line, seen + 5 * 60_000)).toBe(true);
  });

  it("is never one that was unpaired or whose event is over", () => {
    expect(isSilent({ ...line, status: "revoked" }, seen + 60 * 60_000)).toBe(false);
    expect(isSilent({ ...line, status: "ended" }, seen + 60 * 60_000)).toBe(false);
  });
});

describe("the Devices page's list (T-309)", () => {
  it("reads every line, and refuses a list with one it cannot read", () => {
    expect(devicesOf({ devices: [LINE] })).toEqual([
      {
        id: "d1",
        kind: "station",
        label: "Hall B TV",
        questId: "q1",
        quest: { ar: null, en: "Hall B" },
        client: "Chrome on Android",
        pairedBy: { type: "staff", name: "owner@najd.sa" },
        pairedAt: LINE.pairedAt,
        lastSeenAt: LINE.lastSeenAt,
        activated: true,
        status: "active",
        paused: false,
        scans: null,
      },
    ]);
    expect(devicesOf({ devices: [{ ...LINE, kind: "kiosk", scans: 7 }] })?.[0]?.scans).toBe(7);
    expect(devicesOf({ devices: [{ ...LINE, quest: null, pairedBy: null }] })?.[0]).toMatchObject({
      quest: null,
      pairedBy: null,
    });
    expect(devicesOf({ devices: [{ ...LINE, kind: "phone" }] })).toBeUndefined();
    expect(devicesOf({ devices: [{ ...LINE, status: "gone" }] })).toBeUndefined();
    expect(devicesOf({})).toBeUndefined();
  });

  it("names a line's state: revoked, ended, waiting, paused or active", () => {
    const line = devicesOf({ devices: [LINE] })?.[0] as DeviceLine;
    expect(statusOf(line)).toBe("active");
    expect(statusOf({ ...line, paused: true })).toBe("paused");
    expect(statusOf({ ...line, activated: false, paused: true })).toBe("waiting");
    expect(statusOf({ ...line, status: "ended" })).toBe("ended");
    expect(statusOf({ ...line, status: "revoked", paused: true })).toBe("revoked");
  });

  it("offers a station and a kiosk only the scan quests with their way of scanning (T-309b)", () => {
    const categories = [
      {
        quests: [
          quest("a", "scan_qr", ["screen_qr"]),
          quest("b", "scan_qr", ["quest_qr"]),
          quest("c", "location", ["screen_qr", "kiosk"]),
        ],
      },
      { quests: [quest("d", "scan_qr", ["my_qr", "screen_qr", "kiosk"])] },
    ] as unknown as CategoryView[];
    expect(questsFor("station", categories).map(({ id }) => id)).toEqual(["a", "d"]);
    expect(questsFor("kiosk", categories)).toEqual([{ id: "d", title: { ar: null, en: "d" } }]);
  });

  it("pairs a big screen for the whole event, not for a quest", () => {
    const categories = [
      { quests: [quest("a", "scan_qr", ["screen_qr"])] },
    ] as unknown as CategoryView[];
    expect(["station", "kiosk", "screen"].map((kind) => takesQuest(kind as "station"))).toEqual([
      true,
      true,
      false,
    ]);
    expect(questsFor("screen", categories)).toEqual([]);
  });
});

describe("a pairing code (T-309, ADR-239)", () => {
  it("reads it however it was typed", () => {
    expect(pairingCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(pairingCode(" ABCD EFGH ")).toBe("ABCDEFGH");
    expect(pairingCode("ab\u2013cd\u2014ef\u2011gh")).toBe("ABCDEFGH");
    expect(pairingCode("ab\u0662\u0663\u200a-efgh")).toBe("AB23EFGH");
  });

  it("knows a whole one: eight letters and digits", () => {
    expect(isWholeCode("ABCD2345")).toBe(true);
    for (const code of ["", "ABCD234", "ABCD23456", "ABCD234!", "abcd2345", "ABCD234\u0635"]) {
      expect(isWholeCode(code)).toBe(false);
    }
  });

  it("reads what the screen said it is, and nothing out of another answer", () => {
    expect(previewOf({ kind: "kiosk", client: "Chrome on Android" }, "ABCD2345")).toEqual({
      code: "ABCD2345",
      kind: "kiosk",
      client: "Chrome on Android",
    });
    expect(previewOf({ kind: "screen" }, "ABCD2345")?.client).toBe("");
    for (const body of [undefined, null, {}, { kind: "phone" }, { client: "Chrome" }]) {
      expect(previewOf(body, "ABCD2345")).toBeUndefined();
    }
  });

  it("tells a refusal of the code from one of anything else", () => {
    expect(refusedCode({ code: "unknown_code" })).toBe(true);
    expect(refusedCode({ code: "wrong_kind" })).toBe(true);
    for (const body of [{ code: "not_kiosk" }, { code: "limit_reached" }, {}, undefined]) {
      expect(refusedCode(body)).toBe(false);
    }
  });
});
