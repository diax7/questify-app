import { describe, expect, it } from "vitest";
import { isReadOnly, saysMovedOn } from "#src/lib/read-only.ts";
import type { Membership } from "#src/lib/staff-api.ts";

const OWNER: Membership = {
  organizerId: "org-1",
  organizerName: "Walk Market",
  role: "owner",
  eventScope: null,
  suspension: null,
  legalPending: [],
};
const SUSPENDED = { reason: "Late papers", since: "2026-12-01T08:00:00.000Z" };
const EVENT = { id: "event-1", suspension: null };

const support = (kind: "view" | "edit"): Membership => ({
  ...OWNER,
  role: "editor",
  support: [{ grantId: "g-1", eventId: "event-1", expiresAt: "2026-12-01T09:00:00.000Z", kind }],
});

describe("isReadOnly", () => {
  it("leaves a team its changes", () => {
    expect(isReadOnly(OWNER)).toBe(false);
    expect(isReadOnly(OWNER, EVENT)).toBe(false);
  });

  it("shuts a suspended event, and every event of a suspended organizer", () => {
    expect(isReadOnly(OWNER, { ...EVENT, suspension: SUSPENDED })).toBe(true);
    expect(isReadOnly({ ...OWNER, suspension: SUSPENDED }, EVENT)).toBe(true);
    expect(isReadOnly({ ...OWNER, suspension: SUSPENDED })).toBe(true);
  });

  it("waits for the owner to accept the organizer's documents", () => {
    const pending: Membership = {
      ...OWNER,
      legalPending: [{ document: "organizer_terms", version: "2" }],
    };
    expect(isReadOnly(pending, EVENT)).toBe(true);
  });

  it("lets support work on what is suspended, unless it came only to look at this event", () => {
    const shut = { ...EVENT, suspension: SUSPENDED };
    expect(isReadOnly({ ...support("edit"), suspension: SUSPENDED }, shut)).toBe(false);
    expect(isReadOnly(support("view"), EVENT)).toBe(true);
    expect(isReadOnly(support("view"))).toBe(true);
    expect(isReadOnly(support("view"), { id: "event-2", suspension: null })).toBe(false);
  });
});

describe("saysMovedOn", () => {
  it("knows the refusals of a page that did not know yet", () => {
    expect(["event_suspended", "organizer_suspended", "support_view_only"].every(saysMovedOn)).toBe(
      true,
    );
    expect(saysMovedOn("organizer_acceptance_required")).toBe(true);
    // The event started a moment ago, and the page still says it will.
    expect(saysMovedOn("confirm_required")).toBe(true);
    expect(saysMovedOn("not_found")).toBe(false);
    expect(saysMovedOn(undefined)).toBe(false);
  });
});
