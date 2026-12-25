"use client";

import type { Language } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useConsoleWaits } from "#src/components/console/ConsoleScope.tsx";
import { askForPlayer } from "#src/lib/asked-player.ts";
import { CONSOLE_GROUPS, CONSOLE_PAGES, consolePageAt } from "#src/lib/console-nav.ts";
import { findInConsole, playerIn } from "#src/lib/console-search.ts";
import { pathAfterLanguage, translatorFor } from "#src/lib/language.ts";
import { linkOf, menuGroups, menuPlaces, menuTabs, waitingOn } from "#src/lib/menu-rows.ts";
import { MenuCount } from "#src/ui/MenuCount.tsx";
import type { MenuStep } from "#src/ui/MenuResults.tsx";
import { PageTabs } from "#src/ui/PageTabs.tsx";
import { MENU_COUNT_ID } from "#src/ui/ShellFrame.tsx";
import { SideMenu } from "#src/ui/SideMenu.tsx";

/** The console's pages as the open page sees them. */
function useConsolePages(language: Language) {
  const open = consolePageAt(pathAfterLanguage(usePathname()).replace(/^\/console/, ""));
  return {
    rows: CONSOLE_PAGES,
    base: `/${language}/console`,
    t: translatorFor(language),
    open,
    lit: linkOf(CONSOLE_PAGES, open),
    waits: useConsoleWaits(),
  };
}

/** What the search asks the server for beside the pages it knows: a player, or an event's code and the organizers. */
function stepFor(typed: string, language: Language): MenuStep {
  const t = translatorFor(language);
  const pages = `/${language}/console`;
  const player = playerIn(typed);
  if (player === null) {
    return {
      label: t("hq.find.place"),
      icon: "search",
      run: () => findInConsole(typed, pages),
    };
  }
  const href = `${pages}/players`;
  return {
    label: t("hq.find.player"),
    icon: "search",
    run: async () => {
      askForPlayer(player);
      const place = {
        key: "found",
        href,
        label: t("console.players.title"),
        icon: "users",
      } as const;
      return { kind: "open", place };
    },
  };
}

/** The menu of the console: six groups, of which only the open page's stands open, and what waits in each. */
export function ConsoleMenu({ language }: Readonly<{ language: Language }>) {
  const pages = useConsolePages(language);
  return (
    <SideMenu
      language={language}
      groups={menuGroups({ ...pages, groups: CONSOLE_GROUPS })}
      store="questify:menu:console"
      search={{
        label: pages.t("hq.search"),
        none: pages.t("hq.noResults"),
        places: menuPlaces(pages),
        step: (typed) => stepFor(typed, language),
      }}
    />
  );
}

/** The sister pages of the open console page. The console's frame gives them to every page's head, so no page draws them. */
export function ConsoleTabs({ language }: Readonly<{ language: Language }>) {
  const view = useSearchParams().get("view");
  return <PageTabs {...menuTabs({ ...useConsolePages(language), view })} />;
}

/** Everything that waits in the console, on a phone's Menu button. */
export function ConsoleMenuCount({ language }: Readonly<{ language: Language }>) {
  const count = waitingOn(useConsoleWaits());
  const says = translatorFor(language)("studio.menu.waiting", { count });
  return <MenuCount id={MENU_COUNT_ID} count={count} says={says} />;
}
