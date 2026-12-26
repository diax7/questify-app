"use client";

import {
  formatNumber,
  type AdminDailyQuestion,
  type DailyConsole,
  type Language,
} from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { Answers, Leftovers, Length, Reach } from "#src/components/console/DailyParts.tsx";
import { InBoth } from "#src/components/console/InBoth.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  API,
  firstPeriods,
  hasStarted,
  periodText,
  readDailyConsole,
  refusalOf,
  textIn,
} from "#src/lib/console-daily.ts";
import {
  BLANK_CHALLENGE,
  canPick,
  challengeBodyOf,
  challengeDraftOf,
  type ChallengeDraft,
} from "#src/lib/console-daily-forms.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import type { Daily } from "#src/lib/use-daily-console.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Period = DailyConsole["periods"][number];
type Questions = readonly AdminDailyQuestion[];

const nameOf = ({ startsOn, endsOn }: Period, language: Language): string =>
  periodText(startsOn, endsOn, language);

/** What a row says beside the period: that it is empty, who pays for it, how many finished it once it runs. */
function factsOf(language: Language, period: Period, started: boolean): (string | null)[] {
  const t = translatorFor(language);
  const { startsOn, endsOn, challenge } = period;
  if (challenge == null) {
    return [t(startsOn === endsOn ? "console.daily.emptyDay" : "console.daily.emptyWeek")];
  }
  const { sponsor, finishes } = challenge;
  return [
    sponsor === null ? null : t("console.daily.sponsorLine", { name: textIn(sponsor, language) }),
    started ? t("console.daily.finishes", { count: formatNumber(finishes, language) }) : null,
  ];
}

/** The questions of a period in one line, in the reader's language. */
const askedIn = ({ challenge }: Period, questions: Questions, language: Language): string =>
  (challenge?.questions ?? [])
    .flatMap((id) => questions.find((question) => question.id === id) ?? [])
    .map(({ prompt }) => textIn(prompt, language))
    .join(" · ");

/** The way to fill an empty period. */
function Choose({ language, period }: Speaks & Readonly<{ period: Period }>) {
  const { edit } = useDrawerAddress();
  return (
    <Button size="sm" onClick={() => edit(period.startsOn)}>
      {translatorFor(language)("console.daily.setChallenge")}
      <ScreenReaderOnly> {nameOf(period, language)}</ScreenReaderOnly>
    </Button>
  );
}

/** One period: its three questions in a line, or the way to choose them. What has begun stays as it is. */
function PeriodRow({
  language,
  period,
  today,
  questions,
  remove,
}: Speaks & Readonly<{ period: Period; today: string; questions: Questions; remove: () => void }>) {
  const t = translatorFor(language);
  const { editing, editHref } = useDrawerAddress();
  const { startsOn } = period;
  const shared = {
    language,
    title: nameOf(period, language),
    facts: factsOf(language, period, hasStarted(startsOn, today)),
    quote: askedIn(period, questions, language),
  };
  if (hasStarted(startsOn, today)) {
    return <ListRow {...shared} state={<Badge tone="info">{t("console.daily.started")}</Badge>} />;
  }
  if (period.challenge == null) {
    return <ListRow {...shared} action={<Choose language={language} period={period} />} />;
  }
  return (
    <ListRow
      {...shared}
      href={editHref(startsOn)}
      current={editing === startsOn}
      menu={[{ label: t("liveOps.removeGo"), icon: "trash", danger: true, select: remove }]}
    />
  );
}

const PLACES = [0, 1, 2] as const;
type Place = (typeof PLACES)[number];
type Problems = Readonly<Partial<Record<Place, string>>>;

const draftOf = ({ challenge }: Period): ChallengeDraft =>
  challenge == null ? BLANK_CHALLENGE : challengeDraftOf(challenge.questions, challenge.sponsor);

/** What is chosen for one period, in the whole schedule. */
const chosenFor =
  ({ startsOn }: Period) =>
  ({ periods }: DailyConsole): ChallengeDraft | undefined => {
    const now = periods.find((one) => one.kind === "challenge" && one.startsOn === startsOn);
    return now === undefined ? undefined : draftOf(now);
  };

