import type { Language } from "@questify/shared";
import type { useTranslator } from "#src/components/TermsScope.tsx";
import { setupPath, stepOfPage } from "#src/lib/setup.ts";
import type { MenuItem } from "#src/ui/Menu.tsx";

/**
 * "Explain this" in the menu of a page that has a step of the guided setup (FR-1756): it opens that step alone, and its
 * Done returns to this page. Null for a page with no step, which a menu leaves out.
 */
export function explainItem(
  place: Readonly<{ language: Language; organizerId: string; eventId: string }>,
  slug: string,
  t: ReturnType<typeof useTranslator>,
): MenuItem | null {
  const step = stepOfPage(slug);
  return step === undefined
    ? null
    : {
        label: t("setup.explain"),
        icon: "help",
        href: setupPath(place, { step, only: true, from: slug }),
        changes: true,
      };
}
