import type { ReportDetail, ReportEntry } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  dueText,
  inLanguage,
  outcomesFor,
  queuePath,
  readDetail,
  readFlags,
  readQueue,
  resolvePath,
  saysTheSame,
  snapshotLabel,
  targetPage,
} from "#src/lib/console-reports.ts";

const ID = "6f1f8a3e-58f4-4b55-9f0c-3a3a8c6f2f10";

describe("console reports helpers (T-705b)", () => {
  it("builds the queue, target and resolve paths", () => {
    expect(queuePath("")).toBe("/v1/admin/reports");
    expect(queuePath("quest")).toBe("/v1/admin/reports?kind=quest");
    expect(resolvePath("username", ID)).toBe(`/v1/admin/reports/username/${ID}/resolve`);
    expect(targetPage("ar", "reward", ID)).toBe(`/ar/console/reports/reward/${ID}`);
  });

  it("says how long there is to answer, or by how much that is over: in minutes, from two hours on in hours", () => {
    const now = Date.parse("2026-12-24T12:00:00Z");
    expect(dueText("2026-12-24T12:35:00Z", now, "en")).toEqual({
      late: false,
      text: "Due in 35 min",
    });
    expect(dueText("2026-12-24T15:10:00Z", now, "en")).toEqual({ late: false, text: "Due in 3 h" });
    expect(dueText("2026-12-24T07:00:00Z", now, "en")).toEqual({
      late: true,
      text: "Overdue by 5 h",
    });
    expect(dueText("2026-12-24T07:00:00Z", now, "ar").late).toBe(true);
  });

  it("labels a snapshot in the reader's language, the other one, or as a username", () => {
    expect(snapshotLabel({ title: { ar: "مهمة", en: "Quest" } }, "ar")).toBe("مهمة");
    expect(snapshotLabel({ title: { en: "Quest" } }, "ar")).toBe("Quest");
    expect(snapshotLabel({ username: "rude_name" }, "en")).toBe("@rude_name");
    expect(snapshotLabel(null, "en")).toBe("");
    expect(inLanguage(undefined, "en")).toBe("");
  });

  it("closes with what was done, once it was done, and can always dismiss", () => {
    const report = { status: "open", snapshot: { username: "rude_name" } } as ReportEntry;
    const nothing = { current: null, event: null, hold: null, player: null, reports: [] };
    const event = { id: ID, name: { en: "Trail" }, organizer: "Najd", suspended: false };
    expect(outcomesFor({ ...nothing, kind: "quest" })).toEqual(["dismissed"]);
    expect(outcomesFor({ ...nothing, kind: "sponsor", event })).toEqual(["dismissed"]);
    expect(
      outcomesFor({ ...nothing, kind: "sponsor", event: { ...event, suspended: true } }),
    ).toEqual(["event_suspended", "dismissed"]);
    const player: ReportDetail["player"] = { id: ID, status: "active" };
    const named = { ...nothing, kind: "username" as const, player, reports: [report] };
    expect(outcomesFor({ ...named, current: { username: "Rude_Name" } })).toEqual(["dismissed"]);
    expect(outcomesFor({ ...named, current: { username: "kind_name" } })).toEqual([
      "username_changed",
      "dismissed",
    ]);
    expect(
      outcomesFor({
        ...named,
        current: { username: "rude_name" },
        player: { id: ID, status: "banned" },
      }),
    ).toEqual(["player_banned", "dismissed"]);
  });

  it("knows a target that was not changed since it was reported", () => {
    const quest = { title: { en: "Quest" }, text: { en: "Go" } };
    expect(saysTheSame(quest, { title: { en: "Quest" }, text: { en: "Go" } })).toBe(true);
    expect(saysTheSame(quest, { title: { en: "Quest" }, text: { en: "Went" } })).toBe(false);
    expect(saysTheSame(null, quest)).toBe(false);
  });

  it("reads only the expected shapes", () => {
    expect(readQueue({ targets: [], total: 0, urgentTotal: 0 })).toEqual({
      targets: [],
      total: 0,
      urgentTotal: 0,
    });
    expect(readQueue({ targets: "x" })).toBeUndefined();
    expect(readFlags({ events: [], total: 2 })).toEqual({ events: [], total: 2 });
    expect(readFlags(null)).toBeUndefined();
    expect(readDetail({})).toBeUndefined();
    const detail = {
      kind: "quest",
      targetId: ID,
      current: null,
      player: null,
      event: null,
      hold: null,
      reports: [],
    };
    expect(readDetail(detail)).toEqual(detail);
  });
});
