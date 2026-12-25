import { event, organizer, titled, type LayoutPage } from "#e2e/pages/shape.ts";

const OWN_NAME = { en: "Layout Fest", ar: "مهرجان التخطيط" } as const;

/** Home, an organizer's events, a new event, and an event's overview with what sets it up. */
export const OVERVIEW_PAGES: readonly LayoutPage[] = [
  {
    name: "events",
    path: (ids) => `${organizer(ids)}/events`,
    ready: OWN_NAME,
    phase: "draft",
  },
  {
    name: "event-new",
    path: (ids) => `${organizer(ids)}/events/new`,
    ready: titled("studio.new.blank"),
    phase: "draft",
  },
  {
    name: "event-new-basics",
    path: (ids) => `${organizer(ids)}/events/new?step=basics`,
    ready: titled("events.create"),
    phase: "draft",
  },
  {
    name: "event",
    path: event,
    ready: titled("studio.need"),
    phase: "draft",
  },
  // The same address once the event runs: another face of the page. "Give points" comes with the event itself.
  { name: "event-live", path: event, ready: titled("studio.menu.give") },
  {
    name: "details",
    path: (ids) => `${event(ids)}/details`,
    ready: titled("events.section.access"),
    phase: "draft",
  },
  {
    name: "features",
    path: (ids) => `${event(ids)}/features`,
    ready: titled("studio.features.contest"),
  },
  { name: "home", path: () => "", ready: OWN_NAME },
  {
    name: "setup",
    path: (ids) => `${event(ids)}/setup`,
    ready: titled("wizard.basics.name"),
  },
];
