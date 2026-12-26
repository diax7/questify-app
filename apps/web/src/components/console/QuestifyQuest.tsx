"use client";

import type { AdminQuest, AdminQuestify, Language } from "@questify/shared";
import { becomes } from "#src/components/console/Becomes.tsx";
import { InBoth, type Both } from "#src/components/console/InBoth.tsx";
import { InBothViews, QuestCard } from "#src/components/console/PlayerView.tsx";
import { Where } from "#src/components/console/QuestifyParts.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useQuestProblems } from "#src/components/console/use-quest-problems.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { NumberField } from "#src/components/NumberField.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import type { Change } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  QUESTIFY_API,
  goalOf,
  goesLive,
  isFixed,
  metricKey,
  metricsFor,
  newQuestDraft,
  questBodyOf,
  questDraftOf,
  questIn,
  questPatchOf,
  secondInterestsQuest,
  standingIn,
  targetFixed,
  withMetric,
  type Campaign,
  type Checked,
  type QuestDraft,
} from "#src/lib/console-questify.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import { translatorFor } from "#src/lib/language.ts";
import { questAction, questBecoming, questPhaseOf } from "#src/lib/questify-becoming.ts";
import { Muted } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup, Select, Switch } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

type Speaks = Readonly<{ language: Language }>;

/** A number as far as it is typed. */
const numberIn = (typed: string): number | null => (/^\d+$/.test(typed) ? Number(typed) : null);

const titleOf = ({ titleAr, titleEn }: QuestDraft): Both => ({ ar: titleAr, en: titleEn });

type Opened = Speaks &
  Readonly<{
    source: Source<AdminQuestify>;
    /** Null for a new one. */
    quest: AdminQuest | null;
    /** The campaign it belongs to; null for one that is always there. */
    campaign: Campaign | null;
    now: number;
    close: () => void;
    done: () => void;
  }>;

const firstDraft = ({ source, quest, campaign }: Opened): QuestDraft =>
  quest === null
    ? newQuestDraft((campaign ?? { quests: source.known.alwaysOn }).quests, campaign !== null)
    : questDraftOf(quest);

/** The call that saves a draft, or the fields that are wrong in it. */
function saveOf(draft: QuestDraft, { quest, campaign }: Opened): Checked<Change> {
  const checked = quest === null ? questBodyOf(draft, campaign?.id ?? null) : questPatchOf(draft);
  if (!checked.ok) {
    return checked;
  }
  const path = `${QUESTIFY_API}/quests`;
  const payload = checked.body;
  return {
    ok: true,
    body:
      quest === null
        ? { method: "POST", path, payload }
        : { method: "PUT", path: `${path}/${quest.id}`, payload },
  };
}

/** Whether a save would pay every player who chose interests once more. */
const paysAgain = (all: AdminQuestify, draft: QuestDraft, quest: AdminQuest | null): boolean =>
  secondInterestsQuest(all, draft, quest?.id ?? null);

/** What a quest's form, its button and its question say comes from this much of the answer. */
const madeFrom =
  (draft: QuestDraft, { quest, campaign }: Opened) =>
  (all: AdminQuestify) => [
    quest === null ? null : questIn(all, quest.id),
    campaign === null ? null : standingIn(all, campaign.id),
    paysAgain(all, draft, quest),
  ];

/** What is typed about a quest, what is wrong with it, and its save; one that shows it to players for good asks first. */
function useQuestForm(opened: Opened) {
  const { language, source, quest, campaign, done } = opened;
  const t = translatorFor(language);
  const { draft, put } = useDraft(opened, firstDraft);
  const { problems, mark, clear, own } = useQuestProblems(language);
  const { ask, dialog } = useConfirmation(language);
  const { busy, taken, save } = useSaving(language, done, own);
  const unchanged = useUnchanged(language);
  const send = (form: HTMLFormElement) => {
    const checked = saveOf(draft, opened);
    if (!checked.ok) {
      mark(checked.fields);
      focusFirst(form);
      return;
    }
    const go = async () => {
      const taking = await save(async () =>
        (await unchanged(source, madeFrom(draft, opened))) === null ? null : [checked.body],
      );
      if (taking === 0) {
        focusFirst(form);
      }
    };
    if (!goesLive(draft, quest, campaign)) {
      void go();
      return;
    }
    const again = paysAgain(source.known, draft, quest);
    ask({
      title: t("hq.questify.live.title", { name: textIn(titleOf(draft), language) }),
      body: t("hq.questify.live.body"),
      facts: again ? <Muted>{t("console.questify.secondInterests")}</Muted> : undefined,
      confirmLabel: t("hq.questify.live.go"),
      run: go,
    });
  };
  return {
    draft,
    problems,
    busy,
    dialog,
    unsaved: !taken && !sameValue(draft, firstDraft(opened)),
    change: (part: Partial<QuestDraft>) => {
      put({ ...draft, ...part });
      clear();
    },
    send,
  };
}

