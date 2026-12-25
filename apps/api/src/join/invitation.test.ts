import { eventInvitationSchema, readEventInvitation } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { invitationOf, type CardJson } from "#src/join/invitation";

const card = (fields: Partial<CardJson> = {}): CardJson => ({
  rules: {
    rankPrizes: true,
    prizes: [
      { rankFrom: 1, rankTo: 1, kind: "item", nameAr: "سماعات", nameEn: "Headphones" },
      { rankFrom: 2, rankTo: 3, kind: "experience", nameAr: null, nameEn: "A tour" },
      { rankFrom: 4, rankTo: 4, kind: "item", nameAr: "قبعة", nameEn: null },
    ],
    organizer: "Najd Events",
    endsAt: "2026-12-30T18:00:00+00:00",
    timezone: "Asia/Riyadh",
    claimUntil: null,
    rulesAr: null,
    rulesEn: null,
  },
  quests: { count: 3, points: 90, kinds: ["quiz", "scan_qr"] },
  rewards: [{ id: "r1", name: { ar: "كوب", en: "Mug" }, price: 40, section: "merch", image: true }],
  sponsors: [{ id: "s1", name: { ar: "راعٍ", en: "Sponsor" }, tier: "gold", logo: false }],
  branding: { accent: "lagoon", banner: "0123456789ab", logo: true },
  currency: { icon: "gem" },
  ...fields,
});

describe("the public card's parts (ADR-854)", () => {
  it("gives the prizes, both names of each, and the rest as the shared shape says", () => {
    const parts = invitationOf(card());
    expect(eventInvitationSchema.parse(parts)).toEqual(parts);
    expect(parts).toEqual({
      organizer: { name: "Najd Events" },
      prizes: [
        { rankFrom: 1, rankTo: 1, kind: "item", name: { ar: "سماعات", en: "Headphones" } },
        { rankFrom: 2, rankTo: 3, kind: "experience", name: { ar: "A tour", en: "A tour" } },
        { rankFrom: 4, rankTo: 4, kind: "item", name: { ar: "قبعة", en: "قبعة" } },
      ],
      rewards: card().rewards,
      hasRules: true,
      quests: { count: 3, points: 90, kinds: ["quiz", "scan_qr"] },
      sponsors: card().sponsors,
      branding: { accent: "lagoon", banner: "0123456789ab", logo: true },
      currency: { icon: "gem" },
    });
    expect(readEventInvitation(parts)).toEqual(parts);
  });

  it("has no rules without a prize and without the organizer's text, and rules with either", () => {
    const rules = { ...card().rules, prizes: [] };
    expect(invitationOf(card({ rules })).hasRules).toBe(false);
    expect(invitationOf(card({ rules: { ...rules, rulesEn: "Be kind" } })).hasRules).toBe(true);
    expect(invitationOf(card({ rules })).prizes).toEqual([]);
  });

  it.each([null, "ruby", 7, { a: 1 }])("names the usual coin for %j", (icon) => {
    expect(invitationOf(card({ currency: { icon } })).currency).toEqual({ icon: "coin" });
  });

  it("drops an accent the app does not know, and survives rules without a list of prizes", () => {
    const accents = ["#ff0000", null, 7, { a: 1 }].map(
      (accent) =>
        invitationOf(card({ branding: { accent, banner: null, logo: false } })).branding.accent,
    );
    expect(accents).toEqual([null, null, null, null]);
    expect(
      invitationOf(card({ rules: { organizer: "X", endsAt: 0, timezone: "UTC" } })).prizes,
    ).toEqual([]);
  });
});
