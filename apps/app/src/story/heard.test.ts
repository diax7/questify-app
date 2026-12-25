import { draw, type Look } from "#src/testing/draw.ts";
import type { EventRecap } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { nightStage, storyViews } from "#src/story/night-stage.ts";
import { headingIn } from "#src/story/heading.ts";
import { storyScenes } from "#src/story/story-scenes.ts";
import { storyPages, type StoryPage } from "#src/story/story-pages.ts";
import { storyView } from "#src/story/story-view.ts";
import { StoryWords } from "#src/story/StoryWords.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

vi.mock("expo-router", () => ({ router: {} }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34 }),
}));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: { status: "signed_out" } }) }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const RECAP: EventRecap = {
  event: {
    id: "3f8c1d7e-2b4a-4c9d-8e1f-0a5b6c7d8e9f",
    name: { ar: "ملتقى نجد", en: "Najd Meetup" },
    date: "2030-11-01",
    city: { ar: "الرياض", en: "Riyadh" },
  },
  rank: { state: "final", value: 12 },
  questsDone: 14,
  souvenirs: [],
};
const STAGE = nightStage({ width: 390, height: 844 });
const PRIZE = { name: { ar: "قسيمة قهوة", en: "Coffee voucher" }, kind: "physical" } as const;

type Asked = Readonly<{
  page: StoryPage;
  recap?: EventRecap;
  seal?: string | null;
  landed?: boolean;
}>;

/** The words of one page, as they stand there once everything has come. */
function Page({ page, recap = RECAP, seal = null, landed = true }: Asked) {
  const { t, language, rtl } = useI18n();
  const view = storyView(recap, language, t);
  const pages = storyPages(recap);
  const { night } = storyViews(STAGE, pages, { top: 47, bottom: 34 });
  const asked = { top: 47, lit: recap.questsDone, sealed: seal !== null, words: 52, rtl };
  const index = pages.indexOf(page);
  return h(StoryWords, {
    page,
    place: { index, way: 0, furthest: index, first: false },
    count: pages.length,
    view,
    room: { sky: 400, width: 342 },
    scenes: storyScenes(STAGE, night, { ...asked, place: view.place }),
    letters: (heading) => headingIn(390, heading, 1),
    seal: seal === null ? null : { name: seal },
    landed,
    won: PRIZE,
    head: null,
  });
}
const headings = (html: string) =>
  [...html.matchAll(/<[^>]*role="heading"[^>]*>/gu)].map(
    ([tag]) => /aria-label="([^"]*)"/u.exec(tag)?.[1],
  );
const heard = (asked: Asked, look: Look = {}) => headings(draw(h(Page, asked), look));

describe("a page about the sky, for a screen reader, which sees none of what hangs in it", () => {
  it("says how many lanterns were lit, the quest whose seal the trail ends at, and how far the story is", () => {
    expect(heard({ page: "lanterns", seal: "The lighthouse lamp" })).toEqual([
      "14 lanterns lit. The lighthouse lamp. 2 of 4",
    ]);
    expect(heard({ page: "lanterns" })).toEqual(["14 lanterns lit. 2 of 4"]);
    expect(heard({ page: "lanterns" }, { language: "ar" })[0]).toMatch(/^أشعلت 14 فانوسًا\. /u);
  });

  it("says the place with its number, though only the word stands in the heading, and the prize under it", () => {
    expect(heard({ page: "place" })).toEqual(["Final rank: 12. 3 of 4"]);
    expect(draw(h(Page, { page: "place" }))).toContain("Coffee voucher");
  });

  it("says a medal's place once", () => {
    const recap: EventRecap = { ...RECAP, rank: { state: "final", value: 2 } };
    expect(heard({ page: "place", recap })).toEqual(["2nd place. 3 of 4"]);
  });
});
