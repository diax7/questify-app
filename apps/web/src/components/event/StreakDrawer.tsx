"use client";

import { formatLocalDate, formatNumber, joinList, type StreakSettings } from "@questify/shared";
import { useEffect, useState } from "react";
import { Chips } from "#src/components/event/Choices.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import styles from "#src/components/event/event.module.css";
import { useFormSave } from "#src/components/event/use-form-save.ts";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  MOST_CLOSED_WEEKDAYS,
  WEEKDAYS,
  addClosedDay,
  bodyOf,
  dayAfter,
  differs,
  draftOf,
  hasStarted,
  problemIn,
  refusedIn,
  removeClosedDay,
  settingsOf,
  toggleWeekday,
  type StreakDraft,
  type StreakProblem,
  type StreakProblems,
} from "#src/lib/streak.ts";
import { Button } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Field, FieldGroup, Form, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { IconButton } from "#src/ui/IconControl.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";

type Props = Readonly<{
  info: EventInfo;
  settings: StreakSettings;
  /** Reads the settings again. */
  again: () => Promise<void>;
  close: () => void;
}>;

/** What is typed over the saved settings, what is wrong with it, and its save. */
function useStreakForm({ info, settings, again }: Props) {
  const [kept, setKept] = useState(settings);
  useEffect(() => setKept(settings), [settings]);
  const [draft, setDraft] = useState(() => draftOf(settings));
  /** A date that was chosen and not added yet: Save takes it along. */
  const [picked, setPicked] = useState("");
  const [found, setFound] = useState<StreakProblems>({});
  const start = (from: StreakSettings) => {
    setKept(from);
    setDraft(draftOf(from));
    setPicked("");
    setFound({});
  };
  const { saving, savedAt, refused, forget, save } = useFormSave(info.language, {
    method: "PUT",
    path: `${eventApi(info)}/streak`,
    read: settingsOf,
    refusedIn,
    keep: start,
    again,
  });
  const change = (next: StreakDraft) => {
    setDraft(next);
    setFound({});
    forget();
  };
  /** The draft with the chosen date in it; undefined, and said under the date, when that day cannot be closed. */
  const added = (): StreakDraft | undefined => {
    const next = picked === "" ? draft : addClosedDay(draft, picked, kept.today);
    if (next === undefined) {
      setFound({ closedDays: { key: "events.streak.dateInvalid" } });
      return undefined;
    }
    setDraft(next);
    setPicked("");
    return next;
  };
  return {
    draft,
    picked,
    today: kept.today,
    problems: { ...refused, ...found },
    unsaved: picked !== "" || differs(draft, kept),
    saving,
    savedAt,
    change,
    pick: (day: string) => {
      setPicked(day);
      setFound({});
      forget();
    },
    add: () => {
      forget();
      added();
    },
    leftBonus: () => {
      const checked = bodyOf(draft, kept.enabled);
      if (!checked.ok && checked.field === "bonusPoints") {
        setFound(problemIn("bonusPoints"));
      }
    },
    discard: () => {
      start(kept);
      forget();
    },
    submit: (form: HTMLFormElement) => {
      const next = added();
      const checked = next === undefined ? undefined : bodyOf(next, kept.enabled);
      if (checked?.ok === true) {
        void save(form, checked.body);
        return;
      }
      if (checked !== undefined) {
        setFound(problemIn(checked.field));
      }
      focusFirst(form);
    },
  };
}

type StreakForm = ReturnType<typeof useStreakForm>;

const useWords = ({ language }: EventInfo) => {
  const t = useTranslator(language);
  return {
    t,
    says: (problem: StreakProblem | undefined) =>
      problem === undefined
        ? undefined
        : t(
            problem.key,
            problem.day === undefined ? {} : { day: formatLocalDate(problem.day, language) },
          ),
  };
};

