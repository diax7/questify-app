import { describe, expect, it } from "vitest";
import { adminLogQuerySchema, adminLogSchema, type AdminLogEntry } from "@questify/shared";

const ID = "11111111-1111-4111-8111-111111111111";

const entry: AdminLogEntry = {
  id: "41",
  at: "2026-12-24T09:00:00.000Z",
  admin: { id: ID, name: "admin@questify.test" },
  action: "event.suspend",
  target: { type: "event", id: ID },
  organizer: { id: ID, name: "Oasis Events" },
  event: { id: ID, name: { ar: "سوق الليل", en: "Night Market" } },
  reason: "The venue asked for a pause.",
  support: false,
};

describe("the admin log", () => {
  it("reads a page, and drops what a newer server has added", () => {
    const page = { entries: [entry], next: "41" };
    expect(adminLogSchema.parse(page)).toEqual(page);
    expect(
      adminLogSchema.parse({ entries: [{ ...entry, before: { name: "x" } }], next: null }),
    ).toEqual({ entries: [entry], next: null });
  });

  it("takes every filter, alone or together, and none", () => {
    expect(adminLogQuerySchema.parse({})).toEqual({});
    const all = {
      adminId: ID,
      organizerId: ID,
      eventId: ID,
      action: "event.suspend",
      from: "2026-12-01",
      to: "2026-12-24",
      views: "1",
      cursor: "41",
      limit: "50",
    };
    expect(adminLogQuerySchema.parse(all)).toEqual({ ...all, limit: 50 });
    expect(adminLogQuerySchema.parse({ from: "2026-12-24", to: "2026-12-24" })).toEqual({
      from: "2026-12-24",
      to: "2026-12-24",
    });
  });

  it.each([
    ["an id that is not one", { adminId: "me" }],
    ["an action without a dot", { action: "suspend" }],
    ["an action with a space", { action: "event.suspend now" }],
    ["a day that does not exist", { from: "2026-02-30" }],
    ["a first day in the year 0, which the database does not know", { from: "0000-01-01" }],
    ["a last day before Questify", { to: "1999-12-31" }],
    ["an end before the start", { from: "2026-12-24", to: "2026-12-23" }],
    ["a cursor that is not an entry", { cursor: "0" }],
    ["a cursor beyond any entry", { cursor: "1".repeat(19) }],
    ["a page of nothing", { limit: "0" }],
    ["a page that is too long", { limit: "101" }],
    ["a view flag that is not one", { views: "yes" }],
    ["a filter nobody knows", { reason: "x" }],
  ])("refuses %s", (_what, query) => {
    expect(adminLogQuerySchema.safeParse(query).success).toBe(false);
  });
});
