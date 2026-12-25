import { describe, expect, it } from "vitest";
import { contrast } from "#src/design/contrast";
import { EVENT_COVERS, ON_COVER, coverArt } from "#src/design/covers";

/** What a colour looks like under the night that lies on a cover. */
function underNight(picture: string): string {
  const mixed = [1, 3, 5].map((at) => {
    const [night, below] = [ON_COVER.ground, picture].map((hex) =>
      Number.parseInt(hex.slice(at, at + 2), 16),
    ) as [number, number];
    return Math.round(night * ON_COVER.thick + below * (1 - ON_COVER.thick));
  });
  return `#${mixed.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

const NO_NAME = { ar: null, en: null } as const;
const named = (name: Partial<Record<"ar" | "en", string>>) =>
  coverArt({ id: "6a437576-ef8b-4e98-8a68-c269df55a8b0", name: { ...NO_NAME, ...name } });

describe("covers", () => {
  it("shows the place an event's name speaks of, whichever language says it", () => {
    const events = [
      ["cover-seaside", "Pearl Coast Days", "أيام ساحل اللؤلؤ"],
      ["cover-mountain", "Family Camp Days", "أيام المخيم العائلي"],
      ["cover-garden", "Spring Rose Walk", "مسار ورد الربيع"],
      ["cover-campus", "University Open Day", "اليوم المفتوح في الجامعة"],
      ["cover-expo", "Riyadh Tech Summit", "قمة الرياض التقنية"],
      ["cover-festival", "Old Town Lantern Market", "سوق فوانيس البلدة القديمة"],
    ] as const;
    for (const [cover, en, ar] of events) {
      expect(named({ en, ar }), en).toBe(cover);
      expect(named({ en }), en).toBe(cover);
      expect(named({ ar }), ar).toBe(cover);
    }
    expect(events.map(([cover]) => cover).toSorted()).toEqual([...EVENT_COVERS]);
  });

  it("puts where an event is before what it is", () => {
    expect(named({ en: "Beach Festival", ar: "مهرجان الشاطئ" })).toBe("cover-seaside");
    expect(named({ en: "Book Fair", ar: "معرض الكتاب" })).toBe("cover-campus");
  });

  it("reads whole words, however they are written", () => {
    for (const en of ["BEACHES of Jeddah", "Divers’ Week", "Jeddah–Coast"])
      expect(named({ en }), en).toBe("cover-seaside");
    for (const ar of ["للبحر", "والبحر", "البَحْر", "مرسي الياسمين"])
      expect(named({ ar }), ar).toBe("cover-seaside");
    for (const ar of ["الاكاديمية", "أكاديميه القادة", "الأكاديميّة"])
      expect(named({ ar }), ar).toBe("cover-campus");
    // Bahrain is not the sea, and neither are a season or a sport.
    expect(named({ ar: "يوم البحرين" })).not.toBe("cover-seaside");
    expect(named({ en: "Sports season" })).toBe("cover-festival");
  });

  it("is not fooled by a word that means something else as well", () => {
    const suits = ["cover-festival", "cover-garden", "cover-mountain"];
    for (const ar of ["دورة الألعاب السعودية", "تراث الجزيرة العربية", "تراث جزيرة العرب"])
      expect(suits, ar).toContain(named({ ar }));
    expect(suits).toContain(named({ en: "Golf Course Open" }));
    // Where only the island can be meant, the other language says so.
    expect(named({ en: "Farasan Island Days", ar: "أيام جزيرة فرسان" })).toBe("cover-seaside");
  });

  it("gives an event whose name says nothing one that suits any event, and always the same one", () => {
    const nothing = Array.from({ length: 60 }, (_, at) => ({ id: `event-${at}`, name: NO_NAME }));
    expect(nothing.map(coverArt)).toEqual(nothing.map(coverArt));
    expect([...new Set(nothing.map(coverArt))].toSorted()).toEqual([
      "cover-festival",
      "cover-garden",
      "cover-mountain",
    ]);
    const teamDay = { en: "Team Day", ar: "يوم الفريق" };
    expect(coverArt({ id: "6a437576-ef8b-4e98-8a68-c269df55a8b0", name: teamDay })).toBe(
      "cover-garden",
    );
    expect(coverArt({ id: "5f88c461-1786-4377-82f9-f6a9cebd7f5c", name: teamDay })).toBe(
      "cover-mountain",
    );
    expect(coverArt({ id: "", name: NO_NAME })).toBe("cover-festival");
  });

  it("keeps words on a cover readable, whatever picture was uploaded (WCAG AA, 4.5:1)", () => {
    for (const picture of ["#FFFFFF", "#000000", "#FFE100", "#00E5FF"]) {
      expect(contrast(ON_COVER.ink, underNight(picture)), picture).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ON_COVER.label, underNight(picture)), picture).toBeGreaterThanOrEqual(4.5);
    }
  });
});
