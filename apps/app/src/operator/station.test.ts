import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  hoursNow,
  inviteTokenOf,
  isPlayerCode,
  pendingInviteOf,
  playerOfCode,
  stationResult,
} from "#src/operator/station.ts";

const TOKEN = "A".repeat(49) + "Q";

describe("inviteTokenOf", () => {
  it("reads the dashboard's invite address and the web page's app link", () => {
    expect(inviteTokenOf(`https://questify.nafes.com/ar/op#${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenOf(` https://staging.example/en/op#${TOKEN} `)).toBe(TOKEN);
    expect(inviteTokenOf(`questify://operator-invite/${TOKEN}`)).toBe(TOKEN);
  });

  it.each([
    ["a quest code", `https://questify.nafes.com/q/${TOKEN}`],
    ["plain http", `http://questify.nafes.com/ar/op#${TOKEN}`],
    ["another language", `https://questify.nafes.com/fr/op#${TOKEN}`],
    ["a short token", "https://questify.nafes.com/ar/op#abc"],
    ["a bare token", TOKEN],
    ["no token", "https://questify.nafes.com/ar/op"],
  ])("refuses %s", (_name, text) => {
    expect(inviteTokenOf(text)).toBeNull();
  });
});

describe("hoursNow", () => {
  const opensAt = "2026-12-24T15:00:00.000Z";
  const closesAt = "2026-12-24T20:30:00.000Z";
  const [opens, closes] = [Date.parse(opensAt), Date.parse(closesAt)] as const;

  it("says from when a station counts, then until when, and then that it is over", () => {
    const hours = { opensAt, closesAt };
    expect(hoursNow(hours, opens - 1)).toEqual({ key: "crew.from", at: opensAt });
    expect(hoursNow(hours, opens)).toEqual({ key: "town.until", at: closesAt });
    expect(hoursNow(hours, closes - 1)).toEqual({ key: "town.until", at: closesAt });
    expect(hoursNow(hours, closes)).toEqual({ key: "town.ended" });
  });

  it("says nothing of a station that is always open, or that opened and never closes", () => {
    expect(hoursNow({ opensAt: null, closesAt: null }, opens)).toBeNull();
    expect(hoursNow({ opensAt, closesAt: null }, closes)).toBeNull();
  });
});

describe("isPlayerCode", () => {
  it("takes a bare 50-character token only", () => {
    expect(isPlayerCode(` ${TOKEN} `)).toBe(true);
    expect(isPlayerCode(`https://questify.nafes.com/q/${TOKEN}`)).toBe(false);
    expect(isPlayerCode("short")).toBe(false);
  });
});

describe("stationResult", () => {
  const player = { username: "noura", avatar: "falcon", fullName: null };

  it("keeps the full name of the player scanned when the event shows it to the staff (T-615)", () => {
    const named = { ...player, fullName: "Noura Saleh" };
    expect(stationResult({ result: "already_completed", player: named })).toEqual({
      color: "orange",
      player: named,
    });
    expect(
      stationResult({ result: "already_completed", player: { username: "n", avatar: "f" } }),
    ).toMatchObject({ player: { username: "n", fullName: null } });
  });

  it("shows a replay that paid nothing as orange, never a green +0", () => {
    expect(stationResult({ result: "completed", points: 0, replayed: true, player })).toEqual({
      color: "orange",
      player,
    });
    expect(
      stationResult({ result: "completed", points: 0, replayed: false, player }),
    ).toMatchObject({ color: "green", points: 0 });
    expect(
      stationResult({ result: "completed", points: 25, replayed: true, player }),
    ).toMatchObject({ color: "green", points: 25 });
  });

  it("shows green with the points, orange for a repeat, red with words for each reason", () => {
    expect(stationResult({ result: "completed", points: 25, player, occurrence: 1 })).toEqual({
      color: "green",
      points: 25,
      player,
      bonusPoints: null,
    });
    expect(stationResult({ result: "already_completed", player })).toEqual({
      color: "orange",
      player,
    });
    expect(stationResult({ result: "refused", reason: "not_in_event", player: null })).toEqual({
      color: "red",
      reason: "operator.red.notInEvent",
      player: null,
    });
  });

  it("names every red reason in both languages, and a new one in the general words", () => {
    for (const reason of [
      "invalid_code",
      "old_code",
      "not_in_event",
      "enrollment_inactive",
      "quest_not_open",
      "quest_not_found",
      "ability_off",
      "outside_station",
      "self_scan",
      "operator_not_playing",
      "wrong_method",
      "going_live",
      "something_new",
    ]) {
      const result = stationResult({ result: "refused", reason, player: null });
      // Read through the shape, not the union of every message: the full union is too large for the compiler.
      const messages: Readonly<Record<string, Readonly<{ ar: string; en: string }>>> = MESSAGES;
      const message = result?.color === "red" ? messages[result.reason] : undefined;
      expect(message, reason).toBeDefined();
    }
  });

  it("reads nothing it does not understand", () => {
    expect(stationResult(null)).toBeUndefined();
    expect(stationResult({ result: "completed" })).toBeUndefined();
    expect(stationResult({ result: "maybe" })).toBeUndefined();
    expect(stationResult({ result: "orange", player: { username: 3 } })).toBeUndefined();
    expect(stationResult({ result: "already_completed", player: { username: 3 } })).toEqual({
      color: "orange",
      player: null,
    });
  });
});

describe("pendingInviteOf", () => {
  it("carries a token-shaped invite through sign-in and drops anything else", () => {
    expect(pendingInviteOf({ invite: TOKEN })).toBe(TOKEN);
    expect(pendingInviteOf({ invite: "short" })).toBeUndefined();
    expect(pendingInviteOf({ invite: [TOKEN] })).toBeUndefined();
    expect(pendingInviteOf({})).toBeUndefined();
  });
});

describe("playerOfCode", () => {
  const PLAYER = "5b1f0c2e-3b4d-4e5f-8a6b-7c8d9e0f1a2b";
  const codeOf = (format: number) =>
    Buffer.concat([
      Buffer.from([format]),
      Buffer.from(PLAYER.replaceAll("-", ""), "hex"),
      Buffer.from([0, 0, 0, 1]),
      Buffer.alloc(16, 7),
    ]).toString("base64url");

  it("reads the player a My QR names, and nothing from other codes", () => {
    expect(playerOfCode(codeOf(0x02))).toBe(PLAYER);
    expect(playerOfCode(codeOf(0x01))).toBeNull();
    expect(playerOfCode("short")).toBeNull();
  });
});
