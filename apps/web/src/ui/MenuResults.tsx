"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState, type RefObject } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { placesFor, type MenuPlace } from "#src/lib/menu-places.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import styles from "#src/ui/side-menu.module.css";

export type StepAnswer =
  /** What it found, to choose from. Nothing is an answer too. */
  | Readonly<{ kind: "found"; places: readonly MenuPlace[] }>
  /** The one thing that can be meant: it opens at once. */
  | Readonly<{ kind: "open"; place: MenuPlace }>
  | Readonly<{ kind: "failed" }>;

/**
 * A further place to look, offered as the last line under the pages a search finds. It asks the server, so it waits for
 * Enter or a press and never runs while someone types.
 */
export type MenuStep = Readonly<{
  label: string;
  icon: IconName;
  run: () => Promise<StepAnswer>;
}>;

export type MenuSearch = Readonly<{
  /** The field's name and placeholder: what can be typed. */
  label: string;
  /** Said when nothing is found. */
  none: string;
  places: readonly MenuPlace[];
  /** Runs when the person goes to the field, for places that are read then. */
  opened?: () => void;
  /** A further place to look for what is typed; null when there is none for it. */
  step?: (query: string) => MenuStep | null;
}>;

type Parts = Readonly<{
  list: RefObject<HTMLUListElement | null>;
  field: RefObject<HTMLInputElement | null>;
  clear: () => void;
}>;

/**
 * What a menu's search finds. The first line is what Enter opens, so it is also said to a screen reader. A place that
 * opens at once is pressed like any link here, so unsaved edits are asked about and a phone's sheet closes.
 */
export function MenuResults({
  language,
  query,
  search,
  field,
  clear,
}: Omit<Parts, "list"> & Readonly<{ language: Language; query: string; search: MenuSearch }>) {
  const list = useRef<HTMLUListElement>(null);
  const step = search.step?.(query.trim()) ?? null;
  const { answer, ask } = useStep(query, step);
  useArrival(answer, { list, field, clear });
  const found = [...placesFor(query, search.places), ...placesIn(answer)];
  const further = isDone(answer) ? null : step;
  return (
    <>
      <Outcome
        language={language}
        answer={answer}
        first={found[0]?.label ?? further?.label}
        none={search.none}
      />
      <ul ref={list} className={styles.list}>
        {found.map((place) => (
          <Place key={place.key} place={place} />
        ))}
        {further === null ? null : (
          <Further language={language} step={further} busy={answer === "busy"} ask={ask} />
        )}
      </ul>
    </>
  );
}

/** What the step has said to the text that stands in the field now. */
type Answer = StepAnswer | "busy" | null;

/** Whether the step has given all it has: after a failure it is offered again. */
const isDone = (answer: Answer): boolean =>
  answer !== null && answer !== "busy" && answer.kind !== "failed";

const opensAtOnce = (answer: Answer): boolean =>
  answer !== null && answer !== "busy" && answer.kind === "open";

function placesIn(answer: Answer): readonly MenuPlace[] {
  if (answer === null || answer === "busy" || answer.kind === "failed") {
    return [];
  }
  return answer.kind === "open" ? [answer.place] : answer.places;
}

/** Runs the step. An answer that comes after the text has changed is dropped. */
function useStep(query: string, step: MenuStep | null) {
  const [asked, setAsked] = useState<Readonly<{ query: string; answer: Answer }> | null>(null);
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  });
  const answer = asked?.query === query ? asked.answer : null;
  const ask = async () => {
    if (step === null || answer === "busy") {
      return;
    }
    setAsked({ query, answer: "busy" });
    const told = await step.run();
    const wanted = latest.current === query ? { query, answer: told } : null;
    // Another text may have been asked about meanwhile: its own answer is still to come.
    setAsked((now) => (now?.query === query ? wanted : now));
  };
  return { answer, ask };
}

/** One element for all that is said, so a screen reader hears each change. It is in sight when there is nothing to press. */
function Outcome({
  language,
  answer,
  first,
  none,
}: Readonly<{ language: Language; answer: Answer; first: string | undefined; none: string }>) {
  const t = translatorFor(language);
  const failed = answer !== null && answer !== "busy" && answer.kind === "failed";
  if (failed || first === undefined) {
    return (
      <div role="status" className={styles.none}>
        {failed ? t("state.failed") : none}
      </div>
    );
  }
  return (
    <div role="status">
      <ScreenReaderOnly>{answer === "busy" ? t("common.loading") : first}</ScreenReaderOnly>
    </div>
  );
}

function Place({ place }: Readonly<{ place: MenuPlace }>) {
  return (
    <li>
      <AppLink className={styles.link} href={place.href}>
        <Icon name={place.icon} />
        <bdi className={styles.name}>{place.label}</bdi>
        {place.within === undefined ? null : <span className={styles.within}>{place.within}</span>}
      </AppLink>
    </li>
  );
}

function Further({
  language,
  step,
  busy,
  ask,
}: Readonly<{ language: Language; step: MenuStep; busy: boolean; ask: () => Promise<void> }>) {
  return (
    <li>
      <button type="button" className={styles.link} aria-busy={busy} onClick={() => void ask()}>
        <Icon name={step.icon} />
        <span className={styles.name}>{step.label}</span>
        {busy ? (
          <span className={styles.within}>{translatorFor(language)("common.loading")}</span>
        ) : null}
      </button>
    </li>
  );
}

/** What happens when the step has answered: its one place opens, or the line that was pressed hands its focus on. */
function useArrival(answer: Answer, parts: Parts): void {
  const done = useRef<Answer>(null);
  useEffect(() => {
    if (done.current === answer || !isDone(answer)) {
      return;
    }
    done.current = answer;
    arrive(answer, parts);
  });
}

function arrive(answer: Answer, { list, field, clear }: Parts): void {
  const links = [...(list.current?.querySelectorAll("a") ?? [])];
  if (opensAtOnce(answer)) {
    links.at(-1)?.click();
    clear();
  } else if (document.activeElement === document.body) {
    (links[0] ?? field.current)?.focus();
  }
}
