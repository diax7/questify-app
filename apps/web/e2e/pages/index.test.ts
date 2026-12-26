import { describe, expect, it } from "vitest";
import { LAYOUT_PAGES, type LayoutIds } from "#e2e/pages/index.ts";
import { CONSOLE_PAGES } from "#src/lib/console-nav.ts";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";

const IDS: LayoutIds = {
  organizerId: "organizer",
  eventId: "event",
  joinCode: "CODE",
  ticketId: "ticket",
  campaignId: "campaign",
  playerId: "player",
};
const places: Readonly<Record<string, string>> = IDS;

/** Where the checks of layout and accessibility go, without what follows the `?`. */
const visited = new Set(LAYOUT_PAGES.map(({ path }) => path(IDS).split("?")[0]));

/** The pages of a menu that no check opens; `[eventId]` and its like stand for the ids above. */
const unread = (start: string, pages: readonly { slug: string }[]) =>
  pages
    .map(({ slug }) => (slug === "" ? start : `${start}/${slug}`))
    .map((path) => path.replace(/\[(\w+)\]/g, (place, id: string) => places[id] ?? place))
    .filter((path) => !visited.has(path));

describe("the pages that the checks of layout and accessibility read", () => {
  it("are all pages of an event's menu", () => {
    expect(unread("/organizers/organizer/events/event", EVENT_PAGES)).toEqual([]);
  });

  it("are all pages of the console, but one report: the demo of the run holds none", () => {
    expect(unread("/console", CONSOLE_PAGES)).toEqual(["/console/reports/[kind]/[targetId]"]);
  });
});