/** What is chosen for a period, what is wrong with it, and its save. */
function useChallenge({ language, period, source, done }: Opened) {
  const t = translatorFor(language);
  const path = `/challenges/${period.startsOn}`;
  const { draft, put } = useDraft(period, draftOf);
  const unchanged = useUnchanged(language);
  const [problems, setProblems] = useState<Problems>({});
  const { busy, taken, save } = useSaving(
    language,
    () => done(path),
    (body) => {
      const refusal = refusalOf(body);
      const place = refusal?.params["position"];
      if (refusal === undefined || place === undefined) {
        return refusal === undefined ? undefined : t(refusal.key, refusal.params);
      }
      setProblems({ [place - 1]: t(refusal.key, refusal.params) });
      return null;
    },
  );
  const missing = (): Problems => {
    const open = PLACES.filter((place) => draft.questionIds[place] === "");
    return Object.fromEntries(open.map((place) => [place, t("console.daily.pick")]));
  };
  const send = async (form: HTMLFormElement) => {
    const checked = challengeBodyOf(draft);
    if (!checked.ok) {
      setProblems(missing());
      focusFirst(form);
      return;
    }
    const { body: payload } = checked;
    let refused = false;
    const calls = async () => {
      if ((await unchanged(source, chosenFor(period))) === null) {
        return null;
      }
      refused = true;
      return [{ method: "PUT", path: `${API}${path}`, payload }] as const;
    };
    if ((await save(calls)) === 0 && refused) {
      focusFirst(form);
    }
  };
  return {
    draft,
    problems,
    busy,
    unsaved: !taken && !sameValue(draft, draftOf(period)),
    change: (part: Partial<ChallengeDraft>) => {
      put({ ...draft, ...part });
      setProblems({});
    },
    send,
  };
}

type Form = ReturnType<typeof useChallenge>;

/** The three questions in the order players get them, each with its answers under it. */
function QuestionChoices({
  language,
  form: { draft, problems, busy, change },
  free,
}: Speaks & Readonly<{ form: Form; free: Questions }>) {
  const t = translatorFor(language);
  const choose = (place: number, id: string) => {
    const [one, two, three] = draft.questionIds.map((kept, at) => (at === place ? id : kept));
    change({ questionIds: [one ?? "", two ?? "", three ?? ""] });
  };
  return PLACES.map((place) => {
    const id = draft.questionIds[place];
    const chosen = free.find((question) => question.id === id);
    return (
      <div key={place}>
        <Field
          label={t("console.daily.questionN", { position: formatNumber(place + 1, language) })}
          error={problems[place]}
        >
          <Select
            value={id}
            disabled={busy}
            onChange={(chose) => choose(place, chose.target.value)}
          >
            <option value="">{t("console.daily.pick")}</option>
            {free
              .filter((question) => question.id === id || !draft.questionIds.includes(question.id))
              .map((question) => (
                <option key={question.id} value={question.id}>
                  {textIn(question.prompt, language)}
                </option>
              ))}
          </Select>
        </Field>
        {chosen === undefined ? null : <Answers language={language} question={chosen} />}
      </div>
    );
  });
}

/** Who pays for it, by name, or nobody. */
function Sponsor({ language, form: { draft, busy, change } }: Speaks & Readonly<{ form: Form }>) {
  const t = translatorFor(language);
  return (
    <InBoth
      language={language}
      labels={{ ar: t("console.daily.field.sponsorAr"), en: t("console.daily.field.sponsorEn") }}
      value={{ ar: draft.sponsorAr, en: draft.sponsorEn }}
      limit={60}
      busy={busy}
      change={({ ar, en }) => change({ sponsorAr: ar, sponsorEn: en })}
    />
  );
}

type Opened = Speaks &
  Readonly<{
    period: Period;
    /** The schedule as this page knows it. */
    source: Source<DailyConsole>;
    questions: Questions;
    close: () => void;
    /** The API took it: what that touched is read again. */
    done: (path: string) => void;
  }>;

function ChallengeDrawer(props: Opened) {
  const { language, period, questions, close } = props;
  const t = translatorFor(language);
  const form = useChallenge(props);
  const free = questions.filter((question) => canPick(question, period.startsOn));
  return (
    <FormDrawer
      language={language}
      title={t("console.daily.editorTitle", { period: isolate(nameOf(period, language)) })}
      action={t("console.daily.saveChallenge")}
      busy={form.busy}
      unsaved={form.unsaved}
      close={close}
      send={(sheet) => void form.send(sheet)}
    >
      <QuestionChoices language={language} form={form} free={free} />
      <Sponsor language={language} form={form} />
    </FormDrawer>
  );
}

/** The bank has too few questions for a challenge: what is there, and the way to write one. */
function TooFew({ language, period, questions, close }: Opened) {
  const t = translatorFor(language);
  const { add } = useDrawerAddress();
  const count = questions.filter((question) => canPick(question, period.startsOn)).length;
  return (
    <Drawer
      language={language}
      title={t("console.daily.editorTitle", { period: isolate(nameOf(period, language)) })}
      close={close}
    >
      <StateView
        art="guide-chest"
        title={t("hq.daily.few", { count: formatNumber(count, language) })}
        action={
          <Button variant="primary" onClick={add}>
            {t("console.daily.newQuestion")}
          </Button>
        }
      />
    </Drawer>
  );
}

/** The drawer of the period in the address: what has not begun can still be changed. */
function OpenPeriod(props: Opened) {
  const { period, questions } = props;
  const enough = questions.filter((question) => canPick(question, period.startsOn)).length >= 3;
  return enough ? <ChallengeDrawer {...props} /> : <TooFew {...props} />;
}

