"use client";

import { formatNumber, type Language } from "@questify/shared";
import parts from "#src/components/console/console.module.css";
import styles from "#src/components/console/texts.module.css";
import { translatorFor } from "#src/lib/language.ts";
import { nameOf, type Part } from "#src/lib/text-screens.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuPanel, type MenuHandle } from "#src/ui/Menu.tsx";

type Speaks = Readonly<{ language: Language }>;

/** Names the heading over the texts of a screen. */
export const headId = (part: string): string => `screen-${part}`;

const Count = ({ language, part }: Speaks & Readonly<{ part: Part }>) => (
  <span className={parts.count}>{formatNumber(part.rows.length, language)}</span>
);

/**
 * The name of a screen over its texts. It stays in sight as long as they do, and a press on it opens the list of all
 * screens; without a `menu` there is no other one to go to.
 */
export function PartHead({
  language,
  part,
  menu,
  ask,
}: Speaks &
  Readonly<{
    part: Part;
    menu: string | undefined;
    ask: (part: string, button: HTMLButtonElement) => void;
  }>) {
  const name = nameOf(translatorFor(language), part);
  const named = (
    <>
      {part.screen === null ? <code dir="ltr">{name}</code> : name}{" "}
      <Count language={language} part={part} />
    </>
  );
  return (
    <h2 id={headId(part.id)} className={styles.head}>
      {menu === undefined ? (
        named
      ) : (
        <button
          type="button"
          popoverTarget={menu}
          aria-haspopup="menu"
          onClick={({ currentTarget }) => ask(part.id, currentTarget)}
        >
          {named}
          <Icon name="chevron" mirror={false} />
        </button>
      )}
    </h2>
  );
}

/**
 * Leads to the texts of a screen: its name comes to a stop under the search and has the focus. The rows around it are
 * drawn only then, and not every one is as high as the room that was kept for it, so it holds its place meanwhile.
 */
function leadTo(id: string): void {
  const part = document.getElementById(headId(id))?.parentElement ?? null;
  if (part === null) {
    return;
  }
  const toTop = () => part.scrollIntoView({ block: "start" });
  toTop();
  part.querySelector("button")?.focus({ preventScroll: true });
  const drawn = new ResizeObserver(toTop);
  drawn.observe(part.parentElement ?? part);
  setTimeout(() => drawn.disconnect(), 600);
}

/** Every screen that has a text in the list, with how many. It opens on the one (`at`) whose name was pressed. */
export function PartMenu({
  language,
  parts: all,
  menu,
  at,
}: Speaks & Readonly<{ parts: readonly Part[]; menu: MenuHandle; at: string | null }>) {
  const t = translatorFor(language);
  const label = t("hq.translations.screens");
  return (
    <MenuPanel
      menu={menu}
      name={label}
      title={label}
      side="start"
      sections={[
        {
          items: all.map((part) => ({
            id: part.id,
            label: nameOf(t, part),
            on: part.id === at,
            state: <Count language={language} part={part} />,
            select: () => leadTo(part.id),
          })),
        },
      ]}
    />
  );
}
