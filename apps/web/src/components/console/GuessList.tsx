"use client";

import { DAILY_LANGUAGES, formatNumber, type DailyLanguage, type Language } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/console/daily.module.css";
import { Finder } from "#src/components/console/Finder.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { NothingFound, Part } from "#src/components/console/Parts.tsx";
import { Segments } from "#src/components/event/Choices.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { API, LANGUAGE_NAME_KEY, readWordListPage } from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsolePages, type RowsPage } from "#src/lib/use-console-pages.ts";
import { useWordImport } from "#src/lib/use-word-import.ts";
import type { ImportOutcome } from "#src/lib/word-import-run.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";
import { Button } from "#src/ui/Button.tsx";
import { FileButton } from "#src/ui/FileButton.tsx";
import { Muted, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { BulletList } from "#src/ui/Section.tsx";
import { ShortLine } from "#src/ui/Text.tsx";

type Speaks = Readonly<{ language: Language }>;

const DIRECTION = { ar: "rtl", en: "ltr" } as const;
/** The API answers this many words a page. */
const PAGE = 100;

/** The words of the page `at`; there are more while the pages so far hold fewer than there are. */
function readPage(body: unknown, at = 1): RowsPage<string, number, number> | undefined {
  const page = readWordListPage(body);
  return page === undefined
    ? undefined
    : { rows: page.words, next: at * PAGE >= page.total ? null : at + 1, extra: page.total };
}

/** The language of the list shown, or of the words that are imported. */
function ListLanguage({
  language,
  quiet = false,
  value,
  disabled = false,
  change,
}: Speaks &
  Readonly<{
    /** Its name is only for a screen reader: the list under it says the rest. */
    quiet?: boolean;
    value: DailyLanguage;
    disabled?: boolean;
    change: (value: DailyLanguage) => void;
  }>) {
  const t = translatorFor(language);
  const name = t("console.words.listLanguage");
  return (
    <Segments
      legend={quiet ? <ScreenReaderOnly>{name}</ScreenReaderOnly> : name}
      options={DAILY_LANGUAGES.map((lang) => ({ value: lang, label: t(LANGUAGE_NAME_KEY[lang]) }))}
      value={value}
      disabled={disabled}
      change={change}
    />
  );
}

/** Lines that were not taken, as they were written. */
function Lines({ lines }: Readonly<{ lines: readonly string[] }>) {
  return (
    <BulletList>
      {lines.map((line, at) => (
        // The same line can stand in a list twice, and the list never changes.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={`${at}-${line}`} dir="auto">
          <ShortLine>{line}</ShortLine>
        </li>
      ))}
    </BulletList>
  );
}

/** What an import did: how many went in or out, and the lines that were not taken. */
function Outcome({ language, outcome }: Speaks & Readonly<{ outcome: ImportOutcome }>) {
  const t = translatorFor(language);
  const number = (value: number) => formatNumber(value, language);
  const { added, removed, total, tooLong, longSamples, refused, refusedCount, refusedCapped } =
    outcome;
  const hidden = refusedCount - refused.length;
  return (
    <DrawerPart
      arrives
      title={t("console.words.importResult", {
        added: number(added),
        removed: number(removed),
        total: number(total),
      })}
    >
      {tooLong === 0 ? null : (
        <>
          <p>{t("console.words.importTooLong", { count: number(tooLong) })}</p>
          <Lines lines={longSamples} />
        </>
      )}
      {refused.length === 0 ? null : (
        <>
          <p>{t("console.words.importRefused")}</p>
          <Lines lines={refused} />
        </>
      )}
      {hidden > 0 ? (
        <p>{t("console.words.importRefusedMore", { count: number(hidden) })}</p>
      ) : refusedCapped ? (
        <p>{t("console.words.importRefusedMaybe")}</p>
      ) : null}
    </DrawerPart>
  );
}

/** Many words at once, from a text or a file: into the list, or out of it. It stays open with what was not taken. */
function ImportDrawer({
  language,
  start,
  close,
  changed,
}: Speaks &
  Readonly<{ start: DailyLanguage; close: () => void; changed: (lang: DailyLanguage) => void }>) {
  const t = translatorFor(language);
  const [lang, setLang] = useState(start);
  const [mode, setMode] = useState<"add" | "remove">("add");
  const form = useWordImport(language, lang, () => changed(lang));
  const { ask, dialog } = useConfirmation(language);
  const send = () => {
    if (mode === "add" || form.ready === 0) {
      void form.send(mode);
      return;
    }
    ask({
      title: t("hq.daily.import.title"),
      body: t("hq.daily.import.body", { count: formatNumber(form.ready, language) }),
      confirmLabel: t("console.words.importRemove"),
      tone: "danger",
      run: () => form.send(mode),
    });
  };
  return (
    <FormDrawer
      language={language}
      title={t("console.words.import")}
      action={t(mode === "add" ? "console.words.importAdd" : "console.words.importRemove")}
      danger={mode === "remove"}
      busy={form.busy}
      unsaved={form.text !== "" && form.outcome === null}
      close={close}
      send={send}
    >
      <ListLanguage language={language} value={lang} disabled={form.busy} change={setLang} />
      <Segments
        legend={t("hq.daily.import.do")}
        options={[
          { value: "add", label: t("console.words.importAdd") },
          { value: "remove", label: t("console.words.importRemove") },
        ]}
        value={mode}
        disabled={form.busy}
        change={setMode}
      />
      <Field label={t("console.words.importField")} error={form.problem}>
        <Textarea
          dir={DIRECTION[lang]}
          lang={lang}
          value={form.text}
          readOnly={form.busy}
          onChange={(typed) => form.setText(typed.target.value)}
        />
      </Field>
      <Field label={t("console.words.importFile")}>
        <FileButton
          language={language}
          accept=".txt,text/plain"
          disabled={form.busy}
          onChange={(chosen) => void form.load(chosen)}
        />
      </Field>
      {form.ready === 0 ? null : (
        <Muted>
          {t("console.words.importReady", { count: formatNumber(form.ready, language) })}
        </Muted>
      )}
      {form.outcome === null ? null : <Outcome language={language} outcome={form.outcome} />}
      {dialog}
    </FormDrawer>
  );
}

/** The guess list of one language (FR-1811): only its words, and the day's own, are taken as a guess. */
export function GuessList({ language }: Speaks) {
  const t = translatorFor(language);
  const { adding, add, close } = useDrawerAddress();
  const [lang, setLang] = useState<DailyLanguage>(language);
  const [prefix, setPrefix] = useState("");
  const list = useConsolePages<string, number, number>(
    (page) =>
      `${API}/word-list/${lang}?prefix=${encodeURIComponent(prefix)}&page=${String(page ?? 1)}`,
    readPage,
  );
  return (
    <Part
      title={t("console.words.list")}
      {...(list.extra === undefined ? {} : { count: formatNumber(list.extra, language) })}
      action={<Button onClick={add}>{t("console.words.import")}</Button>}
    >
      <div className={styles.asks}>
        <ListLanguage
          quiet
          language={language}
          value={lang}
          change={(chosen) => {
            setLang(chosen);
            setPrefix("");
          }}
        />
        <Finder
          language={language}
          label={t("console.words.search")}
          asked={prefix}
          list={list}
          find={setPrefix}
        />
      </div>
      <GrowingRows
        language={language}
        list={list}
        empty={<NothingFound language={language} clear={() => setPrefix("")} />}
        frame={(words) => (
          <ul className={styles.words} lang={lang} dir={DIRECTION[lang]}>
            {words}
          </ul>
        )}
        row={(word) => <li key={word}>{word}</li>}
      />
      {adding ? (
        <ImportDrawer
          language={language}
          start={lang}
          close={close}
          changed={(changed) => {
            if (changed === lang) {
              void list.reload();
            }
          }}
        />
      ) : null}
    </Part>
  );
}
