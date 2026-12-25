"use client";

import type { Language } from "@questify/shared";
import { usePathname } from "next/navigation";
import { pathAfterLanguage, translatorFor } from "#src/lib/language.ts";
import { SideMenu, type MenuLink } from "#src/ui/SideMenu.tsx";

/** The small menu of an organizer's pages that are not inside an event: its events and its team, under its name. */
export function OrganizerMenu({
  language,
  organizerId,
  organizerName,
}: Readonly<{ language: Language; organizerId: string; organizerName: string }>) {
  const t = translatorFor(language);
  const path = pathAfterLanguage(usePathname());
  const base = `/organizers/${organizerId}`;
  const line = (page: string, label: string, icon: MenuLink["icon"]): MenuLink => {
    const at = `${base}/${page}`;
    const inside = path.startsWith(`${at}/`) ? "within" : undefined;
    return {
      key: page,
      href: `/${language}${at}`,
      label,
      icon,
      current: path === at ? "page" : inside,
    };
  };
  return (
    <SideMenu
      language={language}
      store="questify:menu:organizer"
      groups={[
        {
          key: "organizer",
          label: organizerName,
          fixed: true,
          links: [
            line("events", t("events.title"), "list"),
            line("team", t("staff.team"), "users"),
          ],
        },
      ]}
    />
  );
}
