"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import { GoalState } from "#src/components/community/GoalState.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime, shortTime } from "#src/lib/clock.ts";
import { MEASURE_KEYS, type Goal } from "#src/lib/community.ts";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** The one quest or stage that counts, by its name; empty when all of them do. */
function countedName(
  { questId, categoryId }: Goal,
  stages: readonly CategoryView[],
  language: Language,
): string {
  const stage = stages.find(({ id }) => id === categoryId);
  if (stage !== undefined) {
    return textFor(stage.name, language);
  }
  const quest = stages.flatMap(({ quests }) => quests).find(({ id }) => id === questId);
  return quest === undefined ? "" : textFor(quest.title, language);
}

/** One community goal: its name, how it stands, what counts, when it runs and how far everybody together is. */
export function GoalRow({
  language,
  goal,
  stages,
  now,
  current,
  href,
  menu,
}: Readonly<{
  language: Language;
  goal: Goal;
  stages: readonly CategoryView[];
  now: number;
  /** Its drawer is open. */
  current: boolean;
  /** Left out where nothing can be changed any more. */
  href: string | undefined;
  menu: MenuItems;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const start = new Date(goal.startsAt);
  const end = new Date(goal.closesAt);
  const whole = (date: Date) => formatEventTime(date, zone, language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <ListRow
      language={language}
      art="flag-up"
      title={textFor(goal.title, language)}
      href={href}
      current={current}
      state={<GoalState language={language} goal={goal} />}
      facts={[
        t(MEASURE_KEYS[goal.measure]),
        countedName(goal, stages, language),
        <span
          key="runs"
          title={t("community.page.window", { start: whole(start), end: whole(end) })}
        >
          {t("community.page.window", {
            start: dayTime(start, now, zone, language),
            // Told from its start on, so the day they share is named once.
            end: shortTime(end, start.getTime(), zone, language),
          })}
        </span>,
      ]}
      figure={
        <strong>
          {t("community.progress", {
            progress: number(goal.progress),
            target: number(goal.target),
          })}
        </strong>
      }
      menu={menu}
    />
  );
}
