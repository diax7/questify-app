import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import type { OwnSubmission } from "#src/event/submissions.ts";

vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} } }));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "event-1" }) }));
vi.mock("#src/event/PhotoWall.tsx", () => ({ OnScreenSwitch: () => null }));
// A browser draws a picture once it has loaded, which nothing does here.
vi.mock("#src/event/OrganizerImage.tsx", () => ({
  Arriving: ({ address }: Readonly<{ address: string }>) => h("img", { src: address }),
}));
vi.mock("#src/art/Art.tsx", () => ({
  Art: ({ name }: Readonly<{ name: string }>) => h("img", { src: name }),
}));

const { PhotoSwitch, SentAnswer } = await import("#src/event/SentAnswer.tsx");

const LARGE = "https://files.example/photo.jpg?key=1";
const SMALL = "https://files.example/photo-small.jpg?key=1";
const own = (fields: Partial<OwnSubmission> = {}): OwnSubmission => ({
  id: "9",
  questId: "q1",
  status: "pending",
  points: 35,
  text: null,
  reason: null,
  reasonSystem: false,
  resubmit: false,
  kind: "photo",
  photoUrl: LARGE,
  photoSmallUrl: SMALL,
  onScreen: true,
  ...fields,
});
/** The pictures of a part, by their addresses. */
const pictures = (html: string) =>
  [...html.matchAll(/<img[^>]* src="([^"]*)"/gu)].map(([, src = ""]) => src);
const sent = (fields?: Partial<OwnSubmission>) => draw(h(SentAnswer, { own: own(fields) }));
const beside = (shown: boolean) =>
  draw(h(PhotoSwitch, { choice: { own: own(), number: 1 }, numbered: false, shown }));

describe("the answer a player sent", () => {
  it("shows their photo with their words, and the drawing of its quest where there is no link", () => {
    const html = sent({ text: "By the old gate" });
    expect(pictures(html)).toEqual([LARGE]);
    expect(html).toContain('aria-label="Your photo"');
    expect(html).toContain("By the old gate");
    expect(pictures(sent({ photoUrl: null }))).toEqual(["quest-submission"]);
  });

  it("shows words alone without a frame for a photo", () => {
    const html = sent({ kind: "text", photoUrl: null, text: "Najm" });
    expect(html).toContain("Najm");
    expect(pictures(html)).toEqual([]);
  });

  it("has the small copy beside its switch, unless the photo stands right above", () => {
    expect(pictures(beside(false))).toEqual([SMALL]);
    expect(pictures(beside(true))).toEqual([]);
  });
});
