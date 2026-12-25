"use client";

import type { ChangeSetItem, Language } from "@questify/shared";
import { Fragment } from "react";
import styles from "#src/components/history/history.module.css";
import { fieldLabel } from "#src/lib/change-sets.ts";
import { changeText, type Telling } from "#src/lib/change-values.ts";
import { nameIn } from "#src/lib/console.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { Badge, Muted, Notice } from "#src/ui/Feedback.tsx";
import { Checkbox } from "#src/ui/Field.tsx";
import { FactList } from "#src/ui/Section.tsx";

const STATE_TONE = {
  ready: "info",
  invalid: "danger",
  stale: "warning",
  applied: "success",
  failed: "danger",
  discarded: "neutral",
} as const;

/** From what to what, or only that it changes when one of the two cannot be told in a line. */
function FromTo({
  t,
  now,
  next,
}: Readonly<{ t: Telling["t"]; now: string | null; next: string | null }>) {
  return now === null || next === null ? (
    t("editors.change.changed")
  ) : (
    <>
      {t("changeSets.now")}: <bdi>{now}</bdi>
      <br />
      {t("changeSets.new")}: <bdi>{next}</bdi>
    </>
  );
}

/** What the item changes: each field with what it is now and what it becomes, or with what a new thing has in it. */
function Values({ item, telling }: Readonly<{ item: ChangeSetItem; telling: Telling }>) {
  const { t } = telling;
  if (item.diff === null) {
    return null;
  }
  const { before, after } = item.diff;
  const told = (field: string, value: unknown) => changeText(item.target, field, value, telling);
  const made = (field: string) => told(field, after[field]) ?? t("office.included");
  return (
    <div className={styles.values}>
      <FactList label={t("changeSets.fields")}>
        {Object.keys(after).map((field) => (
          <Fragment key={field}>
            <dt>{fieldLabel(item.target, field, t)}</dt>
            <dd>
              {item.op === "add" ? (
                <bdi>{made(field)}</bdi>
              ) : (
                <FromTo t={t} now={told(field, before[field])} next={told(field, after[field])} />
              )}
            </dd>
          </Fragment>
        ))}
      </FactList>
    </div>
  );
}

/** The points and delete choices an item carries, in words (FR-1032). */
function Choices({ item, t }: Readonly<{ item: ChangeSetItem; t: Telling["t"] }>) {
  const { apply, points, quests } = item.choices;
  const lines = [
    apply === "future" || apply === "past" ? t(`changeSets.choice.${apply}`) : null,
    points === "keep" || points === "remove" ? t(`changeSets.choice.${points}`) : null,
    quests === "move" ? t("changeSets.choice.move") : null,
    quests === "delete" ? t("changeSets.choice.deleteQuests") : null,
  ].filter((line) => line !== null);
  return lines.map((line) => <Muted key={line}>{line}</Muted>);
}

/** Refusals that ask something. Whoever prepared the change was not asked, so here they only say that the event moved on. */
const ASKS: ReadonlySet<string | undefined> = new Set([
  "apply_required",
  "points_choice_required",
  "confirm_required",
]);

/** Why an item cannot be applied: its refusal in the API's own words, or that its target changed. */
function Problem({
  language,
  item,
  t,
}: Readonly<{ language: Language; item: ChangeSetItem; t: Telling["t"] }>) {
  if (item.state === "stale" || ASKS.has(errorCodeOf(item.problem))) {
    return <Notice tone="warning">{t("changeSets.stale")}</Notice>;
  }
  return item.problem === null ? null : (
    <Notice tone="danger">{describeProblem(item.problem, language, t).text}</Notice>
  );
}

/** Which of the changes are ticked, and the press that turns one; without it nothing can be ticked. */
export type Ticks = Readonly<{ on: (id: string) => boolean; turn: (id: string) => void }>;

function Change({
  telling,
  item,
  ticks,
}: Readonly<{ telling: Telling; item: ChangeSetItem; ticks: Ticks | undefined }>) {
  const { t, language } = telling;
  const name = item.name === null ? "" : nameIn(item.name, language);
  const label = (
    <>
      <strong>
        {t(`changeSets.op.${item.op}`)} · {t(`changeSets.target.${item.target}`)}
      </strong>{" "}
      <bdi>{name === "" ? t("changeSets.unnamed") : name}</bdi>
    </>
  );
  return (
    <li className={styles.change}>
      <div className={styles.head}>
        {ticks === undefined || item.state !== "ready" ? (
          <span>{label}</span>
        ) : (
          <Checkbox
            label={label}
            checked={ticks.on(item.id)}
            onChange={() => ticks.turn(item.id)}
          />
        )}
        {item.state === "ready" ? null : (
          <Badge tone={STATE_TONE[item.state]}>{t(`changeSets.state.${item.state}`)}</Badge>
        )}
      </div>
      <Problem language={language} item={item} t={t} />
      <Choices item={item} t={t} />
      <Values item={item} telling={telling} />
    </li>
  );
}

/** What a set would change, or has changed: each thing with its values now and after, and why one cannot be applied. */
export function Changes({
  telling,
  items,
  ticks,
}: Readonly<{ telling: Telling; items: readonly ChangeSetItem[]; ticks?: Ticks | undefined }>) {
  return (
    <ul className={styles.changes}>
      {items.map((item) => (
        <Change key={item.id} telling={telling} item={item} ticks={ticks} />
      ))}
    </ul>
  );
}
