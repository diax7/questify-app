"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState, type CSSProperties } from "react";
import { CommunityScene } from "#src/components/CommunityScene.tsx";
import { Saying } from "#src/components/VenueStage.tsx";
import { useStill, useTimeLeft } from "#src/components/venue-hooks.ts";
import { WinnersScene } from "#src/components/WinnersScene.tsx";
import { clockParts, type FinaleView } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import { revealViewOf, type RevealView } from "#src/lib/screen-reveal.ts";
import styles from "#src/components/scenes.module.css";

/** Every winner is up and nobody is alone: the list as a screen that opens late shows it. */
const everyone = (count: number): RevealView => ({ shown: count, alone: false, nextIn: null });

/**
 * How far the reveal of `count` winners has come, from when it started here (null: it is over, or this screen was not
 * there). It moves on by itself. A device that asked for no movement shows the whole list at once.
 */
export function useReveal(count: number, startedAt: number | null): RevealView {
  const still = useStill();
  const [now, setNow] = useState(() => Date.now());
  const view =
    startedAt === null || still
      ? everyone(count)
      : revealViewOf(count, Math.max(0, now - startedAt));
  const { nextIn } = view;
  useEffect(() => {
    if (nextIn === null) {
      return undefined;
    }
    const timer = setTimeout(() => setNow(Date.now()), nextIn);
    return () => clearTimeout(timer);
  }, [nextIn, now, startedAt]);
  return view;
}

/** Hours, minutes and seconds to the finale, always left to right so the digits keep their order in Arabic. */
function Countdown({
  startsAt,
  clockOffset,
  t,
}: Readonly<{ startsAt: number; clockOffset: number; t: Translate }>) {
  const left = useTimeLeft(startsAt, clockOffset);
  if (left <= 0) {
    return (
      <div className={styles.countdown}>
        <p className={styles.starting}>{t("screen.finale.starting")}</p>
      </div>
    );
  }
  const { hours, minutes, seconds } = clockParts(left);
  const units = [
    [hours, "screen.finale.hours"],
    [minutes, "screen.finale.minutes"],
    [seconds, "screen.finale.seconds"],
  ] as const;
  return (
    <div className={styles.countdown}>
      <p className={styles.countdownTitle}>{t("screen.finale.countdown")}</p>
      <div
        className={styles.clock}
        style={{ "--digits": (hours + minutes + seconds).length } as CSSProperties}
        dir="ltr"
        role="timer"
        aria-live="off"
      >
        {units.map(([value, label]) => (
          <span key={label} className={styles.unit}>
            <span className={styles.digits}>
              {[...value].map((digit, index) => (
                <i key={index}>{digit}</i>
              ))}
            </span>
            <span className={styles.unitName}>{t(label)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The finale scene (T-307b, FR-254, FR-255, FR-1621, CP2, CP16): the countdown, then the last push (the attached goal's
 * bar, and "not reached" when it was missed), then the winners once the owner revealed them, from the last place to the
 * first, each with a username and an avatar and no score. `clockOffset` keeps the countdown on the server's clock.
 */
export function FinaleScene({
  finale,
  view,
  clockOffset,
  language,
  t,
}: Readonly<{
  finale: FinaleView;
  view: RevealView;
  clockOffset: number;
  language: Language;
  t: Translate;
}>) {
  switch (finale.phase) {
    case "countdown":
      return <Countdown startsAt={finale.startsAt} clockOffset={clockOffset} t={t} />;
    case "push":
      return (
        <CommunityScene goal={finale.goal} language={language} t={t}>
          {finale.goal.status === "running" ? null : t("screen.finale.soon")}
        </CommunityScene>
      );
    case "waiting":
      return <Saying picture="guide-wait">{t("screen.finale.soon")}</Saying>;
    case "reveal":
      return (
        <WinnersScene
          winners={finale.winners}
          names={finale.names}
          view={view}
          language={language}
          t={t}
        />
      );
  }
}
