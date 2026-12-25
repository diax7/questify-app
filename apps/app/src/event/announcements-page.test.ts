import { draw, stylesIn, type Look } from "#src/testing/draw.ts";
import { createElement as h, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AnnouncementsScreen } from "#src/event/Announcements.tsx";

const said = (n: number, title: string) => ({
  id: `a0b0c0d0-0000-4000-8000-00000000000${n}`,
  title: { ar: title, en: title },
  body: { ar: "القاعة", en: "Hall" },
  sentAt: "2026-10-29T13:00:00Z",
});
const ALL = [said(1, "Parade"), said(2, "Drums"), said(3, "Welcome")];

vi.mock("#src/art/registry.ts", () => ({ ART: {} }));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} } }));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "fair" }) }));
vi.mock("#src/event/EventScreen.tsx", () => ({
  EventPage: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock("#src/event/around.ts", () => ({ useKnownAround: () => null }));
vi.mock("#src/event/use-clock.ts", () => ({ useClock: () => Date.parse("2026-10-29T14:00:00Z") }));
vi.mock("#src/event/use-zone.ts", () => ({ useZone: () => "Asia/Riyadh" }));
vi.mock("#src/questify/ReportButton.tsx", () => ({ ReportButton: () => null }));
vi.mock("#src/questify/use-read.ts", () => ({
  useRead: () => ({ data: ALL, failed: false, retry: () => undefined, retrying: false }),
}));

const page = (look: Look = {}) => draw(h(AnnouncementsScreen), look);

describe("the announcements", () => {
  it("have the newest pinned up with the horn, and only that one", () => {
    const html = page();
    const pins = [...html.matchAll(/width:34px/gu)].map(({ index }) => index);
    expect(pins.length).toBeGreaterThan(0);
    for (const at of pins) expect(at).toBeLessThan(html.indexOf("Drums"));
  });

  it("begin every title on the same line; the pin takes its room at the end of the newest", () => {
    for (const [language, end] of [
      ["en", "padding-right"],
      ["ar", "padding-left"],
    ] as const) {
      const titles = stylesIn(page({ language })).filter((style) => style["font-size"] === "19px");
      expect(titles).toHaveLength(3);
      expect(titles.map((style) => style[end])).toEqual(["40px", undefined, undefined]);
      const starts = titles.map(
        (style) => style[end === "padding-right" ? "padding-left" : "padding-right"],
      );
      expect(new Set(starts)).toEqual(new Set([undefined]));
    }
  });
});
