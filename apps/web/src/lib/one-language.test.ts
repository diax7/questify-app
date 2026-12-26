import { ONE_LANGUAGE_PLACES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import { translatorFor } from "#src/lib/language.ts";
import { oneLanguageRow } from "#src/lib/one-language.ts";

const ID = "0b8e1f0e-6b1f-4a55-9a51-0f1f0e6b1f4a";
const [ar, en] = [translatorFor("ar"), translatorFor("en")];

describe("a text in one language as its row shows it", () => {
  it("is called what it is called in the page's language, else in the one it has", () => {
    const quest = { place: "quest", id: ID } as const;
    const both = { ar: "المحطة", en: "Station" };
    expect(oneLanguageRow({ ...quest, name: both }, "ar", ar).title).toBe("المحطة");
    expect(oneLanguageRow({ ...quest, name: both }, "en", en).title).toBe("Station");
    expect(oneLanguageRow({ ...quest, name: { ar: "المحطة", en: null } }, "en", en).title).toBe(
      "المحطة",
    );
    expect(oneLanguageRow({ ...quest, name: { ar: "", en: "Station" } }, "ar", ar).title).toBe(
      "Station",
    );
  });

  it("says which page it is on and opens it there", () => {
    const at = (place: (typeof ONE_LANGUAGE_PLACES)[number], id: string | null = ID) =>
      oneLanguageRow({ place, id, name: id === null ? null : { ar: null, en: "One" } }, "en", en);
    expect(at("quest")).toMatchObject({ page: "Quests", path: `/quests?edit=${ID}` });
    expect(at("stage").path).toBe(`/quests?stage=${ID}`);
    expect(at("goal").path).toBe(`/community?edit=${ID}`);
    expect(at("pin").path).toBe(`/maps?pin=${ID}`);
    expect(at("desk", null)).toMatchObject({ page: "Rewards", path: "/rewards?edit=desk" });
    expect(at("rules", null)).toMatchObject({
      title: "Official rules",
      path: "/prizes?edit=rules",
    });
    expect(at("details", null)).toMatchObject({ title: "Details", page: null, path: "/details" });
  });

  it("is named by its page when it has no name of its own: a pin on a quest", () => {
    const pin = { place: "pin", id: ID, name: { ar: null, en: null } } as const;
    expect(oneLanguageRow(pin, "en", en)).toMatchObject({ title: "Maps", page: null });
  });

  it("leads every place to a page the event has, with a picture", () => {
    for (const place of ONE_LANGUAGE_PLACES) {
      const { path, icon, title } = oneLanguageRow({ place, id: ID, name: null }, "ar", ar);
      expect(EVENT_PAGES.map(({ slug }) => `/${slug}`)).toContain(path.split("?")[0]);
      expect([place, icon]).not.toEqual([place, undefined]);
      expect(title).not.toBe("");
    }
  });
});
