"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { becomes } from "#src/components/console/Becomes.tsx";
import { InBoth } from "#src/components/console/InBoth.tsx";
import { Phase, SeasonViews, windowOf } from "#src/components/console/QuestifyParts.tsx";
import { useQuestProblems } from "#src/components/console/use-quest-problems.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  BLANK_CAMPAIGN,
  QUESTIFY_API,
  campaignBodyOf,
  campaignDraftOf,
  phaseOf,
  saudiStamp,
  stampOf,
  type Campaign,
  type CampaignDraft,
} from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";
import { campaignAction, campaignBecoming } from "#src/lib/questify-becoming.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";

type Opened = Readonly<{
  language: Language;
  /** Null for a new one. */
  campaign: Campaign | null;
  now: number;
  close: () => void;
  done: () => void;
}>;

/** What is typed about a campaign, what is wrong with it, and its save. */
function useCampaignForm({ language, campaign, done }: Opened) {
  const [first] = useState(() => (campaign === null ? BLANK_CAMPAIGN : campaignDraftOf(campaign)));
  const [draft, setDraft] = useState(first);
  const { problems, mark, clear, own } = useQuestProblems(language);
  const { busy, taken, save } = useSaving(language, done, own);
  const send = async (form: HTMLFormElement) => {
    const checked = campaignBodyOf(draft);
    if (!checked.ok) {
      mark(checked.fields);
      focusFirst(form);
      return;
    }
    const path = `${QUESTIFY_API}/campaigns`;
    const taking = await save([
      campaign === null
        ? { method: "POST", path, payload: checked.body }
        : { method: "PUT", path: `${path}/${campaign.id}`, payload: checked.body },
    ]);
    if (taking === 0) {
      focusFirst(form);
    }
  };
  return {
    draft,
    problems,
    busy,
    unsaved: !taken && JSON.stringify(draft) !== JSON.stringify(first),
    change: (part: Partial<CampaignDraft>) => {
      setDraft({ ...draft, ...part });
      clear();
    },
    send,
  };
}

/**
 * A campaign in its drawer: on top its whole heading as it stands over its quests, then its name in both languages, and
 * when it runs, in Saudi time. One that players have already began when it began.
 */
export function CampaignDrawer(props: Opened) {
  const { language, campaign, now, close } = props;
  const t = translatorFor(language);
  const { draft, problems, busy, unsaved, change, send } = useCampaignForm(props);
  const phase = campaign === null ? "draft" : phaseOf(campaign, now);
  const name = { ar: draft.nameAr, en: draft.nameEn };
  const time = (at: "startsAt" | "endsAt") => (
    <Field label={t(`hq.questify.${at}`)} error={problems[at]}>
      <DateTimeInput
        language={language}
        value={draft[at]}
        readOnly={busy}
        onChange={(chose) => change({ [at]: chose.target.value })}
      />
    </Field>
  );
  return (
    <FormDrawer
      language={language}
      title={t(
        campaign === null ? "console.questify.newCampaign" : "console.questify.editCampaign",
      )}
      state={campaign === null ? undefined : <Phase language={language} phase={phase} />}
      action={t(campaignAction(campaign, now))}
      outcome={becomes(language, campaignBecoming(campaign, draft, now, language))}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={(form) => void send(form)}
      before={
        <SeasonViews
          language={language}
          name={name}
          phase={phase}
          runs={(code) =>
            draft.startsAt === "" || draft.endsAt === "" ? null : (
              <Muted>{windowOf(draft, code, stampOf)}</Muted>
            )
          }
        />
      }
    >
      <InBoth
        language={language}
        labels={{ ar: t("console.questify.field.nameAr"), en: t("console.questify.field.nameEn") }}
        value={name}
        errors={problems}
        limit={80}
        grows
        busy={busy}
        change={({ ar, en }) => change({ nameAr: ar, nameEn: en })}
      />
      <FieldGroup layout="columns">
        {phase === "running" && campaign !== null ? (
          <Fixed label={t("hq.questify.startsAt")}>{saudiStamp(campaign.startsAt, language)}</Fixed>
        ) : (
          time("startsAt")
        )}
        {time("endsAt")}
      </FieldGroup>
    </FormDrawer>
  );
}
