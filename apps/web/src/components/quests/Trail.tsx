"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useCarry } from "#src/components/design/use-carry.ts";
import { QuestRow } from "#src/components/quests/QuestRow.tsx";
import styles from "#src/components/quests/quests.module.css";
import { StageBand } from "#src/components/quests/StageBand.tsx";
import type { Moves } from "#src/components/quests/use-moves.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { stageKey, stepsOf, type TrailQuest } from "#src/lib/quest-trail.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What a stage and a quest open, offer and hold in their menus; the page decides. */
export type TrailParts = Readonly<{
  /** The page says already that there is no quest yet. */
  bare: boolean;
  /** The quest whose drawer is open. */
  current: string | null;
  questHref: (quest: TrailQuest) => string | undefined;
  /** A quest's place on the page of codes; nowhere for whoever does not get to see them. */
  codeHref: (quest: TrailQuest) => string | undefined;
  stageHref: (stage: CategoryView) => string | undefined;
  /** One more quest in a stage; left out while none can be added. */
  add: ((stage: CategoryView) => void) | undefined;
  /** One more stage; left out while none can be added. */
  addStage: (() => void) | undefined;
  /** The next step of a quest with a clock of its own. */
  nextStep: (quest: TrailQuest) => ReactNode;
  questMenu: (quest: TrailQuest) => MenuItems;
  stageMenu: (stage: CategoryView) => MenuItems;
}>;

/** A row that was moved from its menu keeps the focus on it: the browser lets go of what is taken to another place. */
function useFocusOnMoved() {
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef<string | null>(null);
  useEffect(() => {
    const id = moved.current;
    if (id === null) {
      return;
    }
    moved.current = null;
    box.current
      ?.querySelector(`[data-quest="${CSS.escape(id)}"]`)
      ?.closest("li")
      ?.querySelector<HTMLElement>("button[aria-haspopup]")
      ?.focus();
  });
  return {
    box,
    follow: (id: string) => {
      moved.current = id;
    },
  };
}

/** Where the trail goes on: one more stage after the last. It is no stop yet, so nothing is carried past it. */
function TrailEnd({ language, add }: Readonly<{ language: Language; add: () => void }>) {
  const t = useTranslator(language);
  return (
    <li className={styles.end} data-editor="">
      <button type="button" onClick={add}>
        <span className={styles.nextStop}>
          <Icon name="plus" />
        </span>
        {t("quests.addCategory")}
      </button>
    </li>
  );
}

/**
 * The event's quests as the trail players walk (OD-31): every stage, then its quests in their order. A quest is carried to
 * its place by its handle, into another stage too, or moved from its menu, which is the keyboard's way. While something
 * narrows the list, the order cannot be changed.
 */
export function Trail({
  language,
  stages,
  shown,
  narrowed,
  moves,
  moving,
  parts,
}: Readonly<{
  language: Language;
  stages: readonly CategoryView[];
  shown: readonly TrailQuest[];
  /** A search or a filter leaves some of them out. */
  narrowed: boolean;
  moves: Moves;
  /** The order can be changed. */
  moving: boolean;
  parts: TrailParts;
}>) {
  const t = useTranslator(language);
  const { box, follow } = useFocusOnMoved();
  const { keys, move, put, step } = moves;
  const { order, grip, slide } = useCarry({ list: box, keys, move, put });
  const rows = new Map(shown.map((one) => [one.quest.id, one]));
  const bands = new Map(stages.map((stage, at) => [stageKey(stage.id), { stage, number: at + 1 }]));
  const held = new Set(shown.map(({ quest }) => quest.categoryId));
  const longest = Math.max(
    1,
    ...shown.map(({ quest }) => formatNumber(quest.points, language).length),
  );
  const go = (questId: string, by: -1 | 1) => () => {
    slide();
    follow(questId);
    step(questId, by);
  };
  const orderMenu = (questId: string): MenuItems => {
    const { up, down } = stepsOf(keys, questId);
    return [
      moving && up && { label: t("design.up"), icon: "arrowUp", select: go(questId, -1) },
      moving && down && { label: t("design.down"), icon: "arrowDown", select: go(questId, 1) },
    ];
  };
  const drawn = order.map((key) => {
    const band = bands.get(key);
    if (band !== undefined) {
      const { stage, number } = band;
      return narrowed && !held.has(stage.id) ? null : (
        <StageBand
          key={key}
          language={language}
          stage={stage}
          number={number}
          stages={stages}
          bare={parts.bare}
          href={parts.stageHref(stage)}
          add={parts.add === undefined ? undefined : () => parts.add?.(stage)}
          menu={parts.stageMenu(stage)}
        />
      );
    }
    const one = rows.get(key);
    return one === undefined ? null : (
      <QuestRow
        key={key}
        language={language}
        one={one}
        href={parts.questHref(one)}
        codeHref={parts.codeHref(one)}
        grip={moving ? grip(key) : undefined}
        action={parts.nextStep(one)}
        menu={[...orderMenu(key), ...parts.questMenu(one)]}
        current={parts.current === key}
      />
    );
  });
  return (
    <div
      ref={box}
      className={styles.trail}
      data-moving={moving && shown.length > 0 ? "" : undefined}
      style={{ "--digits": longest } as CSSProperties}
    >
      <List ordered label={t("quests.title")}>
        {drawn}
        {narrowed || parts.addStage === undefined ? null : (
          <TrailEnd language={language} add={parts.addStage} />
        )}
      </List>
      <ScreenReaderOnly>
        <span role="status">{moves.told}</span>
      </ScreenReaderOnly>
    </div>
  );
}
