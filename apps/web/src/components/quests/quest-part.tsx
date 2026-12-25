"use client";

import type { ReactNode } from "react";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import type { QuestForm } from "#src/components/quests/use-quest-form.ts";
import type { Config } from "#src/lib/quest-config.ts";
import type { QuestField } from "#src/lib/quest-problems.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { Field } from "#src/ui/Field.tsx";

/** What the event and the platform let a quest do. */
export type Around = Readonly<{
  stages: readonly CategoryView[];
  /** A quest may ask players for a photo. */
  photos: boolean;
  /** The platform lets quests check in at a spot (ruling R16). */
  locationOn: boolean;
  featureOn: (feature: string) => boolean;
}>;

/** What every part of the quest form takes. */
export type QuestPart = Readonly<{ place: Place; form: QuestForm; busy: boolean; around: Around }>;

/** A number of the config; `NaN` for a box that stands empty. */
export const numberIn = (config: Config, key: string): number =>
  typeof config[key] === "number" ? config[key] : Number.NaN;

/** A whole number of the quest, with what is wrong with it under it. */
export function QuestNumber({
  part: { form, busy },
  field,
  label,
  info,
  value,
  placeholder,
  disabled = false,
  change,
}: Readonly<{
  part: QuestPart;
  field: QuestField;
  label: string;
  info?: ReactNode;
  value: number;
  placeholder?: string;
  disabled?: boolean;
  change: (value: number) => void;
}>) {
  return (
    <Field label={label} info={info} error={form.problem(field, Number.isNaN(value))}>
      <NumberBox
        value={value}
        placeholder={placeholder}
        disabled={busy || disabled}
        onBlur={form.checked.leave(field)}
        change={change}
      />
    </Field>
  );
}
