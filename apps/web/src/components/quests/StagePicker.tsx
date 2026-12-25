"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useRef } from "react";
import styles from "#src/components/quests/quests.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import type { ListFilter } from "#src/ui/ListToolbar.tsx";
import { MenuPanel, useMenu } from "#src/ui/Menu.tsx";

/** Names a stage's heading on the trail. */
export const headingOf = (stageId: string): string => `stage-${stageId}`;

/**
 * Leads to a stage of the trail: its band comes to the top of the page and its name has the focus. When a search or a
 * filter leaves that stage out, the whole trail comes back first.
 */
export function useWayToStage({ active, clear }: ListFilter): (stageId: string) => void {
  const wanted = useRef<string | null>(null);
  const go = (): boolean => {
    const heading =
      wanted.current === null ? null : document.getElementById(headingOf(wanted.current));
    if (heading === null) {
      return false;
    }
    wanted.current = null;
    heading.closest("li")?.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
    return true;
  };
  useEffect(() => void go());
  return (stageId) => {
    wanted.current = stageId;
    if (!go() && active) {
      clear();
    }
  };
}

/** The stages of the trail in one list, each with its number and how many quests it has, and one more after the last. */
export function StagePicker({
  language,
  stages,
  lead,
  add,
}: Readonly<{
  language: Language;
  stages: readonly CategoryView[];
  lead: (stageId: string) => void;
  /** Left out while none can be added. */
  add: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const { menu, trigger } = useMenu();
  const label = t("audience.categories");
  const number = (count: number) => (
    <span className={styles.count}>{formatNumber(count, language)}</span>
  );
  return (
    <>
      <Button className={styles.picker} {...trigger}>
        {label}
        {number(stages.length)}
        <Icon name="chevron" mirror={false} />
      </Button>
      <MenuPanel
        menu={menu}
        name={label}
        title={label}
        side="start"
        sections={[
          {
            items: stages.map(({ id, name, quests }, at) => ({
              label: `${formatNumber(at + 1, language)} · ${textFor(name, language)}`,
              state: number(quests.length),
              select: () => lead(id),
            })),
          },
          {
            items: [
              add !== undefined && { label: t("quests.addCategory"), icon: "plus", select: add },
            ],
          },
        ]}
      />
    </>
  );
}
