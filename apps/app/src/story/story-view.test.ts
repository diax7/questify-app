import {
  DEFAULT_TERMS,
  MESSAGES,
  createTranslator,
  type EventRecap,
  type Language,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { withWords } from "#src/i18n/words.ts";
import { storyView } from "#src/story/story-view.ts";

const translate = createTranslator(MESSAGES);
const tIn = (language: Language) =>
  withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language);
const viewIn = (recap: EventRecap, language: Language) => storyView(recap, language, tIn(language));

const souvenir = (n: number, kind: "frame" | "character" | "title" = "frame") => ({
  id: `item-${n}`,
  kind,
  name: { ar: `إطار ${n}`, en: `Frame ${n}` },
  visualKey: kind === "title" ? null : "frame-01",
  presentedBy: null,
});
const sponsored = (n: number) => ({
  ...souvenir(n),
  presentedBy: { name: { ar: "الراعي الذهبي", en: "Gold Co" }, tier: "gold" as const },
});

const RECAP: EventRecap = {
  event: {
    id: "3f8c1d7e-2b4a-4c9d-8e1f-0a5b6c7d8e9f",
    name: { ar: "ملتقى نجد", en: "Najd Meetup" },
    date: "2030-11-01",
    city: { ar: "الرياض", en: "Riyadh" },
  },
  rank: { state: "final", value: 12 },
  questsDone: 7,
  souvenirs: [souvenir(1)],
};

describe("storyView", () => {
  it("tells the evening in English: the event, the lanterns, the place and the souvenirs", () => {
    const view = viewIn(RECAP, "en");
    expect(view).toMatchObject({
      title: "Najd Meetup",
      where: "1 Nov 2030 · Riyadh",
      lit: "7 lanterns lit",
      place: { middle: "number", art: null, number: "12", heading: "Final rank" },
      souvenirs: [{ name: "Frame 1", presentedBy: null }],
      picture: {
        middle: "number",
        number: "12",
        heading: "Final rank",
        lit: "7 lanterns lit",
        lanterns: 7,
        title: "Najd Meetup",
        where: "1 Nov 2030 · Riyadh",
      },
    });
    expect(view.summary).toBe(
      "Najd Meetup. 1 Nov 2030, Riyadh. Final rank: 12. 7 lanterns lit. Frame 1",
    );
  });

  it("tells it in Arabic, with Western digits", () => {
    const view = viewIn(RECAP, "ar");
    expect(view.title).toBe("ملتقى نجد");
    expect(view.where).toMatch(/^1 نوفمبر 2030 · الرياض$/);
    expect(view.lit).toBe("أشعلت 7 فوانيس");
    expect(view.souvenirs[0]?.name).toBe("إطار 1");
    expect(JSON.stringify(view)).not.toMatch(/[٠-٩]/);
  });

  it("gives the first three their medal, in the same words as on the evening itself", () => {
    const headings = [1, 2, 3].map((value) => {
      const { place, picture } = viewIn({ ...RECAP, rank: { state: "final", value } }, "en");
      expect(place).toMatchObject({ middle: "medal", number: null });
      expect(place?.art).not.toBeNull();
      expect(picture).toMatchObject({ middle: "medal", art: place?.art, heading: place?.heading });
      return place?.heading;
    });
    expect(headings).toEqual(["You won!", "2nd place", "3rd place"]);
  });

  it("says that the results are still to come, and makes the picture about the lanterns until then", () => {
    const pending: EventRecap = { ...RECAP, rank: { state: "pending", value: null } };
    const { place, picture, summary } = viewIn(pending, "en");
    expect(place).toMatchObject({ middle: "time", number: null, heading: "Results soon" });
    expect(place?.art).not.toBeNull();
    // The heading says how many there were, so it does not stand there twice.
    expect(picture).toMatchObject({ middle: "lantern", heading: "7 lanterns lit", lit: null });
    expect(summary).toBe("Najd Meetup. 1 Nov 2030, Riyadh. 7 lanterns lit. Frame 1");
    expect(viewIn(pending, "ar").place?.heading).toBe("النتائج قريبًا");
  });

  it("has no word about a place for a member without one", () => {
    const view = viewIn({ ...RECAP, rank: { state: "unranked", value: null } }, "en");
    expect(view.place).toBeNull();
    expect(view.summary).not.toMatch(/rank/i);
  });

  it("thanks a member who did no quest instead of counting zero", () => {
    const none: EventRecap = {
      ...RECAP,
      questsDone: 0,
      rank: { state: "unranked", value: null },
      souvenirs: [],
    };
    expect(viewIn(none, "en")).toMatchObject({
      lit: null,
      place: null,
      picture: { middle: "nothing", heading: "Thanks for joining", lit: null, souvenir: null },
      summary: "Najd Meetup. 1 Nov 2030, Riyadh. Thanks for joining",
    });
    expect(viewIn(none, "ar").picture.heading).toBe("شكرًا لمشاركتك");
  });

  it("puts the sponsor's line under the souvenir it is tagged to, in the reader's language (T-507c)", () => {
    const mixed = { ...RECAP, souvenirs: [sponsored(1), souvenir(2)] };
    const english = viewIn(mixed, "en");
    expect(english.souvenirs.map(({ presentedBy }) => presentedBy)).toEqual([
      "Presented by Gold Co",
      null,
    ]);
    expect(english.summary).toContain("Frame 1, Presented by Gold Co");
    expect(english.picture.souvenir?.presentedBy).toBe("Presented by Gold Co");
    expect(viewIn(mixed, "ar").souvenirs[0]?.presentedBy).toBe("برعاية الراعي الذهبي");
  });

  it("drops the city when the event has none", () => {
    const view = viewIn({ ...RECAP, event: { ...RECAP.event, city: null } }, "en");
    expect(view.where).toBe("1 Nov 2030");
  });

  it("says nothing more about the player, whatever else the answer carries (ADR-339)", () => {
    const more = { username: "noura_h", score: 4321, balance: 8765, avatar: "falcon" };
    const recap = { ...RECAP, ...more, event: { ...RECAP.event, joinCode: "NAJD30" } };
    expect(viewIn(recap, "en")).toEqual(viewIn(RECAP, "en"));
  });
});

describe("the picture's one souvenir", () => {
  it("is all of the collection that the picture shows and says", () => {
    const souvenirs = [souvenir(1), souvenir(2), souvenir(3, "title")];
    const { summary, souvenirs: all } = viewIn({ ...RECAP, souvenirs }, "en");
    expect(all).toHaveLength(3);
    expect(summary).toMatch(/\. Frame 1$/);
  });
});
