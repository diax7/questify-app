import { describe, expect, it } from "vitest";
import { accountOf, onConsole } from "#src/lib/account.ts";
import type { Membership } from "#src/lib/staff-api.ts";

const membership = (organizerId: string, organizerName: string): Membership => ({
  organizerId,
  organizerName,
  role: "owner",
  eventScope: null,
  suspension: null,
  legalPending: [],
});

const ME = {
  email: "owner@questify.test",
  memberships: [membership("org-1", "Trail House"), membership("org-2", "Night Market")],
};

describe("accountOf", () => {
  it("names the person, their organizers and the one that is open", () => {
    expect(accountOf(ME, { organizerId: "org-2" })).toEqual({
      email: "owner@questify.test",
      organizers: [
        { id: "org-1", name: "Trail House" },
        { id: "org-2", name: "Night Market" },
      ],
      organizerId: "org-2",
      dashboard: "",
    });
    expect(accountOf(ME).organizerId).toBeUndefined();
  });
});

describe("onConsole", () => {
  it("leads to the dashboard's own host once the console has another", () => {
    const webOrigin = "https://questify.test";
    const account = accountOf(ME);
    expect(onConsole(account, { webOrigin, consoleOrigin: undefined }).dashboard).toBe("");
    expect(onConsole(account, { webOrigin, consoleOrigin: "https://console.test" }).dashboard).toBe(
      webOrigin,
    );
  });
});
