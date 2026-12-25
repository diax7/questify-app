import { event, eventPage, titled, type LayoutPage } from "#e2e/pages/shape.ts";

/** The pages a team works from while the event is live. */
export const RUN_PAGES: readonly LayoutPage[] = [
  eventPage("control", "control.title"),
  eventPage("inbox", "inbox.title"),
  eventPage("help", "tickets.page"),
  eventPage("submissions", "submissions.title"),
  eventPage("flags", "flags.title"),
  eventPage("players", "studio.menu.players"),
  {
    name: "players-excluded",
    path: (ids) => `${event(ids)}/players?view=excluded`,
    ready: titled("studio.menu.notRanked"),
  },
  eventPage("awards", "liveOps.given"),
  eventPage("announcements", "announcements.page.title"),
  eventPage("operators", "operators.title"),
  eventPage("devices", "devices.title"),
  eventPage("big-screen", "bigScreen.title"),
  eventPage("boosts", "boosts.page.title"),
];
