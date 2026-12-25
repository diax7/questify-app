import { describe, expect, it } from "vitest";
import {
  domainsOf,
  guestsFirst,
  hasFullName,
  isWelcome,
  namedFor,
  namesEveryone,
  readJoinSetup,
  wrongDomain,
} from "#src/lib/joining.ts";

const SETUP = {
  version: 3,
  fields: [],
  rules: { guestListOnly: false, emailDomains: [], welcomePoints: null },
  names: { display: "username", audience: "staff", locked: false },
  welcomeLocked: false,
  guests: 0,
};

describe("how people join an event", () => {
  it("is read from the server's answer and from nothing else", () => {
    expect(readJoinSetup(SETUP)).toBe(SETUP);
    for (const body of [null, {}, { ...SETUP, fields: null }, { ...SETUP, rules: undefined }]) {
      expect(readJoinSetup(body)).toBeUndefined();
    }
  });

  it("asks for guests before the rule that lets in nobody else, unless that rule is on already", () => {
    const only = { ...SETUP.rules, guestListOnly: true };
    const setups = [SETUP, { ...SETUP, guests: 3 }, { ...SETUP, rules: only }];
    expect(setups.map((setup) => guestsFirst(readJoinSetup(setup)!))).toEqual([true, false, false]);
  });

  it("takes domains one in a line, or apart by commas and spaces, with or without the @", () => {
    expect(domainsOf(" Acme.sa\n\n@acme.com, other.sa،x.sa ")).toEqual([
      "acme.sa",
      "acme.com",
      "other.sa",
      "x.sa",
    ]);
    expect(domainsOf("  ")).toEqual([]);
  });

  it("names the first line that is no domain", () => {
    expect(wrongDomain("")).toBeUndefined();
    expect(wrongDomain("acme.sa\nmail.acme-group.com\nxn--mgberp4a5d4ar.xn--mgberp4a5d4ar")).toBe(
      undefined,
    );
    expect(wrongDomain("acme.sa\nacme")).toBe("acme");
    expect(wrongDomain("sara@acme.sa\nx")).toBe("sara@acme.sa");
    expect(wrongDomain("-acme.sa")).toBe("-acme.sa");
    expect(wrongDomain("acme..sa")).toBe("acme..sa");
  });
});

describe("the welcome bonus", () => {
  it("is a whole number of points, or none", () => {
    const typed = [Number.NaN, 1, 100_000, 0, 2.5, 100_001, Number.NEGATIVE_INFINITY];
    expect(typed.map(isWelcome)).toEqual([true, true, true, false, false, false, false]);
  });
});

describe("how the event names its players", () => {
  it("shows a full name to everyone only when it is chosen for everyone", () => {
    expect(namesEveryone({ display: "both", audience: "everyone" })).toBe(true);
    expect(namesEveryone({ display: "both", audience: "staff" })).toBe(false);
    expect(namesEveryone({ display: "username", audience: "everyone" })).toBe(false);
  });

  it("names a player for the team as it is set, and for other players only when everyone sees it", () => {
    expect(namedFor({ display: "both", audience: "staff" }, "players")).toBe("username");
    expect(namedFor({ display: "both", audience: "staff" }, "staff")).toBe("both");
    expect(namedFor({ display: "full_name", audience: "everyone" }, "players")).toBe("full_name");
    expect(namedFor({ display: "username", audience: "everyone" }, "staff")).toBe("username");
  });

  it("knows whether the event asks for the full name", () => {
    const field = { id: "f1", label: { ar: null, en: null }, required: true, options: null };
    expect(hasFullName([{ ...field, kind: "company" }])).toBe(false);
    expect(hasFullName([{ ...field, kind: "full_name" }])).toBe(true);
  });
});
