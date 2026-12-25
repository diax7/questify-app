"use client";

import {
  SPONSOR_TAG_KINDS,
  type Language,
  type MessageKey,
  type SponsorTagKind,
  type TeamSponsor,
} from "@questify/shared";
import type { SponsorForm } from "#src/components/sponsors/use-sponsor-form.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { givenOf, heldElsewhere, type Given } from "#src/lib/sponsor-form.ts";
import { sponsorName, type TagChoices } from "#src/lib/sponsors.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, FieldGroup, InlineControls, Select } from "#src/ui/Field.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Each kind by the picture and the name its own page has in the menu. */
const KINDS: Readonly<Record<SponsorTagKind, Readonly<{ icon: IconName; name: MessageKey }>>> = {
  quest: { icon: "compass", name: "sponsors.tags.quests" },
  category: { icon: "flag", name: "sponsors.tags.categories" },
  reward: { icon: "gift", name: "sponsors.tags.rewards" },
  souvenir: { icon: "award", name: "sponsors.tags.souvenirs" },
};

type Item = Readonly<{ given: Given; kind: SponsorTagKind; label: string }>;

const itemsOf = (choices: TagChoices): readonly Item[] =>
  SPONSOR_TAG_KINDS.flatMap((kind) =>
    choices[kind].map(({ id, label }) => ({ given: givenOf(kind, id), kind, label })),
  );

/**
 * Everything of the event that is still to give, under the name of its kind, and the button that gives it. What is chosen
 * is saved without that button too.
 */
function Give({
  language,
  items,
  nowWith,
  busy,
  form: { picked, pick, add },
}: Readonly<{
  language: Language;
  items: readonly Item[];
  nowWith: (given: Given) => string | null;
  busy: boolean;
  form: SponsorForm;
}>) {
  const t = useTranslator(language);
  const itemAt = (value: string): Given | null =>
    items.find(({ given }) => given === value)?.given ?? null;
  const kinds = SPONSOR_TAG_KINDS.filter((kind) => items.some((item) => item.kind === kind));
  return (
    <Field label={t("program.sponsor.give")}>
      <InlineControls>
        <Select
          value={picked ?? ""}
          disabled={busy || items.length === 0}
          onChange={({ target }) => pick(itemAt(target.value))}
        >
          <option value="">
            {items.length === 0 ? t("sponsors.tags.none") : t("maps.pin.questNone")}
          </option>
          {kinds.map((kind) => (
            <optgroup key={kind} label={t(KINDS[kind].name)}>
              {items
                .filter((item) => item.kind === kind)
                .map(({ given, label }) => {
                  const holder = nowWith(given);
                  return (
                    <option key={given} value={given}>
                      {holder === null ? label : `${label} (${holder})`}
                    </option>
                  );
                })}
            </optgroup>
          ))}
        </Select>
        <Button disabled={busy || picked === null} onClick={add}>
          {t("studio.row.add")}
        </Button>
      </InlineControls>
    </Field>
  );
}

/**
 * What of the event this sponsor presents: its quests, stages, rewards and souvenirs. Each has one sponsor, so what
 * another one has now is named with it, and comes over when this form is saved.
 */
export function Presents({
  language,
  form,
  choices,
  sponsors,
  busy,
}: Readonly<{
  language: Language;
  form: SponsorForm;
  choices: TagChoices;
  sponsors: readonly TeamSponsor[];
  busy: boolean;
}>) {
  const t = useTranslator(language);
  const { presents, id, set } = form;
  const items = itemsOf(choices);
  const nowWith = (given: Given): string | null => {
    const holder = heldElsewhere(sponsors, given, id);
    return holder === undefined
      ? null
      : t("sponsors.tags.current", { sponsor: sponsorName(holder, language) });
  };
  const listed = presents.flatMap((given) => items.find((item) => item.given === given) ?? []);
  return (
    <FieldGroup legend={t("program.sponsor.presents")}>
      {listed.length === 0 ? null : (
        <List flat label={t("program.sponsor.presents")}>
          {listed.map(({ given, kind, label }) => (
            <ListRow
              key={given}
              language={language}
              icon={KINDS[kind].icon}
              title={label}
              facts={[nowWith(given)]}
              tight
              action={
                <IconButton
                  icon="close"
                  label={t("program.sponsor.take", { name: label })}
                  disabled={busy}
                  onClick={() => set({ presents: presents.filter((one) => one !== given) })}
                />
              }
            />
          ))}
        </List>
      )}
      <Give
        language={language}
        items={items.filter(({ given }) => !presents.includes(given))}
        nowWith={nowWith}
        busy={busy}
        form={form}
      />
    </FieldGroup>
  );
}
