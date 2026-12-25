import { describe, expect, it } from "vitest";
import { cardAfter, cardOpen } from "#src/auth/after-sign-in.ts";

const EVENT = "9a979d74-a3cb-4b69-9f4b-a3538e4f760f";
const TOKEN = "a".repeat(50);

describe("where a finished sign-in goes back to", () => {
  it("is the card it was opened from", () => {
    expect(cardAfter({ code: "LANTERN", via: "qr", ticket: "t" })).toEqual({
      pathname: "/join/[code]",
      params: { code: "LANTERN", via: "qr" },
    });
    expect(cardAfter({ event: EVENT, ticket: "t" })).toEqual({
      pathname: "/invite/[eventId]",
      params: { eventId: EVENT },
    });
    expect(cardAfter({ invite: TOKEN })).toEqual({
      pathname: "/operator-invite/[token]",
      params: { token: TOKEN },
    });
  });

  it("knows the code of a rehearsal, and takes an unknown way for a typed code", () => {
    expect(cardAfter({ code: "ABCD-2345" })).toEqual({
      pathname: "/join/[code]",
      params: { code: "ABCD-2345", via: "code" },
    });
    expect(cardAfter({ code: "lantern", via: "elsewhere" })).toEqual({
      pathname: "/join/[code]",
      params: { code: "LANTERN", via: "code" },
    });
  });

  it("is no card for a sign-in that was opened by itself, or with anything else", () => {
    for (const params of [
      {},
      { ticket: "t" },
      { code: "../event" },
      { code: ["LANTERN", "OTHER"] },
      { event: "not-an-event" },
      { event: `${EVENT}/../x` },
      { invite: "short" },
    ])
      expect(cardAfter(params), JSON.stringify(params)).toBeNull();
  });
});

const back = (segments: readonly string[], params: Readonly<Record<string, unknown>>) =>
  cardAfter(cardOpen(segments, params));

describe("the card that new terms come in front of", () => {
  it("opens after them", () => {
    expect(back(["join", "[code]"], { code: "LANTERN", via: "qr" })).toEqual({
      pathname: "/join/[code]",
      params: { code: "LANTERN", via: "qr" },
    });
    expect(back(["invite", "[eventId]"], { eventId: EVENT })).toEqual({
      pathname: "/invite/[eventId]",
      params: { eventId: EVENT },
    });
    expect(back(["operator-invite", "[token]"], { token: TOKEN })).toEqual({
      pathname: "/operator-invite/[token]",
      params: { token: TOKEN },
    });
  });

  it("is none for any other page, whatever its address holds", () => {
    expect(cardOpen(["(questify)", "home"], {})).toEqual({});
    expect(cardOpen(["event", "[eventId]"], { eventId: EVENT, code: "LANTERN" })).toEqual({});
    expect(cardOpen([], { code: "LANTERN" })).toEqual({});
    expect(cardOpen(["join", "[code]"], { code: ["LANTERN", "OTHER"] })).toEqual({});
  });
});
