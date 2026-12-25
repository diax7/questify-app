"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { Fold } from "#src/components/event/Fold.tsx";
import { eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { StepButton, type HereSteps } from "#src/components/overview/EventHead.tsx";
import { Lanterns } from "#src/components/overview/Lanterns.tsx";
import { OneLanguageLine } from "#src/components/overview/OneLanguage.tsx";
import styles from "#src/components/overview/overview.module.css";
import type { Standing } from "#src/components/overview/use-activation.ts";
import { StatusMark } from "#src/components/ReadinessParts.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import {
  ACTIVATION_ID,
  isActivation,
  type Checklist,
  type CheckRow,
  type Step,
} from "#src/lib/overview.ts";
import { itemLine, itemTitle, readinessHref } from "#src/lib/readiness.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { nameInfo } from "#src/ui/name-info.ts";
import { SubHeading } from "#src/ui/Section.tsx";

type Around = Readonly<{
  info: EventInfo;
  standing: Standing;
  /** The steps that are done on this page. */
  here: HereSteps;
}>;

/** Whose turn it is, when it is not this person's. */
function Turn({ language, row }: Readonly<{ language: Language; row: CheckRow }>) {
  const t = useTranslator(language);
  return row.waitsFor === null ? null : (
    <Badge tone="info">
      {t(row.waitsFor === "owner" ? "studio.state.waitingOwner" : "studio.state.waitingQuestify")}
    </Badge>
  );
}

/** How long ago Questify was asked; the moment itself, in the event's zone, is its tooltip (OD-15). */
function Asked({ language, iso }: Readonly<{ language: Language; iso: string }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return (
    <time dateTime={iso} title={formatEventTime(new Date(iso), zone, language)}>
      {t("studio.askedAt", { time: agoText(minutesSince(iso, Date.now()), language) })}
    </time>
  );
}

/** What the line reads now. The activation says when it was asked for, and that a price is agreed outside Questify. */
function Reads({ info, standing: { askedAt }, row }: Around & Readonly<{ row: CheckRow }>) {
  const { language } = info;
  const t = useTranslator(language);
  if (!isActivation(row)) {
    return itemLine(t, row.item, language);
  }
  return (
    <span id={ACTIVATION_ID} className={styles.withInfo}>
      {row.waitsFor !== "questify" ? (
        itemLine(t, row.item, language)
      ) : askedAt === null ? null : (
        <Asked language={language} iso={askedAt} />
      )}
      {row.item.status === "done"
        ? null
        : nameInfo(infoTip(t, "activation.priceNote"), itemTitle(t, row.item))}
    </span>
  );
}

/** The one press that moves a line on. Asking Questify needs fewer words here: the line already says for what. */
function LineStep({
  info,
  standing,
  here,
  row,
  step,
}: Around & Readonly<{ row: CheckRow; step: Step }>) {
  const t = useTranslator(info.language);
  const asks = isActivation(row);
  return (
    <StepButton
      info={info}
      step={step}
      here={here}
      busy={asks && standing.busy}
      size="sm"
      name={itemTitle(t, row.item)}
      label={asks ? t("studio.ask") : undefined}
    />
  );
}

/** One line: where it stands, what it reads now, and the one press that moves it on. */
export function CheckLine({ row, ...around }: Around & Readonly<{ row: CheckRow }>) {
  const { info, standing, here } = around;
  const { language } = info;
  const t = useTranslator(language);
  const { item, step, waitsFor } = row;
  const onThisPage = isActivation(row) || (step !== null && here[step.path] !== undefined);
  const menu: MenuItems = [
    waitsFor === "questify" &&
      standing.withdraw !== null && {
        label: t("activation.withdraw"),
        icon: "undo",
        select: standing.withdraw,
      },
  ];
  return (
    <ListRow
      language={language}
      title={itemTitle(t, item)}
      href={onThisPage ? undefined : readinessHref(eventPages(info), item.key)}
      picture={<StatusMark status={item.status} />}
      state={<Turn language={language} row={row} />}
      facts={[<Reads key="reads" {...around} row={row} />]}
      action={step === null ? undefined : <LineStep {...around} row={row} step={step} />}
      menu={menu}
    />
  );
}

/** A group of lines under its name and their number. */
function Group({
  title,
  rows,
  ...around
}: Around & Readonly<{ title: string; rows: readonly CheckRow[] }>) {
  return rows.length === 0 ? null : (
    <section className={styles.group} aria-label={title}>
      <SubHeading as="h2">
        {title}{" "}
        <span className={styles.count}>{formatNumber(rows.length, around.info.language)}</span>
      </SubHeading>
      <List>
        {rows.map((row) => (
          <CheckLine key={row.item.key} {...around} row={row} />
        ))}
      </List>
    </section>
  );
}

/** How far it is: a lantern for each line, lit when it is ready, and the same in words. */
export function Progress({
  language,
  checklist: { done, total },
}: Readonly<{ language: Language; checklist: Checklist }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  return (
    <div className={styles.progress} data-testid="readiness-counts">
      <Lanterns done={done} total={total} />
      <strong>{t("studio.ready", { done: number(done), total: number(total) })}</strong>
    </div>
  );
}

/**
 * What is still missing before the event starts (FR-1845, OD-28): needed first, then what is worth a look, each with the
 * one press that settles it, and what is ready folded away. It blocks nothing, and offers nothing this person cannot do.
 */
export function ChecklistGroups({
  checklist: { needed, check, ready },
  ...around
}: Around & Readonly<{ checklist: Checklist }>): ReactNode {
  const { language } = around.info;
  const t = useTranslator(language);
  return (
    <>
      <Group {...around} title={t("studio.need")} rows={needed} />
      <Group {...around} title={t("studio.check")} rows={check} />
      <OneLanguageLine info={around.info} />
      {ready.length === 0 ? null : (
        <Fold
          group
          title={
            <>
              {t("studio.readyList")}{" "}
              <span className={styles.count}>{formatNumber(ready.length, language)}</span>
            </>
          }
        >
          <List label={t("studio.readyList")}>
            {ready.map((row) => (
              <CheckLine key={row.item.key} {...around} row={row} />
            ))}
          </List>
        </Fold>
      )}
    </>
  );
}
