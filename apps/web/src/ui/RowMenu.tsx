"use client";

import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import { MenuPanel, useMenu, type MenuItem, type MenuItems } from "#src/ui/Menu.tsx";
import styles from "#src/ui/menu.module.css";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

/** What a line does is a change unless it says otherwise, and a page it opens is there to read unless it says otherwise. */
const onlyReads = (item: MenuItem): boolean =>
  item.href === undefined ? item.reads === true : item.changes !== true;

/**
 * Everything that can be done with one row or one page, behind one "⋯" button. What is harmful stands last, in red. Where
 * nothing can be changed only the lines that read are left.
 */
export function RowMenu({
  language,
  title,
  items,
}: Readonly<{
  language: Language;
  /** What the menu is about, for its name ("More actions: Lantern quiz") and as the sheet's title on a phone. */
  title?: string | undefined;
  items: MenuItems;
}>) {
  const t = translatorFor(language);
  const { menu, trigger } = useMenu();
  const readOnly = useReadOnly();
  const shown = items
    .filter((item) => item !== null && item !== undefined && item !== false)
    .filter((item) => !readOnly || onlyReads(item));
  if (shown.length === 0) {
    return null;
  }
  const name = title === undefined ? t("studio.row.more") : t("studio.row.moreFor", { title });
  return (
    <span className={styles.holder}>
      <IconButton icon="more" label={name} {...trigger} />
      <MenuPanel
        menu={menu}
        name={name}
        title={title}
        sections={[
          { items: shown.filter((item) => item.danger !== true) },
          { items: shown.filter((item) => item.danger === true) },
        ]}
      />
    </span>
  );
}
