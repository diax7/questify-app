"use client";

import type { Language } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useSignOut } from "#src/components/useSignOut.tsx";
import type { AccountInfo } from "#src/lib/account.ts";
import {
  LANGUAGE_NAMES,
  otherLanguage,
  pathAfterLanguage,
  translatorFor,
} from "#src/lib/language.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import { MenuPanel, useMenu, type MenuItem, type MenuItems } from "#src/ui/Menu.tsx";

/** Someone who runs events for many organizers picks one on the home page, which lists them all. */
const NAMED = 5;

/**
 * Everything about the signed-in person, behind one button at the end of the top bar: their account, the team of the
 * organizer whose pages are open, their other organizers, the other language, and the way out.
 */
export function AccountMenu({
  language,
  account,
  mayStart,
}: Readonly<{
  language: Language;
  account: AccountInfo;
  /** Offers a new organizer: in the dashboard, not in the console. */
  mayStart: boolean;
}>) {
  const t = translatorFor(language);
  const { menu, trigger } = useMenu();
  const signOut = useSignOut(language);
  const others = organizerLines(account, language);
  return (
    <span>
      <IconButton icon="user" label={t("studio.menu.account")} {...trigger} />
      <MenuPanel
        menu={menu}
        name={t("studio.menu.account")}
        title={account.email ?? undefined}
        titleOn="always"
        sections={[
          { items: ownLines(account, language) },
          {
            label: others.length === 0 ? undefined : t("studio.menu.switchOrganizer"),
            items: [
              ...others,
              mayStart && {
                label: t("staff.newOrganizer"),
                icon: "plus",
                href: `${account.dashboard}/${language}/organizers/new`,
              },
            ],
          },
          {
            items: [
              useLanguageLine(language),
              { label: t("staff.signOut"), icon: "signOut", select: signOut.ask },
            ],
          },
        ]}
      />
      {signOut.parts}
    </span>
  );
}

function ownLines({ organizerId, dashboard }: AccountInfo, language: Language): MenuItems {
  const t = translatorFor(language);
  return [
    { label: t("staff.account"), icon: "user", href: `/${language}/account` },
    organizerId !== undefined && {
      label: t("staff.team"),
      icon: "users",
      href: `${dashboard}/${language}/organizers/${organizerId}/team`,
    },
  ];
}

/** The organizers a person can change to; past a handful, the last line leads to the page with all of them. */
function organizerLines(
  { organizers, organizerId, dashboard }: AccountInfo,
  language: Language,
): readonly MenuItem[] {
  const others = organizers.filter(({ id }) => id !== organizerId);
  const lines = others.slice(0, NAMED).map(({ id, name }): MenuItem => ({
    label: name,
    href: `${dashboard}/${language}/organizers/${id}/events`,
  }));
  return others.length <= NAMED
    ? lines
    : [
        ...lines,
        {
          label: translatorFor(language)("staff.organizers"),
          icon: "list",
          href: `${dashboard}/${language}`,
        },
      ];
}

/** The same page in the other language, with whatever its address holds open. */
function useLanguageLine(language: Language): MenuItem {
  const path = pathAfterLanguage(usePathname());
  const query = useSearchParams().toString();
  const other = otherLanguage(language);
  return {
    label: translatorFor(language)("shell.switchLanguage", { language: LANGUAGE_NAMES[other] }),
    icon: "globe",
    href: `/${other}${path}${query === "" ? "" : `?${query}`}`,
    hrefLang: other,
  };
}
