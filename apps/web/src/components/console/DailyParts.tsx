"use client";

import {
  DAILY_CADENCES,
  type AdminDailyQuestion,
  type DailyCadence,
  type DailyCadenceChange,
  type DailyConsole,
  type DailyKind,
  type Language,
} from "@questify/shared";
import { useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import styles from "#src/components/console/daily.module.css";
import { Part } from "#src/components/console/Parts.tsx";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  API,
  LANGUAGE_NAME_KEY,
  coveredUntil,
  formatDay,
  periodText,
  readCadenceChange,
  textIn,
  type CadenceState,
} from "#src/lib/console-daily.ts";
import { isolate, translatorFor, type Translate } from "#src/lib/language.ts";
import { Badge, Muted, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
/** Reads again what a call to this path of the daily API touched. */
type Changed = Readonly<{ changed: (path: string) => Promise<void> }>;

/** How far a plan reaches from today without a gap; `name` says whose it is where there are two. */
export function Reach({
  language,
  today,
  cover,
  name,
}: Speaks &
  Readonly<{
    today: string;
    cover: Readonly<{ coveredDays: number; warn: boolean }>;
    name?: string;
  }>) {
  const t = translatorFor(language);
  const until = coveredUntil(today, cover.coveredDays);
  const date = until === null ? "" : isolate(periodText(until, until, language));
  const says =
    name === undefined
      ? t(until === null ? "hq.daily.nothing" : "hq.daily.until", { date })
      : t(until === null ? "hq.daily.nothingIn" : "hq.daily.untilIn", { date, language: name });
  return <Badge tone={cover.warn ? "warning" : "success"}>{says}</Badge>;
}

const lengthSays = (change: DailyCadenceChange, language: Language, t: Translate): string =>
  change.from === undefined
    ? t("console.daily.cadence.unchanged")
    : t("console.daily.cadence.saved", { date: isolate(formatDay(change.from, language)) });

function LengthDialog({
  language,
  kind,
  state,
  changed,
  close,
}: Speaks & Changed & Readonly<{ kind: DailyKind; state: CadenceState; close: () => void }>) {
  const t = translatorFor(language);
  const { say, saved } = useToast();
  const { busy, send } = useChange(language, API);
  const [cadence, setCadence] = useState<DailyCadence>(state.next?.cadence ?? state.cadence);
  const [reads, setReads] = useState(false);
  const save = async () => {
    const path = "/cadence";
    const answer = await send({ method: "PUT", path, payload: { kind, cadence } });
    if (answer === null) {
      return;
    }
    const change = readCadenceChange(answer.body);
    if (change === undefined) {
      saved();
    } else {
      say(lengthSays(change, language, t));
    }
    // It goes once the page knows the new length, so whoever opens it again finds that one.
    setReads(true);
    await changed(path);
    close();
  };
  return (
    <ActionDialog
      language={language}
      title={t(`console.daily.cadence.label.${kind}`)}
      action={t("console.daily.cadence.save")}
      busy={busy || reads}
      cancel={close}
      send={() => void save()}
    >
      <Segments
        legend={<ScreenReaderOnly>{t(`console.daily.cadence.label.${kind}`)}</ScreenReaderOnly>}
        options={DAILY_CADENCES.map((value) => ({
          value,
          label: t(`console.daily.cadence.${value}`),
        }))}
        value={cadence}
        disabled={busy}
        change={setCadence}
      />
      {state.next === null ? null : (
        <Muted>
          {t("console.daily.cadence.pending", {
            date: isolate(formatDay(state.next.from, language)),
            cadence: t(`console.daily.cadence.${state.next.cadence}`),
          })}
        </Muted>
      )}
    </ActionDialog>
  );
}

/** How long each challenge, or each word, lasts (FR-1814): seldom changed, so it stands behind one small button. */
export function Length(
  props: Speaks & Changed & Readonly<{ kind: DailyKind; state: CadenceState }>,
) {
  const [open, setOpen] = useState(false);
  const label = translatorFor(props.language)(`console.daily.cadence.label.${props.kind}`);
  return (
    <>
      <IconButton icon="sliders" label={label} onClick={() => setOpen(true)} />
      {open ? <LengthDialog {...props} close={() => setOpen(false)} /> : null}
    </>
  );
}

type Leftover = DailyConsole["unused"][number];

const leftoverPath = ({ language, startsOn }: Leftover): string =>
  language === null ? `/challenges/${startsOn}` : `/words/${language}/${startsOn}`;

/** What stands on a day no period starts on any more, so nobody sees it: it can only be taken away. */
export function Leftovers({
  language,
  kind,
  unused,
  changed,
}: Speaks & Changed & Readonly<{ kind: DailyKind; unused: DailyConsole["unused"] }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { send } = useChange(language, API);
  const { ask, dialog } = useConfirmation(language);
  const rows = unused.filter((row) => row.kind === kind);
  useRowsFocus(rows.map(leftoverPath));
  if (rows.length === 0) {
    return dialog;
  }
  const nameOf = (row: Leftover): string => {
    const date = periodText(row.startsOn, row.startsOn, language);
    return row.language === null
      ? t("console.daily.unusedChallenge", { date })
      : t("console.daily.unusedWord", { language: t(LANGUAGE_NAME_KEY[row.language]), date });
  };
  const remove = (row: Leftover) =>
    ask({
      title: t("hq.daily.remove.title", { name: nameOf(row) }),
      body: t("hq.daily.leftover.body"),
      confirmLabel: t("liveOps.removeGo"),
      tone: "danger",
      run: async () => {
        const path = leftoverPath(row);
        if ((await send({ method: "DELETE", path })) !== null) {
          say(t("hq.daily.removed"));
          await changed(path);
        }
      },
    });
  return (
    <Part title={t("console.daily.unused")} info={infoTip(t, "hq.daily.leftover.body")}>
      <List>
        {rows.map((row) => (
          <ListRow
            key={leftoverPath(row)}
            language={language}
            title={nameOf(row)}
            tight
            action={
              <IconButton
                id={actionId(leftoverPath(row))}
                icon="trash"
                label={t("liveOps.rowAction", { action: t("liveOps.removeGo"), name: nameOf(row) })}
                onClick={() => remove(row)}
              />
            }
          />
        ))}
      </List>
      {dialog}
    </Part>
  );
}

/** The answers of a question as players read them, the right one with a check. */
export function Answers({
  language,
  question: { id, options, answer },
}: Speaks & Readonly<{ question: AdminDailyQuestion }>) {
  const t = translatorFor(language);
  return (
    <ul className={styles.answers}>
      {options.map((option, at) => {
        const right = at + 1 === answer;
        return (
          // The answers of a question stand in their own order and never move.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={`${id}-${at}`} className={right ? styles.right : undefined}>
            {right ? <Icon name="check" /> : null}
            <bdi>{textIn(option, language)}</bdi>
            {right ? <ScreenReaderOnly>{t("console.daily.rightAnswer")}</ScreenReaderOnly> : null}
          </li>
        );
      })}
    </ul>
  );
}
