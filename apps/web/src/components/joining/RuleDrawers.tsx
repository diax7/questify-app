"use client";

import {
  formatNumber,
  NAME_AUDIENCES,
  NAME_DISPLAYS,
  shownName,
  type Language,
} from "@questify/shared";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { Segments } from "#src/components/event/Choices.tsx";
import { NAMED } from "#src/components/joining/JoinRules.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { MOST_QUESTIONS, withFullName } from "#src/lib/join-questions.ts";
import {
  MOST_DOMAINS,
  MOST_WELCOME,
  domainsOf,
  hasFullName,
  namedFor,
  namesEveryone,
  wrongDomain,
  type JoinSetup,
  type NamesSetting,
} from "#src/lib/joining.ts";
import { handleIn } from "#src/lib/players.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Field, Textarea } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** What every form about joining takes. */
export type JoinForm = Readonly<{
  language: Language;
  api: string;
  setup: JoinSetup;
  close: () => void;
  done: (says: string) => void;
}>;

/** Which email addresses come in (FR-135): the domains, one in each line, or none for any. */
export function DomainsDrawer({ language, api, setup, close, done }: JoinForm) {
  const t = useTranslator(language);
  const form = useTyped<{ text: string }, "text">(
    () => ({ text: setup.rules.emailDomains.join("\n") }),
    ({ text }) =>
      wrongDomain(text) === undefined && domainsOf(text).length <= MOST_DOMAINS ? [] : ["text"],
  );
  const { busy, taken, save } = useSteps(language, api, done);
  const { text } = form.typed;
  const wrong = wrongDomain(text);
  const problem =
    wrong === undefined
      ? t("office.mostDomains", { max: formatNumber(MOST_DOMAINS, language) })
      : t("office.notDomain", { name: wrong });
  const steps = async (send: SendStep) => {
    const payload = { emailDomains: domainsOf(text) };
    const answer = await send({ method: "PUT", path: "/join/rules", payload });
    return answer === null ? null : t("studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("joinRules.domains")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field
        label={t("joinRules.domains")}
        info={infoTip(t, "joinRules.domainsHint")}
        error={form.shows("text") ? problem : undefined}
      >
        <Textarea
          dir="ltr"
          rows={5}
          autoComplete="off"
          spellCheck={false}
          placeholder="company.com"
          value={text}
          disabled={busy}
          onBlur={form.leave("text")}
          onChange={({ target }) => form.set({ text: target.value })}
        />
      </Field>
    </FormDrawer>
  );
}

/** What everybody gets who joins (FR-136): a number, or an empty box for none. */
export function WelcomeDrawer({ language, api, setup, close, done }: JoinForm) {
  const t = useTranslator(language);
  const form = useTyped<{ points: number }, "points">(
    () => ({ points: setup.rules.welcomePoints ?? Number.NaN }),
    ({ points }) =>
      Number.isNaN(points) || (points >= 1 && points <= MOST_WELCOME) ? [] : ["points"],
  );
  const { busy, taken, save } = useSteps(language, api, done);
  const { points } = form.typed;
  const steps = async (send: SendStep) => {
    const payload = { welcomePoints: Number.isNaN(points) ? null : points };
    const answer = await send({ method: "PUT", path: "/join/rules", payload });
    return answer === null ? null : t("studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const between = {
    min: formatNumber(1, language),
    max: formatNumber(MOST_WELCOME, language),
  };
  return (
    <FormDrawer
      language={language}
      title={t("joinRules.welcome")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Field
        label={t("joinRules.welcome")}
        info={infoTip(t, "joinRules.welcomeHint")}
        error={form.shows("points") ? t("office.between", between) : undefined}
      >
        <NumberBox
          value={points}
          placeholder={t("office.noBonus")}
          disabled={busy}
          onBlur={form.leave("points")}
          change={(next) => form.set({ points: next })}
        />
      </Field>
    </FormDrawer>
  );
}

/** Somebody to show the names with: a Latin username, and a full name in the page's language. */
const SAMPLE = "sara_q";

/** One player as the others see them, and as the team does. */
function NamesPreview({
  language,
  setting,
}: Readonly<{ language: Language; setting: NamesSetting }>) {
  const t = useTranslator(language);
  return (
    <DrawerPart title={t("names.preview")}>
      <List>
        {(["players", "staff"] as const).map((viewer) => {
          const shown = shownName(t("names.sampleName"), namedFor(setting, viewer));
          const username = handleIn(SAMPLE, language);
          return (
            <ListRow
              key={viewer}
              tight
              language={language}
              picture={<Avatar name="fox" username={SAMPLE} size={44} />}
              title={shown.fullName ?? username}
              facts={[
                shown.fullName !== null && shown.showUsername ? username : null,
                t(`names.preview.${viewer}`),
              ]}
            />
          );
        })}
      </List>
    </DrawerPart>
  );
}

/** Saves how names appear, and asks for the full name first when the event does not do that yet. */
function useNamesForm({ language, api, setup, done }: JoinForm) {
  const t = useTranslator(language);
  const { names, fields } = setup;
  const asksName = hasFullName(fields);
  const onlyTeam = names.locked && !namesEveryone(names);
  const form = useTyped<NamesSetting, "display">(
    () => ({ display: names.display, audience: onlyTeam ? "staff" : names.audience }),
    ({ display }) =>
      display === "username" || asksName || fields.length < MOST_QUESTIONS ? [] : ["display"],
  );
  const { busy, taken, save } = useSteps(language, api, done);
  const adds = form.typed.display !== "username" && !asksName;
  const steps = async (send: SendStep) => {
    const asked =
      !adds ||
      (await send({ method: "PUT", path: "/join/fields", payload: withFullName(setup) })) !== null;
    const answer =
      asked && (await send({ method: "PUT", path: "/join/names", payload: form.typed }));
    return answer === false || answer === null ? null : t("studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return { form, busy, unsaved: form.dirty && !taken, adds, onlyTeam, send };
}

/**
 * How the event names its players and who sees a full name (FR-1842, ADR-400), with one of them as it will be. Once
 * somebody is in who was not told that everyone sees it, everyone cannot be chosen any more.
 */
export function NamesDrawer(part: JoinForm) {
  const { language, close } = part;
  const t = useTranslator(language);
  const { form, busy, unsaved, adds, onlyTeam, send } = useNamesForm(part);
  const { typed, right, set } = form;
  const max = formatNumber(MOST_QUESTIONS, language);
  return (
    <FormDrawer
      language={language}
      title={t("names.display")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <Segments
        legend={t("names.display")}
        info={infoTip(t, "names.why")}
        options={NAME_DISPLAYS.map((value) => ({ value, label: t(NAMED[value]) }))}
        value={typed.display}
        error={right ? undefined : t("office.mostQuestions", { max })}
        disabled={busy}
        change={(display) => set({ display })}
      />
      {adds && right ? (
        <p role="status">{t("office.addsQuestion", { name: t("joinField.fullName") })}</p>
      ) : null}
      {typed.display === "username" ? null : onlyTeam ? (
        <Fixed label={t("names.audience")} info={infoTip(t, "names.locked")}>
          {t("names.audience.staff")}
        </Fixed>
      ) : (
        <Segments
          legend={t("names.audience")}
          options={NAME_AUDIENCES.map((value) => ({ value, label: t(`names.audience.${value}`) }))}
          value={typed.audience}
          disabled={busy}
          change={(audience) => set({ audience })}
        />
      )}
      <NamesPreview language={language} setting={typed} />
    </FormDrawer>
  );
}
