import { describe, expect, it } from "vitest";
import type { EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import { eventChoices, inviteBody, inviteProblems, readTeam, scopeWords } from "#src/lib/team.ts";

const event = (id: string, en: string, ar: string | null = null): EventView =>
  ({ id, joinCode: `CODE${id}`, name: { ar, en } }) as unknown as EventView;

const EVENTS = [
  event("1", "Kites Day", "يوم الطائرات"),
  event("2", "Rose Walk"),
  event("3", "Night Market"),
];

const member = (staffUserId: string, role: string, eventScope: unknown = null) => ({
  staffUserId,
  email: `${staffUserId}@riyadh.test`,
  role,
  eventScope,
});

describe("the team as the API lists it", () => {
  it("has its owner first, then the editors as they came, then who has not accepted yet", () => {
    const team = readTeam({
      members: [member("a", "editor"), member("b", "owner"), member("c", "editor", ["1"])],
      invites: [
        { ...member("x", "editor"), id: "i1", email: "new@riyadh.test", expiresAt: "2026-12-31" },
      ],
    });
    expect(team?.members.map(({ id }) => id)).toEqual(["b", "a", "c"]);
    expect(team?.members[2]?.eventScope).toEqual(["1"]);
    expect(team?.invites).toEqual([
      {
        id: "i1",
        email: "new@riyadh.test",
        role: "editor",
        eventScope: null,
        expiresAt: "2026-12-31",
      },
    ]);
  });

  it("leaves out a line it cannot read, and is nothing at all without its two lists", () => {
    expect(readTeam({ members: [member("a", "viewer"), 7], invites: [] })?.members).toEqual([]);
    expect(readTeam({ members: [] })).toBeUndefined();
    expect(readTeam(null)).toBeUndefined();
  });

  it("does not take an editor of chosen events for one of all events", () => {
    const team = readTeam({ members: [member("a", "editor", [])], invites: [] });
    expect(team?.members[0]?.eventScope).toEqual([]);
  });
});

const words = (scope: readonly string[] | null, language: "ar" | "en" = "en") =>
  scopeWords(scope, EVENTS, language, translatorFor(language));

describe("the events somebody may open, in words", () => {
  it("are all of them, one or two by name, or their number", () => {
    expect(words(null)).toBe("All events");
    expect(words(["2"])).toBe("Rose Walk");
    expect(words(["1", "3"])).toBe("Kites Day, Night Market");
    expect(words(["1", "3"], "ar")).toBe("يوم الطائرات، Night Market");
    expect(words(["1", "2", "3"])).toBe("Events: 3");
  });

  it("stay unnamed where the reader does not see them, or none is left", () => {
    expect(words(["9"])).toBe("Chosen events");
  });
});

describe("the events to choose from", () => {
  it("say their join code only where two have the same name", () => {
    const labels = eventChoices([...EVENTS, event("4", "Rose Walk")], "en").map(
      ({ label }) => label,
    );
    expect(labels).toEqual(["Kites Day", "Rose Walk (CODE2)", "Night Market", "Rose Walk (CODE4)"]);
  });
});

const sent = (scope: readonly string[] | null) =>
  inviteBody({ email: " sara@riyadh.test ", scope }, EVENTS, "ar");

describe("an invite", () => {
  it("needs an address, and an event when only some are chosen", () => {
    expect(inviteProblems({ email: "sara@riyadh.test", scope: null }, EVENTS)).toEqual([]);
    expect(inviteProblems({ email: "sara", scope: null }, EVENTS)).toEqual(["email"]);
    expect(inviteProblems({ email: "", scope: [] }, EVENTS)).toEqual(["email", "scope"]);
    expect(inviteProblems({ email: "sara@riyadh.test", scope: ["9"] }, EVENTS)).toEqual(["scope"]);
  });

  it("never turns an empty choice into all events: only `null` leaves the events out", () => {
    expect(sent(null)).toEqual({ email: "sara@riyadh.test", lang: "ar" });
    expect(sent(["2", "9"])).toEqual({
      email: "sara@riyadh.test",
      lang: "ar",
      eventScope: ["2"],
    });
    expect(sent([])).toEqual({ email: "sara@riyadh.test", lang: "ar", eventScope: [] });
  });
});
