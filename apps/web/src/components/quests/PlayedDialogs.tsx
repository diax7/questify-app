"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { ChoiceDialog } from "#src/components/quests/ChoiceDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { PointsImpact } from "#src/lib/points-impact.ts";
import { FieldGroup, Radio } from "#src/ui/Field.tsx";

type Asked = Readonly<{
  language: Language;
  /** The quest's name. */
  name: string;
  impact: PointsImpact;
  busy: boolean;
  cancel: () => void;
}>;

/**
 * New points for a quest that players have completed (FR-411, FR-413): how many it reaches, and whether what was earned
 * already follows. A kind that pays its own amounts leaves no choice (Q-354).
 */
export function PointsDialog({
  language,
  name,
  impact,
  busy,
  cancel,
  confirm,
}: Asked & Readonly<{ confirm: (apply: "future" | "past") => void }>) {
  const t = useTranslator(language);
  const [choice, setChoice] = useState<"future" | "past" | null>(impact.eligible ? null : "future");
  const number = (value: number) => formatNumber(value, language);
  const { completions, players, raise, lower, clamped, prizesHanded } = impact;
  const past = choice === "past";
  return (
    <ChoiceDialog
      language={language}
      title={t("quests.points.title", { title: name })}
      busy={busy}
      cancel={cancel}
      label={t("quests.points.save")}
      confirm={choice === null ? undefined : () => confirm(choice)}
    >
      <p>
        {t("quests.points.reach", { completions: number(completions), players: number(players) })}
      </p>
      {impact.eligible ? (
        <FieldGroup legend={t("quests.points.choose")} layout="choices">
          <Radio
            label={t("quests.points.future")}
            name="apply"
            checked={choice === "future"}
            onChange={() => setChoice("future")}
          />
          <Radio
            label={t("quests.points.past", { raise: number(raise), lower: number(lower) })}
            name="apply"
            checked={past}
            onChange={() => setChoice("past")}
          />
        </FieldGroup>
      ) : (
        <p>{t("quests.points.ownAmounts")}</p>
      )}
      {past && clamped > 0 ? <p>{t("quests.points.clamped", { count: number(clamped) })}</p> : null}
      {past && prizesHanded > 0 ? <p>{t("quests.points.prizes")}</p> : null}
    </ChoiceDialog>
  );
}

/** Deleting a quest that players have completed (FR-412): their points stay, or go with it. */
export function PlayedDeleteDialog({
  language,
  name,
  impact,
  busy,
  cancel,
  confirm,
}: Asked & Readonly<{ confirm: (points: "keep" | "remove") => void }>) {
  const t = useTranslator(language);
  const [choice, setChoice] = useState<"keep" | "remove" | null>(null);
  const number = (value: number) => formatNumber(value, language);
  return (
    <ChoiceDialog
      language={language}
      title={t("quests.deleteTitle")}
      busy={busy}
      cancel={cancel}
      label={t("quests.delete")}
      danger
      confirm={choice === null ? undefined : () => confirm(choice)}
    >
      <FieldGroup
        legend={t("quests.deletePlayed.legend", {
          name,
          completions: number(impact.completions),
          players: number(impact.players),
        })}
        layout="choices"
      >
        {(["keep", "remove"] as const).map((points) => (
          <Radio
            key={points}
            label={t(`quests.deletePlayed.${points}`)}
            name="points"
            checked={choice === points}
            onChange={() => setChoice(points)}
          />
        ))}
      </FieldGroup>
    </ChoiceDialog>
  );
}
