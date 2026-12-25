import { draw } from "#src/testing/draw.ts";
import { MESSAGES, type PublicPrize, type PublicReward } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { winsOf, type Win } from "#src/join/wins.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, apiOrigin: "https://api.example" }));
vi.mock("#src/platform/PasteButton.tsx", () => ({ PasteButton: () => null }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
// A browser's picture has no address in the page before it has loaded.
vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name }: Readonly<{ name: string }>) => h("i", { "data-art": name }),
}));
vi.mock("#src/event/OrganizerImage.tsx", () => ({
  Arriving: ({ address }: Readonly<{ address: string }>) => h("img", { src: address }),
}));

const { CardWins } = await import("#src/join/CardWins.tsx");

const both = (en: string, ar: string) => ({ en, ar });
const place = (rankFrom: number, rankTo = rankFrom): PublicPrize => ({
  kind: "physical",
  name: both(`Place ${rankFrom}`, `المركز ${rankFrom}`),
  rankFrom,
  rankTo,
});
const reward = (id: string, given: Partial<PublicReward> = {}): PublicReward => ({
  id,
  name: both(`Reward ${id}`, `جائزة ${id}`),
  price: 40,
  section: null,
  image: false,
  ...given,
});
const names = (wins: readonly Win[]) => wins.map(({ name }) => name.en);
const wordsIn = (html: string) => html.split(/<[^>]*>/u).filter((words) => words !== "");

describe("what can be won, on the card of an event", () => {
  it("is nothing where the organizer has put up nothing", () => {
    const wins = winsOf("LANTERN", { prizes: [], rewards: [] });
    expect(wins).toEqual([]);
    expect(draw(h(CardWins, { wins }))).toBe(draw(null));
  });

  it("begins with the first prize, then shows the rewards with a photo, three in all", () => {
    const prizes = [place(3, 10), place(2), place(1)];
    const photos = ["c", "d", "e"].map((id) => reward(id, { image: true }));
    const wins = winsOf("LANTERN", { prizes, rewards: [reward("a"), reward("b"), ...photos] });
    expect(names(wins)).toEqual(["Place 1", "Reward c", "Reward d"]);
  });

  it("fills the row with the other places, then with rewards that have no photo", () => {
    const rewards = [reward("a"), reward("b", { image: true })];
    const three = winsOf("LANTERN", { prizes: [place(1), place(2)], rewards });
    expect(names(three)).toEqual(["Place 1", "Reward b", "Place 2"]);
    expect(names(winsOf("LANTERN", { prizes: [], rewards }))).toEqual(["Reward b", "Reward a"]);
  });

  it("reads an organizer's photo at the public door, and has a picture of ours for the rest", () => {
    const rewards = [reward("r1", { image: true }), reward("r2", { name: both("Coffee", "قهوة") })];
    const [first, photo, plain] = winsOf("LANTERN", { prizes: [place(1)], rewards });
    expect(first).toMatchObject({ picture: null, art: "medal-gold" });
    const door = "/v1/public/events/LANTERN/images/prize-r1";
    expect(photo?.picture).toEqual({ small: `${door}?size=small`, whole: door });
    expect(plain?.picture).toBeNull();
    expect(plain?.art).not.toBe(photo?.art);
  });

  it("shows each picture with its name, in the reader's language, and no price", () => {
    const rewards = [reward("r1", { image: true }), reward("r2")];
    const wins = winsOf("LANTERN", { prizes: [place(1)], rewards });
    for (const language of ["en", "ar"] as const) {
      const html = draw(h(CardWins, { wins }), { language });
      expect(wordsIn(html)).toEqual([
        MESSAGES["town.canWin"][language],
        ...wins.map(({ name }) => name[language]),
      ]);
      expect(html).toContain('/v1/public/events/LANTERN/images/prize-r1?size=small"');
      expect(html).toContain('data-art="medal-gold"');
      expect(html.match(/role="button"/gu)).toHaveLength(3);
    }
  });
});
