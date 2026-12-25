import { event, eventPage, type LayoutPage } from "#e2e/pages/shape.ts";

/** What an organizer adds to an event before it opens: quests, sessions, maps and sponsors. */
export const BUILD_PAGES: readonly LayoutPage[] = [
  {
    name: "quests",
    path: (ids) => `${event(ids)}/quests`,
    ready: { en: "Find the stage", ar: "ابحث عن المسرح" },
    phase: "draft",
  },
  eventPage("community", "community.page.title"),
  eventPage("codes", "studio.menu.codes"),
  eventPage("sessions", "sessions.page.title"),
  eventPage("maps", "maps.page.title"),
  eventPage("sponsors", "sponsors.page.title"),
];
