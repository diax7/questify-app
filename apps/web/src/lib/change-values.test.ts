import { describe, expect, it } from "vitest";
import { changeText, type Telling } from "#src/lib/change-values.ts";
import { translatorFor } from "#src/lib/language.ts";

const names = new Map([
  ["c1", "The night souk"],
  ["i1", "Lantern"],
]);
const EN: Telling = { t: translatorFor("en"), language: "en", zone: "Asia/Riyadh", names };
const AR: Telling = { ...EN, t: translatorFor("ar"), language: "ar" };

describe("what a planned change holds, in words", () => {
  it("names what the log keeps as a short code", () => {
    expect(changeText("quest", "type", "scan_qr", EN)).toBe("Scan a QR code");
    expect(changeText("quest", "difficulty", "easy", EN)).toBe("Easy");
    expect(changeText("category", "orderMode", "in_order", EN)).toBe("In order");
    expect(changeText("category", "refresh", "daily", EN)).toBe("Every day");
    expect(changeText("reward", "kind", "digital", EN)).toBe("Digital");
    expect(changeText("reward", "section", "merch", EN)).toBe("Merch");
  });

  it("names a list, and of a set only what is on", () => {
    expect(changeText("reward", "tags", { new: true, limited: true }, EN)).toBe("New, Limited");
    expect(changeText("reward", "tags", { new: true, limited: true }, AR)).toBe(
      "جديدة، كمية محدودة",
    );
    expect(changeText("reward", "tags", { new: false, limited: true }, EN)).toBe("Limited");
    expect(changeText("reward", "tags", { new: false, limited: false }, EN)).toBe("—");
    expect(changeText("quest", "verification", ["screen_qr"], EN)).toContain("QR on a screen");
    expect(changeText("quest", "verification", [], EN)).toBe("—");
  });

  it("never prints a code it has no words for", () => {
    expect(changeText("quest", "type", "toString", EN)).toBeNull();
    expect(changeText("quest", "difficulty", "extreme", EN)).toBeNull();
    expect(changeText("reward", "tags", { new: true, other: true }, EN)).toBeNull();
  });

  it("names a stage and a quest item, never their ids", () => {
    expect(changeText("quest", "categoryId", "c1", EN)).toBe("The night souk");
    expect(changeText("category", "unlockAfter", "c1", EN)).toBe("The night souk");
    expect(changeText("quest", "itemId", "i1", EN)).toBe("Lantern");
    expect(changeText("quest", "itemId", "gone", EN)).toBeNull();
  });

  it("tells a time in the event's own time", () => {
    expect(changeText("quest", "opensAt", "2030-11-01T13:00:00.000Z", EN)).toBe("Fri 1 Nov 16:00");
  });

  it("tells a pin by its numbers", () => {
    const pin = { lat: 24.7136, lng: 46.6753, radiusM: 100 };
    expect(changeText("quest", "place", pin, EN)).toBe("24.7136, 46.6753 · Radius in meters: 100");
    expect(changeText("quest", "place", "x", EN)).toBeNull();
  });

  it("says nothing of what is too long for a line", () => {
    for (const field of ["config", "steps", "entryCode"]) {
      expect(changeText("quest", field, { a: 1 }, EN)).toBeNull();
      expect(changeText("quest", field, null, EN)).toBeNull();
    }
    expect(changeText("reward", "image", "6f1c", EN)).toBeNull();
  });

  it("tells everything else as it is", () => {
    expect(changeText("quest", "points", 150, EN)).toBe("150");
    expect(changeText("quest", "visible", true, EN)).toBe("Yes");
    expect(changeText("quest", "opensAt", null, EN)).toBe("—");
    expect(changeText("reward", "name", { ar: "هودي", en: "Hoodie" }, EN)).toBe("هودي / Hoodie");
  });
});
