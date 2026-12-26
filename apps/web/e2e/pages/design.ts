import { eventPage, type LayoutPage } from "#e2e/pages/shape.ts";

/** An event's look, layout and words, and the look with the phone that shows them opened first. */
export const DESIGN_PAGES: readonly LayoutPage[] = [
  eventPage("design", "design.title"),
  eventPage("layout", "design.layout"),
  eventPage("texts", "design.words"),
  { ...eventPage("preview", "design.title"), sheet: true },
];
