import { BUILD_PAGES } from "#e2e/pages/build.ts";
import { CONSOLE_PAGES } from "#e2e/pages/console.ts";
import { DESIGN_PAGES } from "#e2e/pages/design.ts";
import { OFFICE_PAGES } from "#e2e/pages/office.ts";
import { OVERVIEW_PAGES } from "#e2e/pages/overview.ts";
import { EVENT_PUBLIC_PAGES } from "#e2e/pages/public.ts";
import { RUN_PAGES } from "#e2e/pages/run.ts";
import type { LayoutPage } from "#e2e/pages/shape.ts";

export { PUBLIC_PAGES } from "#e2e/pages/public.ts";
export { LAYOUT_ORGANIZER, type LayoutIds, type LayoutPage } from "#e2e/pages/shape.ts";

/**
 * Every page the layout check and the accessibility sweep walk once the run has an event (ADR-364, rules.md "Web UI").
 * One file a part of the product, so two people can change their pages' waiting texts at once: a new page is added to the
 * file of its part. Pages that need nothing from the run are in `PUBLIC_PAGES`.
 */
export const LAYOUT_PAGES: readonly LayoutPage[] = [
  ...OVERVIEW_PAGES,
  ...BUILD_PAGES,
  ...DESIGN_PAGES,
  ...RUN_PAGES,
  ...OFFICE_PAGES,
  ...EVENT_PUBLIC_PAGES,
  ...CONSOLE_PAGES,
];
