"use client";

import {
  formatNumber,
  type Language,
  type SouvenirBody,
  type SouvenirRule,
} from "@questify/shared";
import { useId } from "react";
import { InBothViews, ItemCard, ItemPicture } from "#src/components/console/PlayerView.tsx";
import { Segments } from "#src/components/event/Choices.tsx";
import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { Ranks } from "#src/components/results/Ranks.tsx";
import styles from "#src/components/souvenirs/souvenirs.module.css";
import type { Stage } from "#src/components/souvenirs/use-audience.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { LAST_RANK } from "#src/lib/prize-form.ts";
import {
  SOUVENIR_FRAMES,
  SOUVENIR_NAME_MOST,
  SOUVENIRS,
  nameMissing,
  souvenirBody,
  souvenirName,
  souvenirProblems,
  souvenirTyped,
  souvenirVisual,
  type SouvenirField,
  type SouvenirTyped,
} from "#src/lib/souvenir-form.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup, Radio, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

const KINDS = [
  ["frame", "souvenir.frame"],
  ["title", "souvenir.titleKind"],
  ["character", "souvenir.character"],
] as const;

const AUDIENCES = ["joined", "category", "all", "rank"] as const;

/** The form of a souvenir as it is typed, and what is wrong with it in words. */
function useSouvenirForm(language: Language, rule: SouvenirRule | null) {
  const t = useTranslator(language);
  const form = useTyped<SouvenirTyped, SouvenirField>(() => souvenirTyped(rule), souvenirProblems);
  const words: Readonly<Record<SouvenirField, string>> = {
    name: t("studio.pair.neither"),
    ranks: t("office.ranksWrong", { max: formatNumber(LAST_RANK, language) }),
  };
  return {
    ...form,
    problem: (field: SouvenirField): string | undefined =>
      form.shows(field, field === "name" && nameMissing(form.typed)) ? words[field] : undefined,
  };
}

type Part = Readonly<{
  language: Language;
  form: ReturnType<typeof useSouvenirForm>;
  busy: boolean;
}>;

/** Which frame it is; a press puts it on the character over the form. */
function Frames({ language, form: { typed, set }, busy }: Part) {
  const t = useTranslator(language);
  const name = useId();
  return (
    <FieldGroup legend={t("souvenir.visual")}>
      <div className={styles.frames}>
        {SOUVENIR_FRAMES.map((frame, at) => {
          const label = t("hq.catalog.art.frame", { number: formatNumber(at + 1, language) });
          return (
            <label key={frame} className={styles.frame} title={label}>
              <input
                type="radio"
                name={name}
                value={frame}
                aria-label={label}
                checked={typed.frame === frame}
                disabled={busy}
                onChange={() => set({ frame })}
              />
              <ItemPicture kind="frame" visualKey={frame} size={56} plain />
            </label>
          );
        })}
      </div>
    </FieldGroup>
  );
}

/** What counts for the people chosen, behind the info button. */
function Counts({
  language,
  typed: { audience, from, to },
}: Readonly<{ language: Language; typed: SouvenirTyped }>) {
  const t = useTranslator(language);
  const ranked = [t("souvenir.rankHint", { from, to }), t("souvenir.rankSkip")];
  const counts = {
    joined: [t("souvenir.joinedHint")],
    category: [t("souvenir.targetHint")],
    all: [t("souvenir.targetHint")],
    rank: ranked,
  }[audience];
  return (
    <InfoTip label={t("common.info")}>{[...counts, t("souvenir.eligibility")].join(" ")}</InfoTip>
  );
}

/** Who gets it: everyone who joined, who finished a stage or every quest, or places of the final ranking. */
function Recipients({
  language,
  form,
  busy,
  stages,
}: Part & Readonly<{ stages: readonly Stage[] }>) {
  const t = useTranslator(language);
  const name = useId();
  const { typed, set, problem, leave } = form;
  const choose = (audience: SouvenirBody["audience"]) =>
    set({ audience, stage: typed.stage === "" ? (stages[0]?.id ?? "") : typed.stage });
  return (
    <>
      <FieldGroup
        legend={t("souvenir.audience")}
        info={<Counts language={language} typed={typed} />}
        disabled={busy}
      >
        {AUDIENCES.filter((audience) => audience !== "category" || stages.length > 0).map(
          (audience) => (
            <Radio
              key={audience}
              name={name}
              label={t(`souvenir.${audience}`)}
              checked={typed.audience === audience}
              onChange={() => choose(audience)}
            />
          ),
        )}
      </FieldGroup>
      {typed.audience === "category" ? (
        <Field label={t("souvenir.categoryLabel")}>
          <Select
            value={typed.stage}
            disabled={busy}
            onChange={({ target }) => set({ stage: target.value })}
          >
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {typed.audience === "rank" ? (
        <Ranks
          language={language}
          typed={typed}
          error={problem("ranks")}
          busy={busy}
          leave={leave("ranks")}
          set={set}
        />
      ) : null}
    </>
  );
}

/**
 * A souvenir players keep after the event (FR-723, FR-1622): a frame, a title or a character, as the app shows it, and
 * who gets it. It is saved as a draft; its kind is chosen once.
 */
export function SouvenirDrawer({
  language,
  api,
  rule,
  stages,
  needs,
  menu,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** Null for a new one. */
  rule: SouvenirRule | null;
  stages: readonly Stage[];
  /** The read that brings the stages. */
  needs: Needed;
  menu: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const form = useSouvenirForm(language, rule);
  const { typed, set, problem, leave } = form;
  const { busy, taken, save } = useSteps(language, api, done);
  const steps = async (send: SendStep): Promise<string | null> => {
    const payload = souvenirBody(typed);
    const answer = await send(
      rule === null
        ? { method: "POST", path: SOUVENIRS, payload }
        : { method: "PATCH", path: `${SOUVENIRS}/${rule.id}`, payload },
    );
    return answer === null
      ? null
      : t(rule === null ? "office.souvenirAdded" : "studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const part = { language, form, busy };
  return (
    <FormDrawer
      language={language}
      title={rule === null ? t("office.newSouvenir") : rule.item.name[language]}
      state={rule === null ? undefined : <Badge>{t("souvenir.draft")}</Badge>}
      menu={menu}
      needs={needs}
      action={t(rule === null ? "studio.empty.souvenirs.action" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <InBothViews
        language={language}
        view={(code) => (
          <ItemCard
            language={code}
            kind={typed.kind}
            visualKey={souvenirVisual(typed)}
            name={souvenirName(typed)}
          />
        )}
      />
      {rule === null ? (
        <Segments
          legend={t("souvenir.kind")}
          options={KINDS.map(([value, label]) => ({ value, label: t(label) }))}
          value={typed.kind}
          disabled={busy}
          change={(kind) => set({ kind })}
        />
      ) : null}
      <TwoLanguages
        language={language}
        labels={{ ar: t("souvenir.nameAr"), en: t("souvenir.nameEn") }}
        texts={{ ar: typed.nameAr, en: typed.nameEn }}
        error={problem("name")}
        limit={SOUVENIR_NAME_MOST}
        disabled={busy}
        leave={leave("name")}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
      />
      {typed.kind === "frame" ? <Frames {...part} /> : null}
      <Recipients {...part} stages={stages} />
    </FormDrawer>
  );
}
