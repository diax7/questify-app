import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import type { Both } from "#src/components/console/InBoth.tsx";
import { InBothViews, Name } from "#src/components/console/PlayerView.tsx";
import styles from "#src/components/console/questify.module.css";
import { textIn } from "#src/lib/console-daily.ts";
import type { Campaign, CampaignPhase } from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";
import { publishing } from "#src/lib/questify-becoming.ts";
import { Badge, Muted } from "#src/ui/Feedback.tsx";

type Speaks = Readonly<{ language: Language }>;

const PHASES = {
  draft: { tone: "neutral", label: "console.questify.campaignStatus.draft" },
  upcoming: { tone: "info", label: "hq.questify.upcoming" },
  running: { tone: "success", label: "hq.questify.running" },
  ended: { tone: "neutral", label: "hq.questify.ended" },
  retired: { tone: "neutral", label: "console.questify.campaignStatus.retired" },
} as const satisfies Record<CampaignPhase, object>;

/** Where a campaign or a quest stands for players. */
export function Phase({ language, phase }: Speaks & Readonly<{ phase: CampaignPhase }>) {
  const { tone, label } = PHASES[phase];
  return <Badge tone={tone}>{translatorFor(language)(label)}</Badge>;
}

export const nameOf = ({ name }: Campaign, language: Language): string => textIn(name, language);

/** When a campaign runs, from its start to its end; `moment` says how a time is written. */
export const windowOf = <T,>(
  { startsAt, endsAt }: Readonly<{ startsAt: T; endsAt: T }>,
  language: Language,
  moment: (at: T, language: Language) => string,
): string =>
  translatorFor(language)("console.questify.window", {
    from: moment(startsAt, language),
    to: moment(endsAt, language),
  });

/** What publishing a campaign brings: how many quests and from when, and which drafts stay behind. */
export function Goes({ language, campaign }: Speaks & Readonly<{ campaign: Campaign }>) {
  const { goes, held } = publishing(campaign, language);
  return (
    <>
      <p>
        <strong>{goes}</strong>
      </p>
      {held === undefined ? null : <Muted>{held}</Muted>}
    </>
  );
}

/** The head of a quest's drawer: the campaign it belongs to and where the quest stands; a new one stands nowhere yet. */
export function Where({
  language,
  campaign,
  phase,
}: Speaks & Readonly<{ campaign: Campaign | null; phase: CampaignPhase | null }>) {
  return (
    <>
      <span className={styles.where}>
        <bdi>
          {campaign === null
            ? translatorFor(language)("console.questify.alwaysOn")
            : nameOf(campaign, language)}
        </bdi>
      </span>
      {phase === null ? null : <Phase language={language} phase={phase} />}
    </>
  );
}

/** A campaign's whole heading in both languages while it is written: its name, where it stands, and when it runs. */
export function SeasonViews({
  language,
  name,
  phase,
  runs,
}: Speaks &
  Readonly<{
    name: Both;
    phase: CampaignPhase;
    /** Nothing while one of its two times is open. */
    runs: (language: Language) => ReactNode;
  }>) {
  return (
    <InBothViews
      language={language}
      label={translatorFor(language)("terms.preview")}
      wide
      view={(code) => (
        <div className={styles.season}>
          <Name>{textIn(name, code)}</Name>
          <Phase language={code} phase={phase} />
          {runs(code)}
        </div>
      )}
    />
  );
}
