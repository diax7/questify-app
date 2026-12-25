"use client";

import type { Language, MessageKey, OrganizerFeatureRow } from "@questify/shared";
import { useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  OVERRIDE_CHOICES,
  bodyOf,
  choiceOf,
  organizerFeaturePath,
  organizerFeaturesPath,
  readOrganizerFeatures,
  shownChoice,
  switchesOff,
  type OverrideChoice,
  type PendingChoice,
} from "#src/lib/console-organizer-features.ts";
import { nameKeyOf } from "#src/lib/console-switches.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

const CHOICE_KEYS = {
  platform: "console.organizer.features.platform",
  off: "console.organizer.features.off",
  on: "console.organizer.features.on",
} as const satisfies Record<OverrideChoice, MessageKey>;

function featureName(key: string, language: Language): string {
  const words = nameKeyOf("feature", key);
  return words === undefined ? key : translatorFor(language)(words);
}

function Feature({
  language,
  row,
  name,
  shown,
  busy,
  choose,
}: Readonly<{
  language: Language;
  row: OrganizerFeatureRow;
  name: string;
  shown: OverrideChoice;
  busy: boolean;
  choose: (choice: OverrideChoice) => void;
}>) {
  const t = translatorFor(language);
  return (
    <ListRow
      language={language}
      title={name}
      state={
        row.override === null ? undefined : (
          <Badge tone={row.effective ? "info" : "danger"}>
            {t(
              row.effective
                ? "console.organizer.features.nowOn"
                : "console.organizer.features.nowOff",
            )}
          </Badge>
        )
      }
      facts={[
        t(
          row.platformEnabled
            ? "console.organizer.features.platformOn"
            : "console.organizer.features.platformOff",
        ),
      ]}
      action={
        <Select
          aria-label={t("console.organizer.features.for", { name })}
          value={shown}
          disabled={busy}
          onChange={(chosen) => choose(chosen.target.value as OverrideChoice)}
        >
          {OVERRIDE_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {t(CHOICE_KEYS[choice])}
            </option>
          ))}
        </Select>
      }
    />
  );
}

/**
 * One organizer's feature overrides (T-711, FR-1826): for each feature an override can act on, the platform's switch and
 * Questify's choice for this organizer. A choice saves at once, with the way back in the message, and one that takes the
 * feature from players asks first. The list is read again then, so the page shows what the database holds now; until that
 * answers, the select just used shows the value chosen.
 */
export function OrganizerFeatures({
  language,
  organizer,
}: Readonly<{ language: Language; organizer: Readonly<{ id: string; name: string }> }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(organizerFeaturesPath(organizer.id), readOrganizerFeatures);
  const { busy, change } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const [pending, setPending] = useState<PendingChoice | null>(null);
  const save = async (
    row: OrganizerFeatureRow,
    choice: OverrideChoice,
    undo?: () => void,
  ): Promise<void> => {
    const body = bodyOf(choice);
    const path = organizerFeaturePath(organizer.id, row.key);
    const mine = { key: row.key, choice };
    setPending(mine);
    const saved = await change(
      body === null ? { method: "DELETE", path } : { method: "PUT", path, payload: body },
      t("hq.fact", { name: featureName(row.key, language), value: t(CHOICE_KEYS[choice]) }),
      undo,
    );
    if (saved !== null) {
      await read.refresh();
    }
    // Another choice may have been made while the list was read.
    setPending((now) => (now === mine ? null : now));
  };
  const choose = (row: OrganizerFeatureRow, choice: OverrideChoice) => {
    const go = () => save(row, choice, () => void save(row, choiceOf(row.override)));
    if (!switchesOff(row, choice)) {
      void go();
      return;
    }
    const name = featureName(row.key, language);
    ask({
      title: t("hq.organizer.off.title", { name, organizer: isolate(organizer.name) }),
      body: t("hq.organizer.off.body"),
      confirmLabel: t("hq.settings.off.go"),
      tone: "danger",
      run: go,
    });
  };
  return (
    <>
      <Answer language={language} read={read}>
        {({ features }) => (
          <List label={t("console.organizer.features")}>
            {features.map((row) => (
              <Feature
                key={row.key}
                language={language}
                row={row}
                name={featureName(row.key, language)}
                shown={shownChoice(row, pending)}
                busy={busy}
                choose={(choice) => choose(row, choice)}
              />
            ))}
          </List>
        )}
      </Answer>
      {dialog}
    </>
  );
}