/** The drawer of a period needs the questions to choose from: when they cannot be read, it says so and asks again. */
function PeriodDrawer({
  bank,
  ...opened
}: Omit<Opened, "questions"> & Pick<Daily, "bank">): ReactNode {
  const { language, period, close } = opened;
  if (bank.state.kind === "ready") {
    return <OpenPeriod key={period.startsOn} {...opened} questions={bank.state.value} />;
  }
  const name = isolate(nameOf(period, language));
  return bank.state.kind === "loading" ? null : (
    <Drawer
      language={language}
      title={translatorFor(language)("console.daily.editorTitle", { period: name })}
      close={close}
    >
      <Answer language={language} read={bank} shape="form">
        {() => null}
      </Answer>
    </Drawer>
  );
}

/** Everything the schedule can take away: the challenge of a period that has not begun. */
function useRemoval(
  language: Language,
  source: Source<DailyConsole> | null,
  changed: (path: string) => Promise<void>,
) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { send } = useChange(language, API);
  const unchanged = useUnchanged(language);
  const { ask, dialog } = useConfirmation(language);
  const remove = (period: Period) =>
    ask({
      title: t("hq.daily.clear.title", { period: isolate(nameOf(period, language)) }),
      body: t("hq.daily.clear.body"),
      confirmLabel: t("liveOps.removeGo"),
      tone: "danger",
      run: async () => {
        const path = `/challenges/${period.startsOn}`;
        // It was asked about these questions, not about those a colleague has put there since.
        if (source === null || (await unchanged(source, chosenFor(period))) === null) {
          return;
        }
        if ((await send({ method: "DELETE", path })) !== null) {
          say(t("hq.daily.removed"));
          await changed(path);
        }
      },
    });
  return { remove, dialog };
}

/** The rows of the schedule: what is planned, and the first empty period after it. */
function Schedule({
  language,
  periods,
  source,
  daily: { today, schedule, bank, changed },
}: Speaks &
  Readonly<{ periods: readonly Period[]; source: Source<DailyConsole> | null; daily: Daily }>) {
  const { remove, dialog } = useRemoval(language, source, changed);
  const waits = bank.state.kind === "loading";
  const questions = bank.state.kind === "ready" ? bank.state.value : [];
  return (
    <>
      <Answer<unknown> language={language} read={waits ? bank : schedule}>
        {() => (
          <LongList
            language={language}
            rows={periods}
            first={firstPeriods(
              periods.map(({ challenge }) => challenge != null),
              periods.filter(({ startsOn }) => hasStarted(startsOn, today)).length,
            )}
            row={(period) => (
              <PeriodRow
                key={period.startsOn}
                language={language}
                period={period}
                today={today}
                questions={questions}
                remove={() => remove(period)}
              />
            )}
          />
        )}
      </Answer>
      {dialog}
    </>
  );
}

/** The period in the address, when there is one that can still be changed. */
function OpenedPeriod({
  language,
  periods,
  source,
  daily: { bank, changed },
}: Speaks & Readonly<{ periods: readonly Period[]; source: Source<DailyConsole>; daily: Daily }>) {
  const { say } = useToast();
  const { editing, close } = useDrawerAddress();
  const period = periods.find(({ startsOn }) => startsOn === editing);
  return period === undefined ? null : (
    <PeriodDrawer
      language={language}
      period={period}
      source={source}
      bank={bank}
      close={close}
      done={(path) => {
        say(translatorFor(language)("console.daily.challengeSaved"));
        close();
        void changed(path);
      }}
    />
  );
}

/**
 * The schedule of the daily challenge (FR-732, FR-1733): how far it reaches, one row a period, and the first empty one
 * after them. Players of every event get the same three questions.
 */
export function Challenges({ language, daily }: Speaks & Readonly<{ daily: Daily }>) {
  const t = translatorFor(language);
  const { today, path, schedule, changed } = daily;
  const view = schedule.state.kind === "ready" ? schedule.state.value : null;
  const source =
    view === null ? null : { path, read: readDailyConsole, known: view, renew: schedule.refresh };
  const periods = (view?.periods ?? []).filter(({ kind }) => kind === "challenge");
  return (
    <>
      <Part
        title={t("console.daily.schedule")}
        {...(view === null
          ? {}
          : {
              state: <Reach language={language} today={today} cover={view.status.challenge} />,
              action: (
                <Length
                  language={language}
                  kind="challenge"
                  state={view.status.challenge}
                  changed={changed}
                />
              ),
            })}
      >
        <Schedule language={language} periods={periods} source={source} daily={daily} />
      </Part>
      {view === null ? null : (
        <Leftovers language={language} kind="challenge" unused={view.unused} changed={changed} />
      )}
      {source === null ? null : (
        <OpenedPeriod
          language={language}
          periods={periods.filter(({ startsOn }) => !hasStarted(startsOn, today))}
          source={source}
          daily={daily}
        />
      )}
    </>
  );
}
