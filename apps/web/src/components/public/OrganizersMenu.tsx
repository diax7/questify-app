"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuPanel, useMenu } from "#src/ui/Menu.tsx";
import styles from "#src/ui/shell.module.css";

/** For whoever runs events, at the end of the first page's bar: a first event of their own, or back to the ones they have. */
export function OrganizersMenu({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const { menu, trigger } = useMenu();
  return (
    <span className={styles.organizers}>
      <button type="button" {...trigger}>
        {t("visit.organizers")}
        <Icon name="chevron" mirror={false} />
      </button>
      <MenuPanel
        menu={menu}
        name={t("visit.organizers")}
        title={t("visit.organizers")}
        sections={[
          {
            items: [
              { label: t("visit.create"), icon: "plus", href: `/${language}/sign-up` },
              { label: t("staff.signIn"), icon: "user", href: `/${language}/sign-in` },
            ],
          },
        ]}
      />
    </span>
  );
}
