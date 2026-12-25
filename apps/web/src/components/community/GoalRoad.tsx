"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { CSSProperties } from "react";
import styles from "#src/components/community/community.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Bilingual, Goal, GoalStep } from "#src/lib/community.ts";
import { isolate } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import { Meter, Muted, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** What a step gives, in the words players read; what a team wrote itself keeps the direction of its language. */
function useGives(language: Language, paidTo: Goal["paidTo"]) {
  const t = useTranslator(language);
  const written = (words: Bilingual) => isolate(textFor(words, language));
  return ({ reward: { kind, points, moment, unlock } }: GoalStep): string => {
    if (kind === "points") {
      return t(paidTo === "everyone" ? "community.forEveryone" : "community.forContributors", {
        points: formatNumber(points ?? 0, language),
      });
    }
    if (kind === "unlock" && unlock !== null) {
      return t("community.reward.unlock", { name: written(unlock.name) });
    }
    return moment === null ? t("community.page.reward.nothing") : written(moment);
  };
}

/** How the points of a reached step get to the players. */
function Paid({ language, step }: Readonly<{ language: Language; step: GoalStep }>) {
  const t = useTranslator(language);
  const { paid, due, skipped } = step;
  const number = (count: number) => formatNumber(count, language);
  return step.reward.kind !== "points" || paid + due + skipped === 0 ? null : (
    <Muted as="span">
      {t("community.page.payouts", {
        paid: number(paid),
        due: number(due),
        skipped: number(skipped),
      })}
    </Muted>
  );
}

/** One step on the way: its number, with a check mark once everybody together got there, and what it gives under it. */
function Step({
  language,
  step,
  gives,
}: Readonly<{ language: Language; step: GoalStep; gives: string }>) {
  const t = useTranslator(language);
  const reached = step.reachedAt !== null;
  return (
    <li data-reached={reached ? "" : undefined}>
      <span className={styles.at}>
        <Icon name={reached ? "check" : "flag"} />
        {formatNumber(step.threshold, language)}
        {reached ? <ScreenReaderOnly> {t("community.reached")}</ScreenReaderOnly> : null}
      </span>
      <span>{gives}</span>
      <Paid language={language} step={step} />
    </li>
  );
}

const shareOf = (count: number, target: number): number =>
  target === 0 ? 0 : Math.min(1, count / target);

/**
 * A column under each stretch of the bar, as wide as that stretch; one between two marks close together is wider. The style
 * sheet counts the steps: without room for all these columns there is a line for each step.
 */
const columnsOf = (steps: readonly GoalStep[]) =>
  ({
    "--steps": steps.length,
    "--stretches": steps
      .map(({ threshold }, at) => `minmax(8rem, ${threshold - (steps[at - 1]?.threshold ?? 0)}fr)`)
      .join(" "),
  }) as CSSProperties;

/** The way to the goal, under its row: how far everybody together is, a mark at every milestone, and what each step gives. */
export function GoalRoad({ language, goal }: Readonly<{ language: Language; goal: Goal }>) {
  const t = useTranslator(language);
  const gives = useGives(language, goal.paidTo);
  const { progress, target, steps } = goal;
  return (
    <li className={styles.road}>
      <div className={styles.way}>
        <Meter
          share={shareOf(progress, target)}
          reading={{
            label: t("community.bar"),
            now: Math.min(progress, target),
            max: target,
            text: t("community.progress", {
              progress: formatNumber(progress, language),
              target: formatNumber(target, language),
            }),
          }}
        />
        {steps
          .filter(({ isGoal }) => !isGoal)
          .map(({ threshold, reachedAt }) => (
            <span
              key={threshold}
              className={styles.mark}
              data-reached={reachedAt === null ? undefined : ""}
              style={{ insetInlineStart: `${shareOf(threshold, target) * 100}%` }}
            />
          ))}
      </div>
      <div className={styles.under} style={columnsOf(steps)}>
        <ol className={styles.steps}>
          {steps.map((step) => (
            <Step key={step.threshold} language={language} step={step} gives={gives(step)} />
          ))}
        </ol>
      </div>
    </li>
  );
}
