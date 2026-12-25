import { draw } from "#src/testing/draw.ts";
import type { PublicStamp } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, apiOrigin: "https://api.example" }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
// A browser's picture has no address in the page before it has loaded.
vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name }: Readonly<{ name: string }>) => h("i", { "data-art": name }),
}));
vi.mock("#src/event/OrganizerImage.tsx", () => ({
  Arriving: ({ address }: Readonly<{ address: string }>) => h("img", { src: address }),
  OrganizerImage: () => h("img", { src: "asked-by-event" }),
}));

const { PublicPassport } = await import("#src/questify/PassportSection.tsx");

const LOGO = "0193c7a2-5f10-7c31-9a55-2f6f4c1d8e90";
const stamp = (given: Partial<PublicStamp> = {}): PublicStamp => ({
  name: { en: "Zephyr Festival", ar: "ظلال الرياض" },
  date: "2026-11-27",
  city: null,
  rank: 2,
  ...given,
});
const page = (stamps: readonly PublicStamp[], language: "en" | "ar" = "en") =>
  draw(h(PublicPassport, { stamps }), { language });
const pictures = (html: string) =>
  [...html.matchAll(/<img src="([^"]*)"/gu)].map(([, address]) => address);
const drawn = (html: string) => [...html.matchAll(/data-art="([^"]*)"/gu)].map(([, name]) => name);
const letters = (html: string) =>
  html.split(/<[^>]*>/u).filter((words) => words === "Z" || words === "ظ");

describe("the stamps another player shows", () => {
  it("have the event's own logo, read at the logo's address and never by the event", () => {
    const html = page([stamp({ logoId: LOGO })]);
    expect(pictures(html)).toEqual([`https://api.example/v1/public/logos/${LOGO}`]);
    expect(letters(html)).toEqual([]);
  });

  it("have the first letter where the server gives no logo, and where it does not know logos yet", () => {
    for (const one of [stamp({ logoId: null }), stamp()]) {
      expect(pictures(page([one]))).toEqual([]);
      expect(letters(page([one]))).toEqual(["Z"]);
      expect(letters(page([one], "ar"))).toEqual(["ظ"]);
    }
  });

  it("keep their medal, with a logo as with a letter", () => {
    expect(drawn(page([stamp({ logoId: LOGO })]))).toEqual(["medal-silver"]);
    expect(drawn(page([stamp()]))).toEqual(["medal-silver"]);
    expect(drawn(page([stamp({ rank: null })]))).toEqual([]);
  });
});
