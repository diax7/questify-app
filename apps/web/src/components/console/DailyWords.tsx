"use client";

import {
  DAILY_LANGUAGES,
  formatNumber,
  type DailyConsole,
  type DailyLanguage,
  type Language,
} from "@questify/shared";
import { useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/daily.module.css";
import { Leftovers, Length, Reach } from "#src/components/console/DailyParts.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { NoAmount, Sheet, SheetRow } from "#src/components/console/Sheet.tsx";
import { useSaving } from "#src/components/console/use-saving.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import type { Change } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  API,
  LANGUAGE_NAME_KEY,
  firstPeriods,
  hasStarted,
  periodText,
  refusalOf,
} from "#src/lib/console-daily.ts";
import { wordBodyOf } from "#src/lib/console-daily-forms.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import type { Daily } from "#src/lib/use-daily-console.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Period = DailyConsole["periods"][number];
type Texts = Readonly<Record<DailyLanguage, string>>;

const wordsOf = ({ words }: Period): Texts => ({
  ar: words?.ar?.word ?? "",
  en: words?.en?.word ?? "",
});

/** A word of the table: how many players found it once its day has come, or the way to set it. */
function Word({
  language,
  lang,
  period,
  started,
}: Speaks & Readonly<{ lang: DailyLanguage; period: Period; started: boolean }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const word = period.words?.[lang];
  if (word !== undefined) {
    return (
      <span className={styles.word}>
        <bdi lang={lang}>{word.word}</bdi>
        {started ? (
          <NoAmount>
            {t("console.daily.finishes", { count: formatNumber(word.finishes, language) })}
          </NoAmount>
        ) : null}
      </span>
    );
  }
  return started ? (
    <NoAmount>{t("console.daily.noWord")}</NoAmount>
  ) : (
    <Button
      size="sm"
      aria-label={t("liveOps.rowAction", {
        action: t("studio.row.add"),
        name: t("console.daily.unusedWord", {
          language: t(LANGUAGE_NAME_KEY[lang]),
          date: periodText(period.startsOn, period.endsOn, language),
        }),
      })}
      onClick={() => edit(period.startsOn)}
    >
      {t("studio.row.add")}
    </Button>
  );
}

/** What is typed for a period, what is wrong with it, and what is sent: a word that was emptied is taken away. */
function useWords(language: Language, period: Period, done: () => void) {
  const t = translatorFor(language);
  const kept = wordsOf(period);
  const [typed, setTyped] = useState<Texts>(kept);
  const [problems, setProblems] = useState<Partial<Texts>>({});
  /** What the API said about the word it was asked last; it goes under that word's field. */
  const said = useRef<string | null>(null);
  const { busy, taken, save } = useSaving(language, done, (body) => {
    const refusal = refusalOf(body);
    if (refusal === undefined || !/\.(usedWord|word)$/.test(refusal.key)) {
      return refusal === undefined ? undefined : t(refusal.key, refusal.params);
    }
    said.current = t(refusal.key, refusal.params);
    return null;
  });
  const changed = DAILY_LANGUAGES.filter((lang) => typed[lang].trim() !== kept[lang]);
  const callFor = (lang: DailyLanguage): Change => {
    const path = `${API}/words/${lang}/${period.startsOn}`;
    const word = typed[lang].trim();
    return word === "" ? { method: "DELETE", path } : { method: "PUT", path, payload: { word } };
  };
  return {
    typed,
    problems,
    busy,
    unsaved: !taken && changed.length > 0,
    type: (lang: DailyLanguage, text: string) => {
      setTyped({ ...typed, [lang]: text });
      setProblems({});
    },
    /** The words that would go, by language. */
    leaving: changed.filter((lang) => typed[lang].trim() === ""),
    kept,
    /** Marks the words that cannot be one; false when there are none. */
    wrong: (): boolean => {
      const bad = changed.filter(
        (lang) => typed[lang].trim() !== "" && !wordBodyOf(lang, typed[lang]).ok,
      );
      setProblems(Object.fromEntries(bad.map((lang) => [lang, t("console.daily.invalid.word")])));
      return bad.length > 0;
    },
    /** Resolves to whether anything was saved before one was refused. */
    send: async (): Promise<boolean> => {
      if (changed.length === 0) {
        done();
        return false;
      }
      said.current = null;
      const count = await save(changed.map(callFor));
      const refused = changed[count];
      if (refused !== undefined && said.current !== null) {
        setProblems({ [refused]: said.current });
      }
      return refused !== undefined && count > 0;
    },
  };
}