/** The dates the event is closed on: one that has begun stays, the others can be taken away, a new one is added. */
function ClosedDates({ info, form }: Readonly<{ info: EventInfo; form: StreakForm }>) {
  const { language } = info;
  const { t, says } = useWords(info);
  const { draft, picked, today, saving } = form;
  return (
    <FieldGroup legend={t("events.streak.closedDays")} info={infoTip(t, "events.streak.datesHint")}>
      {draft.closedDays.length === 0 ? null : (
        <ul className={styles.dates}>
          {draft.closedDays.map((day) => {
            const named = formatLocalDate(day, language);
            return (
              <li key={day} className={styles.date}>
                <bdi>{named}</bdi>
                {hasStarted(day, today) ? null : (
                  <IconButton
                    icon="close"
                    label={t("events.streak.removeDate", { day: named })}
                    disabled={saving}
                    onClick={() => form.change(removeClosedDay(draft, day))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Field label={t("events.streak.dateField")} error={says(form.problems.closedDays)}>
        <div className={styles.adding}>
          <DateTimeInput
            language={language}
            day
            min={dayAfter(today)}
            value={picked}
            disabled={saving}
            onChange={(chosen) => form.pick(chosen.currentTarget.value)}
          />
          <Button disabled={saving || picked === ""} onClick={form.add}>
            {t("studio.row.add")}
          </Button>
        </div>
      </Field>
    </FieldGroup>
  );
}

function Edit(props: Props) {
  const { info, close } = props;
  const { t, says } = useWords(info);
  const form = useStreakForm(props);
  const { draft, saving, problems } = form;
  return (
    <Drawer language={info.language} title={t("events.streak.title")} close={close} busy={saving}>
      <Form
        noValidate
        onSubmit={(sent) => {
          sent.preventDefault();
          form.submit(sent.currentTarget);
        }}
      >
        <Field
          label={t("events.streak.bonus")}
          info={infoTip(t, "events.streak.bonusHint")}
          error={says(problems.bonusPoints)}
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            value={draft.bonus}
            disabled={saving}
            onChange={(typed) => form.change({ ...draft, bonus: typed.currentTarget.value })}
            onBlur={(blur) => {
              if (movedOn(blur)) {
                form.leftBonus();
              }
            }}
          />
        </Field>
        <Chips
          legend={t("events.streak.weekdays")}
          info={infoTip(t, "events.streak.weekdaysHint")}
          options={WEEKDAYS.map(({ day, label }) => ({ value: String(day), label: t(label) }))}
          chosen={draft.closedWeekdays.map(String)}
          most={MOST_CLOSED_WEEKDAYS}
          error={says(problems.closedWeekdays)}
          disabled={saving}
          change={(day) => form.change(toggleWeekday(draft, Number(day)))}
        />
        <ClosedDates info={info} form={form} />
        <SaveBar
          language={info.language}
          unsaved={form.unsaved}
          saving={saving}
          savedAt={form.savedAt}
          live={info.facts?.statusNow === "live"}
          discard={form.discard}
        />
      </Form>
    </Drawer>
  );
}

/** What an editor reads of it: the bonus and the closed days. */
function Read({ info, settings, close }: Props) {
  const { language } = info;
  const t = useTranslator(language);
  const weekdays = WEEKDAYS.filter(({ day }) => settings.closedWeekdays.includes(day));
  const none = t("studio.none");
  return (
    <Drawer language={language} title={t("events.streak.title")} close={close}>
      <Fixed label={t("events.streak.bonus")}>
        {settings.bonusPoints === null ? none : formatNumber(settings.bonusPoints, language)}
      </Fixed>
      <Fixed label={t("events.streak.weekdays")}>
        {weekdays.length === 0
          ? none
          : joinList(
              weekdays.map(({ label }) => t(label)),
              language,
            )}
      </Fixed>
      <Fixed label={t("events.streak.closedDays")}>
        {settings.closedDays.length === 0
          ? none
          : joinList(
              settings.closedDays.map((day) => formatLocalDate(day, language)),
              language,
            )}
      </Fixed>
    </Drawer>
  );
}

/** The day streak's own settings (FR-418): its daily bonus from the second day, and the days that do not count. */
export function StreakDrawer(props: Props) {
  const readOnly = useReadOnly();
  return props.info.owner && !readOnly ? <Edit {...props} /> : <Read {...props} />;
}
