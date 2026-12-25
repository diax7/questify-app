import type { TeamSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  givenOf,
  heldElsewhere,
  madeSponsorId,
  movedBody,
  newSponsor,
  refusedSponsor,
  sameSponsor,
  sponsorBody,
  sponsorProblems,
  sponsorTyped,
  tagCalls,
  tagOf,
  withPicked,
} from "#src/lib/sponsor-form.ts";

const QUEST = "33333333-3333-4333-8333-333333333333";
const REWARD = "44444444-4444-4444-8444-444444444444";

const acme: TeamSponsor = {
  id: "11111111-1111-4111-8111-111111111111",
  nameAr: null,
  nameEn: "Acme",
  tier: "gold",
  booth: null,
  logo: "55555555-5555-4555-8555-555555555555",
  tags: [{ kind: "quest", targetId: QUEST }],
};

describe("a sponsor as it is typed", () => {
  it("holds what is saved, and gives the same back", () => {
    const typed = sponsorTyped(acme);
    expect(typed).toMatchObject({ nameAr: "", nameEn: "Acme", booth: "", banner: null });
    expect(typed.presents).toEqual([givenOf("quest", QUEST)]);
    expect(sponsorBody(typed)).toEqual({
      nameAr: null,
      nameEn: "Acme",
      tier: "gold",
      booth: null,
      logo: acme.logo,
      banner: null,
    });
  });

  it("sends names and booth without the spaces around them, and nothing for one that is empty", () => {
    const typed = { ...newSponsor("silver"), nameAr: "  أكمي ", nameEn: "   ", booth: " B14 " };
    expect(sponsorBody(typed)).toMatchObject({ nameAr: "أكمي", nameEn: null, booth: "B14" });
  });

  it("is the same sponsor while only what it presents differs", () => {
    const typed = sponsorTyped(acme);
    expect(sameSponsor(typed, { ...typed, presents: [] })).toBe(true);
    expect(sameSponsor(typed, { ...typed, nameEn: "Acme " })).toBe(true);
    expect(sameSponsor(typed, { ...typed, tier: "bronze" })).toBe(false);
  });

  it("moves to another tier without naming its pictures, so they stay", () => {
    expect(movedBody(acme, "partner")).toEqual({
      nameAr: null,
      nameEn: "Acme",
      tier: "partner",
      booth: null,
    });
  });
});

describe("what a sponsor presents", () => {
  it("names an item by its kind and id, and reads both again", () => {
    expect(tagOf(givenOf("category", QUEST))).toEqual({ kind: "category", targetId: QUEST });
  });

  it("takes away first, then gives, and leaves what stays alone", () => {
    const before = { ...newSponsor("gold"), presents: [givenOf("quest", QUEST)] };
    const after = { ...before, presents: [givenOf("reward", REWARD)] };
    expect(tagCalls(before, after, acme.id).map(({ call }) => call.payload)).toEqual([
      { kind: "quest", targetId: QUEST, sponsorId: null },
      { kind: "reward", targetId: REWARD, sponsorId: acme.id },
    ]);
    expect(tagCalls(before, before, acme.id)).toEqual([]);
  });

  it("has what is chosen in the list too, before anybody adds it, and has it once", () => {
    const typed = sponsorTyped(acme);
    const reward = givenOf("reward", REWARD);
    expect(withPicked(typed, reward).presents).toEqual([givenOf("quest", QUEST), reward]);
    expect(withPicked(typed, givenOf("quest", QUEST))).toBe(typed);
    expect(withPicked(typed, null)).toBe(typed);
  });

  it("knows who has an item now, unless it is the sponsor in the form", () => {
    expect(heldElsewhere([acme], givenOf("quest", QUEST), null)).toBe(acme);
    expect(heldElsewhere([acme], givenOf("quest", QUEST), acme.id)).toBeUndefined();
    expect(heldElsewhere([acme], givenOf("reward", QUEST), null)).toBeUndefined();
  });
});

const refused = (issue: string) => refusedSponsor({ code: "invalid_sponsor", details: { issue } });

describe("what is wrong with a sponsor", () => {
  it("needs a name in one language", () => {
    const typed = newSponsor("gold");
    expect(sponsorProblems({ ...typed, nameAr: "  " })).toEqual({
      name: { says: "sponsors.issue.name" },
    });
    expect(sponsorProblems({ ...typed, nameAr: "أكمي" })).toEqual({});
  });

  it("puts a refusal under the field it is about", () => {
    expect(refused("nameEn")).toEqual({ name: { says: "sponsors.issue.nameEn" } });
    expect(refused("booth")).toEqual({ booth: { says: "sponsors.issue.booth" } });
    expect(refusedSponsor({ code: "image_unknown", details: { field: "banner" } })).toEqual({
      banner: { says: "design.pictureMissing" },
    });
    expect(refusedSponsor({ code: "image_unknown", details: { field: "logo" } })).toEqual({
      logo: { says: "design.pictureMissing" },
    });
  });

  it("leaves to the page what is about no field", () => {
    expect(refused("sponsor")).toBeUndefined();
    expect(refusedSponsor({ code: "sponsor_limit", details: {} })).toBeUndefined();
    expect(refusedSponsor(undefined)).toBeUndefined();
  });
});

describe("the id of a sponsor that was just made", () => {
  it("is read from the answer", () => {
    expect(madeSponsorId(acme)).toBe(acme.id);
    expect(madeSponsorId({ id: 7 })).toBeNull();
    expect(madeSponsorId(undefined)).toBeNull();
  });
});