/** The two words of a period that has not begun: all players of a language get the same one. */
function WordsDrawer({
  language,
  period,
  close,
  done,
  touched,
}: Speaks &
  Readonly<{
    period: Period;
    close: () => void;
    done: () => void;
    /** One word was saved before the other was refused. */
    touched: () => void;
  }>) {
  const t = translatorFor(language);
  const form = useWords(language, period, done);
  const { ask, dialog } = useConfirmation(language);
  const date = isolate(periodText(period.startsOn, period.endsOn, language));
  const go = async (sheet: HTMLFormElement) => {
    if (await form.send()) {
      touched();
    }
    focusFirst(sheet);
  };
  const send = (sheet: HTMLFormElement) => {
    const [lang] = form.leaving;
    if (form.wrong()) {
      focusFirst(sheet);
    } else if (lang === undefined) {
      void go(sheet);
    } else {
      ask({
        title: t("hq.daily.remove.title", { name: isolate(form.kept[lang]) }),
        body: t("hq.daily.removeWord.body", { language: t(LANGUAGE_NAME_KEY[lang]), date }),
        confirmLabel: t("liveOps.removeGo"),
        tone: "danger",
        run: () => go(sheet),
      });
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("hq.daily.wordsOn", { date })}
      action={t("studio.save.save")}
      busy={form.busy}
      unsaved={form.unsaved}
      close={close}
      send={send}
    >
      {DAILY_LANGUAGES.map((lang) => (
        <Field
          key={lang}
          label={t("console.daily.wordField", { language: t(LANGUAGE_NAME_KEY[lang]) })}
          error={form.problems[lang]}
        >
          <Input
            dir={lang === "ar" ? "rtl" : "ltr"}
            lang={lang}
            maxLength={40}
            autoComplete="off"
            value={form.typed[lang]}
            readOnly={form.busy}
            onChange={(changed) => form.type(lang, changed.target.value)}
          />
        </Field>
      ))}
      {dialog}
    </FormDrawer>
  );
}

/** How far the words reach: said once when both languages reach as far. */
function Reaches({
  language,
  today,
  cover,
}: Speaks &
  Readonly<{ today: string; cover: Pick<DailyConsole["status"]["word"], DailyLanguage> }>) {
  const t = translatorFor(language);
  if (cover.ar.coveredDays === cover.en.coveredDays) {
    return <Reach language={language} today={today} cover={cover.ar} />;
  }
  return DAILY_LANGUAGES.map((lang) => (
    <Reach
      key={lang}
      language={language}
      today={today}
      cover={cover[lang]}
      name={t(LANGUAGE_NAME_KEY[lang])}
    />
  ));
}

/** The daily words by period, one per language (FR-1811), with the ones that are missing. */
function WordTable({
  language,
  periods,
  today,
}: Speaks & Readonly<{ periods: readonly Period[]; today: string }>) {
  const t = translatorFor(language);
  const { editHref } = useDrawerAddress();
  return (
    <LongList
      language={language}
      rows={periods}
      first={firstPeriods(
        periods.map(({ words }) => words?.ar !== undefined && words.en !== undefined),
        periods.filter(({ startsOn }) => hasStarted(startsOn, today)).length,
      )}
      frame={(rows) => (
        <Sheet
          words
          label={t("console.daily.words")}
          first={t("hq.daily.date")}
          columns={DAILY_LANGUAGES.map((lang) => t(LANGUAGE_NAME_KEY[lang]))}
        >
          {rows}
        </Sheet>
      )}
      row={(period) => {
        const started = hasStarted(period.startsOn, today);
        return (
          <SheetRow
            key={period.startsOn}
            title={periodText(period.startsOn, period.endsOn, language)}
            href={started ? undefined : editHref(period.startsOn)}
          >
            {DAILY_LANGUAGES.map((lang) => (
              <Word key={lang} language={language} lang={lang} period={period} started={started} />
            ))}
          </SheetRow>
        );
      }}
    />
  );
}

export function DailyWords({ language, daily }: Speaks & Readonly<{ daily: Daily }>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { today, schedule, changed } = daily;
  const { editing, close } = useDrawerAddress();
  const view = schedule.state.kind === "ready" ? schedule.state.value : null;
  const periods = (view?.periods ?? []).filter(({ kind }) => kind === "word");
  const open = periods.find(({ startsOn }) => startsOn === editing && !hasStarted(startsOn, today));
  const again = () => void changed("/words");
  return (
    <>
      <Part
        title={t("console.daily.words")}
        state={
          view === null ? undefined : (
            <Reaches language={language} today={today} cover={view.status.word} />
          )
        }
        action={
          view === null ? undefined : (
            <Length language={language} kind="word" state={view.status.word} changed={changed} />
          )
        }
      >
        <Answer language={language} read={schedule}>
          {() => <WordTable language={language} periods={periods} today={today} />}
        </Answer>
      </Part>
      {view === null ? null : (
        <Leftovers language={language} kind="word" unused={view.unused} changed={changed} />
      )}
      {open === undefined ? null : (
        <WordsDrawer
          key={open.startsOn}
          language={language}
          period={open}
          close={close}
          done={() => {
            say(t("studio.toast.saved"));
            close();
            again();
          }}
          touched={again}
        />
      )}
    </>
  );
}
