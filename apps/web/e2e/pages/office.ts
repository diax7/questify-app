import { event, eventPage, organizer, titled, type LayoutPage } from "#e2e/pages/shape.ts";

/** Rewards and results, joining, reports, history, and the team's own pages. */
export const OFFICE_PAGES: readonly LayoutPage[] = [
  {
    name: "rewards",
    path: (ids) => `${event(ids)}/rewards`,
    ready: { en: "Event hoodie", ar: "هودي الفعالية" },
    phase: "draft",
  },
  eventPage("prizes", "prizes.link"),
  eventPage("souvenirs", "souvenir.title"),
  eventPage("joining", "studio.menu.joining"),
  eventPage("invitations", "studio.menu.invitations"),
  eventPage("analytics", "analytics.title"),
  {
    name: "analytics-report",
    path: (ids) => `${event(ids)}/analytics/report`,
    ready: titled("report.title"),
    paper: "main article",
  },
  eventPage("change-sets", "studio.menu.history"),
  { name: "team", path: (ids) => `${organizer(ids)}/team`, ready: titled("staff.team") },
  { name: "account", path: () => "/account", ready: titled("staff.account") },
  { name: "organizer-new", path: () => "/organizers/new", ready: titled("staff.newOrganizer") },
];
