import type { PreviewTeam, TeamSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { givenOf, newSponsor, sponsorTyped } from "#src/lib/sponsor-form.ts";
import { withSponsor } from "#src/lib/sponsor-preview.ts";

const QUEST = "33333333-3333-4333-8333-333333333333";
const NAMELESS = { ar: "الراعي", en: "Sponsor" };

const other: TeamSponsor = {
  id: "11111111-1111-4111-8111-111111111111",
  nameAr: null,
  nameEn: "Acme",
  tier: "gold",
  booth: "A1",
  tags: [{ kind: "quest", targetId: QUEST }],
};
const team = { sponsors: [other] } as unknown as PreviewTeam;

describe("the sponsor somebody writes, on the live phone", () => {
  it("is there from the first moment, under a name of its own until it has one", () => {
    const [first, second] = withSponsor(team, "new", newSponsor("silver"), NAMELESS).sponsors;
    expect(first).toMatchObject({ id: "new", nameAr: "الراعي", nameEn: "Sponsor", booth: null });
    expect(second).toEqual(other);
    const typed = { ...newSponsor("silver"), nameEn: "Oasis", booth: " B2 " };
    expect(withSponsor(team, "new", typed, NAMELESS).sponsors[0]).toMatchObject({
      nameAr: null,
      nameEn: "Oasis",
      booth: "B2",
    });
  });

  it("takes the place of the saved one", () => {
    const typed = { ...sponsorTyped(other), nameEn: "Acme Dates" };
    const { sponsors } = withSponsor(team, other.id, typed, NAMELESS);
    expect(sponsors).toHaveLength(1);
    expect(sponsors[0]).toMatchObject({ nameEn: "Acme Dates", tags: other.tags });
  });

  it("takes what it presents from the sponsor that has it now", () => {
    const typed = { ...newSponsor("gold"), presents: [givenOf("quest", QUEST)] };
    const [mine, theirs] = withSponsor(team, "new", typed, NAMELESS).sponsors;
    expect(mine?.tags).toEqual([{ kind: "quest", targetId: QUEST }]);
    expect(theirs?.tags).toEqual([]);
  });
});
