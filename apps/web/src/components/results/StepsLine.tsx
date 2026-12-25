"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/results/results.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { dateIn, dateTime } from "#src/lib/clock.ts";
import type { Results } from "#src/lib/prizes.ts";
import {
  RESULT_STEPS,
  prizesOut,
  stepState,
  type ResultStep,
  type StepState,
} from "#src/lib/result-steps.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** One word each, so that three stand beside each other on a phone. */
const NAMES = {
  confirm: { todo: "office.step.confirm", done: "office.step.confirmed" },
  reveal: { todo: "office.step.reveal", done: "office.step.revealed" },
  handOver: { todo: "office.step.handOver", done: "results.status.handedOver" },
} as const satisfies Record<ResultStep, Readonly<Record<"todo" | "done", string>>>;

/** Under a step: the day it was done, or how many prizes still wait, as large as nothing else on the page. */
function StepFact({
  language,
  step,
  state,
  results: { confirmedAt, revealedAt, places },
}: Readonly<{ language: Language; step: ResultStep; state: StepState; results: Results }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  if (step !== "handOver") {
    const at = step === "confirm" ? confirmedAt : revealedAt;
    return at === null ? null : <span>{dateIn(new Date(at), zone, language)}</span>;
  }
  const { all, given, waiting } = prizesOut(places);
  const number = (count: number) => formatNumber(count, language);
  switch (state) {
    case "later":
      return null;
    case "now":
      return (
        <span className={styles.waiting}>
          <b>{number(waiting)}</b>
          <span>{t("office.waiting")}</span>
        </span>
      );
    case "done":
      return <span>{t("office.doneOf", { done: number(given), all: number(all) })}</span>;
  }
}

function Step({
  name,
  state,
  children,
}: Readonly<{ name: string; state: StepState; children: ReactNode }>) {
  return (
    <li
      className={styles.step}
      data-state={state}
      aria-current={state === "now" ? "step" : undefined}
    >
      <img
        src={WEB_ART[state === "done" ? "lantern-lit" : "lantern-unlit"]}
        alt=""
        width={48}
        height={48}
      />
      <strong>{name}</strong>
      {children}
    </li>
  );
}

/** A day with its time that stays on one line, wherever the sentence around it breaks. */
const unbroken = (words: string): string => words.replaceAll(" ", "\u00A0");

/** The one line under the steps, as wide as all three: until when, or who the next step waits for. */
function Until({
  language,
  results: { state, endsAt, claimUntil, places },
  owner,
}: Readonly<{ language: Language; results: Results; owner: boolean }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const timed = (says: "office.eventEnds" | "office.collectBy", iso: string | null) =>
    iso === null ? null : (
      <p className={styles.until}>
        <Icon name="clock" />
        {t(says, { date: unbroken(dateTime(new Date(iso), zone, language)) })}
      </p>
    );
  switch (state) {
    case "not_ended":
      return timed("office.eventEnds", endsAt);
    case "revealed":
      return prizesOut(places).waiting === 0 ? null : timed("office.collectBy", claimUntil);
    default:
      return owner ? null : (
        <p className={styles.until}>
          <Badge tone="info">{t("studio.state.waitingOwner")}</Badge>
        </p>
      );
  }
}

/**
 * What is left to do once an event is over, on one line (OD-57): confirm the places, reveal the winners, hand the prizes
 * over. A lantern is lit when its step is done. While prizes wait, their number stands under the last one and the day they
 * are collected by under all three. Without a prize among the places the line ends with the reveal.
 */
export function StepsLine({
  language,
  results,
  owner,
}: Readonly<{ language: Language; results: Results; owner: boolean }>) {
  const t = useTranslator(language);
  const steps = RESULT_STEPS.filter(
    (step) => step !== "handOver" || prizesOut(results.places).all > 0,
  );
  return (
    <div className={styles.closing}>
      <ol className={styles.steps}>
        {steps.map((step) => {
          const state = stepState(step, results);
          return (
            <Step
              key={step}
              name={t(NAMES[step][state === "done" ? "done" : "todo"])}
              state={state}
            >
              <StepFact language={language} step={step} state={state} results={results} />
            </Step>
          );
        })}
      </ol>
      <Until language={language} results={results} owner={owner} />
    </div>
  );
}
