import { describe, expect, it } from "vitest";
import {
  PLAYER_ACTION_KINDS,
  PLAYER_ACTION_REASONS,
  isActionReason,
  isUsableActionNote,
  playerRecordAnswerSchema,
  playerSearchAnswerSchema,
  tierChangeListSchema,
} from "#src/console-players/console-players";
import { MESSAGES } from "#src/i18n/messages";

const tier = (achievementId: string, which = "bronze") => ({ achievementId, tier: which });

const camel = (code: string): string =>
  code.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());

const RECORD = {
  player: {
    id: "00000000-0000-4000-8000-000000000001",
    username: "layla",
    avatar: "chest",
    frame: "frame-01",
    status: "active",
    createdAt: "2026-11-02T10:00:00Z",
    level: 5,
    xp: 1200,
  },
  contacts: { phone: null, email: null },
  contactChanges: [],
  usernames: [],
  events: [],
  achievements: [],
  flags: [],
  reports: [],
  sessions: 1,
  actions: [],
  legalRequests: [],
};

describe("the console's search for a player", () => {
  const { id, username, avatar, frame, createdAt } = RECORD.player;
  const row = {
    id,
    username,
    avatar,
    frame,
    status: "banned",
    createdAt,
    contacts: RECORD.contacts,
  };

  it("is read by a page that is older than the server, and from a server older than the page", () => {
    const newer = { players: [{ ...row, badge: "x" }], more: true };
    expect(playerSearchAnswerSchema.parse(newer)).toEqual({ players: [row] });
    const { frame: _worn, ...older } = row;
    expect(playerSearchAnswerSchema.parse({ players: [older] })).toEqual({ players: [older] });
  });
});

describe("a player's record in the console", () => {
  it("is read by a page that is older than the server: what it does not know is left out", () => {
    const newer = { ...RECORD, player: { ...RECORD.player, badge: "x" }, wallet: [] };
    expect(playerRecordAnswerSchema.parse(newer)).toEqual(RECORD);
  });

  it("is read from a server that does not say what frame is worn", () => {
    const { frame: _worn, ...player } = RECORD.player;
    expect(playerRecordAnswerSchema.parse({ ...RECORD, player })).toEqual({ ...RECORD, player });
  });

  it("is no record while a part it needs is missing, and an erased account is told apart", () => {
    const { contacts: _masked, ...without } = RECORD;
    expect(playerRecordAnswerSchema.safeParse(without).success).toBe(false);
    const erased = {
      player: { id: RECORD.player.id, status: "deleted", createdAt: "2026", deletedAt: null },
      legalRequests: [],
    };
    expect(playerRecordAnswerSchema.parse(erased)).toEqual(erased);
  });
});

describe("console player action reasons and notes", () => {
  it("accepts each action's own codes only", () => {
    expect(isActionReason("contact_reveal", "legal_request")).toBe(true);
    expect(isActionReason("contact_reveal", "offensive")).toBe(false);
    expect(isActionReason("rename", "offensive")).toBe(true);
    expect(isActionReason("reset_sign_in", "lost_access")).toBe(true);
    expect(isActionReason("reset_sign_in", "")).toBe(false);
    expect(isActionReason("give_back_contact", "compromised")).toBe(true);
    expect(isActionReason("give_back_contact", "locked_out")).toBe(false);
    expect(isActionReason("revoke_tiers", "cheating")).toBe(true);
    expect(isActionReason("revoke_tiers", "terms")).toBe(false);
    expect(isActionReason("restore_tiers", "mistake")).toBe(true);
  });

  it("takes 1 to 15 distinct tiers to revoke or restore", () => {
    expect(tierChangeListSchema.safeParse([tier("quests-done")]).success).toBe(true);
    expect(
      tierChangeListSchema.safeParse(Array.from({ length: 15 }, (_, i) => tier(`a${i}`))).success,
    ).toBe(true);
    for (const bad of [
      [],
      Array.from({ length: 16 }, (_, i) => tier(`a${i}`)),
      [tier("quests-done"), tier("quests-done")],
      [tier("quests-done", "platinum")],
      [tier("Quests")],
      [{ ...tier("quests-done"), extra: 1 }],
    ]) {
      expect(tierChangeListSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("accepts a note of 10 to 300 characters once trimmed, without control or direction characters", () => {
    expect(isUsableActionNote("  ten chars!  ")).toBe(true);
    expect(isUsableActionNote("nine char")).toBe(false);
    expect(isUsableActionNote("x".repeat(300))).toBe(true);
    expect(isUsableActionNote("x".repeat(301))).toBe(false);
    expect(isUsableActionNote(`Ticket 12 ${String.fromCharCode(0x202e)} reversed`)).toBe(false);
    expect(isUsableActionNote(`Ticket 12 ${String.fromCharCode(0)} nul char`)).toBe(false);
    expect(isUsableActionNote("ملاحظة عن طلب الدعم رقم 12")).toBe(true);
  });

  it("has Arabic and English words for every reason code and action kind", () => {
    const names = [
      ...Object.values(PLAYER_ACTION_REASONS)
        .flat()
        .map((code) => `player.reason.${camel(code)}`),
      ...PLAYER_ACTION_KINDS.map((kind) => `player.action.${camel(kind)}`),
    ];
    // The console's newer words are in its own file and begin with `hq.`.
    for (const name of names) {
      const keys = [`console.${name}`, `hq.${name}`];
      expect(
        keys.filter((key) => Object.hasOwn(MESSAGES, key)),
        name,
      ).toHaveLength(1);
    }
  });
});