type Form = ReturnType<typeof useQuestForm>;

type Part = Speaks & Readonly<{ form: Form }>;

/** One of a quest's numbers, held as typed until the save checks it. */
function Amount({
  language,
  form: { draft, problems, busy, change },
  name,
}: Part & Readonly<{ name: "target" | "xp" | "position" }>) {
  const problem = problems[name];
  return (
    <NumberField
      label={translatorFor(language)(
        name === "position" ? "hq.questify.place" : `hq.questify.${name}`,
      )}
      value={draft[name]}
      invalid={problem !== undefined}
      {...(problem === undefined ? {} : { error: problem })}
      disabled={busy}
      change={(typed) => change({ [name]: typed })}
    />
  );
}

/** What the quest counts, and how much of it: a choice until it can pay, then only said. */
function Goal({ language, quest, campaign, form }: Part & Pick<Opened, "quest" | "campaign">) {
  const t = translatorFor(language);
  const { draft, problems, busy, change } = form;
  const label = t("console.questify.field.metric");
  if (quest !== null && isFixed(quest, campaign)) {
    return <Fixed label={label}>{goalOf(quest, language)}</Fixed>;
  }
  const metrics = metricsFor(campaign?.id ?? null);
  return (
    <FieldGroup layout="columns">
      <Field label={label} error={problems.metric}>
        <Select
          value={draft.metric}
          disabled={busy}
          onChange={(chose) => {
            const metric = metrics.find((one) => one === chose.target.value);
            change(metric === undefined ? {} : withMetric(draft, metric));
          }}
        >
          {metrics.map((metric) => (
            <option key={metric} value={metric}>
              {t(metricKey(metric))}
            </option>
          ))}
        </Select>
      </Field>
      {targetFixed(draft) ? null : <Amount language={language} form={form} name="target" />}
    </FieldGroup>
  );
}

/**
 * A quest in its drawer: where it belongs and stands, on top as players see it while it is written, then what it counts,
 * says and pays, and over the button what a save changes for whom.
 */
export function QuestDrawer(props: Opened) {
  const { language, quest, campaign, close } = props;
  const t = translatorFor(language);
  const form = useQuestForm(props);
  const { draft, problems, busy, unsaved, change, send, dialog } = form;
  const title = titleOf(draft);
  return (
    <>
      <FormDrawer
        language={language}
        title={t(quest === null ? "console.questify.newQuest" : "console.questify.editQuest")}
        state={
          <Where
            language={language}
            campaign={campaign}
            phase={quest === null ? null : questPhaseOf(quest, props)}
          />
        }
        action={t(questAction(draft, quest, props))}
        outcome={becomes(language, questBecoming(quest, draft, props, language))}
        busy={busy}
        unsaved={unsaved}
        close={close}
        send={send}
        before={
          <InBothViews
            language={language}
            view={(code) => (
              <QuestCard
                language={code}
                metric={draft.metric}
                title={title}
                target={numberIn(draft.target)}
                xp={numberIn(draft.xp)}
              />
            )}
          />
        }
      >
        <Goal language={language} quest={quest} campaign={campaign} form={form} />
        <InBoth
          language={language}
          labels={{
            ar: t("console.questify.field.titleAr"),
            en: t("console.questify.field.titleEn"),
          }}
          value={title}
          errors={problems}
          limit={80}
          busy={busy}
          change={({ ar, en }) => change({ titleAr: ar, titleEn: en })}
        />
        <FieldGroup layout="columns">
          <Amount language={language} form={form} name="xp" />
          <Amount language={language} form={form} name="position" />
        </FieldGroup>
        {quest?.status === "active" ? null : (
          <Switch
            label={t("hq.questify.shown")}
            checked={draft.status === "active"}
            disabled={busy}
            onChange={(turned) => change({ status: turned.target.checked ? "active" : "draft" })}
          />
        )}
      </FormDrawer>
      {dialog}
    </>
  );
}
