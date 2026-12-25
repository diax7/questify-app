"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { CSSProperties, ReactNode } from "react";
import { Picture, sized } from "#src/components/VenueStage.tsx";
import { useCountUp, useStill } from "#src/components/venue-hooks.ts";
import { percentOf, type CommunityGoal, type Milestone } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import styles from "#src/components/scenes.module.css";

/** The goal's steps as lanterns over the bar: each one catches light when everyone together reaches it. */
function Lanterns({ steps, target }: Readonly<{ steps: readonly Milestone[]; target: number }>) {
  return (
    <div className={styles.lanterns} aria-hidden="true">
      {steps.map((step) => (
        <span
          key={step.threshold}
          className={`${styles.lantern} ${step.isGoal ? styles.lanternGoal : ""}`}
          style={{ "--at": percentOf(step.threshold, target) } as CSSProperties}
        >
          <Picture
            key={String(step.reached)}
            name={step.reached ? "lantern-lit" : "lantern-unlit"}
            className={`${styles.lanternPicture} ${step.reached ? styles.catches : ""}`}
          />
        </span>
      ))}
    </div>
  );
}

/** How the goal ended, or nothing while it runs. */
function Ending({ status, t }: Readonly<{ status: CommunityGoal["status"]; t: Translate }>) {
  if (status === "running") {
    return null;
  }
  return (
    <p className={status === "reached" ? styles.reached : styles.quiet}>
      {t(status === "reached" ? "community.reached" : "screen.community.missed")}
    </p>
  );
}

/**
 * The community goal (FR-633) and the finale's last push: what everyone works for, one long bar, a lantern at each step
 * that lights when it is reached, and the numbers, which count up when an answer changes them.
 */
export function CommunityScene({
  goal,
  language,
  t,
  children,
}: Readonly<{
  goal: CommunityGoal;
  language: Language;
  t: Translate;
  /** What comes next, once the goal is over (the finale). */
  children?: ReactNode;
}>) {
  const title = textFor(goal.title, language);
  const done = Math.min(goal.progress, goal.target);
  const shown = useCountUp(done, useStill());
  return (
    <div className={styles.goal}>
      <p className={styles.question} style={sized(title)} dir="auto">
        {title}
      </p>
      <div className={styles.track}>
        <Lanterns steps={goal.steps} target={goal.target} />
        <div
          className={styles.bar}
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={goal.target}
          aria-valuenow={done}
        >
          <div className={styles.fill} style={{ inlineSize: `${percentOf(done, goal.target)}%` }} />
        </div>
      </div>
      <p className={styles.numbers}>
        <span>
          {t("community.progress", {
            progress: formatNumber(shown, language),
            target: formatNumber(goal.target, language),
          })}
        </span>
        <span className={styles.percent}>
          {formatNumber(percentOf(shown, goal.target), language)}%
        </span>
      </p>
      <Ending status={goal.status} t={t} />
      {children === undefined || children === null ? null : (
        <p className={styles.quiet}>{children}</p>
      )}
    </div>
  );
}
