"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  ABILITIES,
  abilityKey,
  samePermissions,
  withAbility,
  type OperatorView,
  type Permissions,
  type Station,
} from "#src/lib/operators.ts";
import { Checkbox, FieldGroup, Form } from "#src/ui/Field.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { BulletList } from "#src/ui/Section.tsx";

type About = Readonly<{
  language: Language;
  operator: OperatorView;
  /** The quests that are done by an operator's scan; null until they were read. */
  stations: readonly Station[] | null;
}>;

/**
 * What a limit names that is no station any more: it lets the operator scan nothing, and it holds until the owner lifts it.
 * Nothing is said before the list was read.
 */
const goneFrom = (questIds: readonly string[], stations: readonly Station[] | null) =>
  stations === null ? [] : questIds.filter((id) => !stations.some((station) => station.id === id));

/**
 * Every quest, or only some: choosing one leaves the others out, and "Every quest" takes the choice back. What was saved and
 * is gone since stands as one line, "Removed", until the choice is saved without it.
 */
function QuestChoice({
  language,
  stations,
  saved,
  chosen,
  change,
}: Readonly<{
  language: Language;
  stations: readonly Station[] | null;
  saved: readonly string[];
  chosen: readonly string[];
  change: (questIds: readonly string[]) => void;
}>) {
  const t = useTranslator(language);
  const gone = goneFrom(saved, stations);
  const without = (ids: readonly string[]) => chosen.filter((id) => !ids.includes(id));
  return (stations ?? []).length === 0 && saved.length === 0 ? null : (
    <FieldGroup legend={t("operators.quests")} layout="choices">
      <Checkbox
        checked={chosen.length === 0}
        onChange={() => change([])}
        label={t("operators.allQuests")}
      />
      {gone.length === 0 ? null : (
        <Checkbox
          checked={gone.some((id) => chosen.includes(id))}
          onChange={({ target }) =>
            change(target.checked ? [...without(gone), ...gone] : without(gone))
          }
          label={t("players.status.removed")}
        />
      )}
      {stations?.map(({ id, title }) => (
        <Checkbox
          key={id}
          checked={chosen.includes(id)}
          onChange={({ target }) => change(target.checked ? [...chosen, id] : without([id]))}
          label={<bdi>{title}</bdi>}
        />
      ))}
    </FieldGroup>
  );
}

/**
 * What an operator may do (FR-908): the seven permissions, whether they may also play, and the quests they may scan. The
 * owner's form; it is saved with the bar, and what was saved stands here until the drawer closes.
 */
export function PermissionsForm({
  language,
  api,
  operator,
  stations,
}: About & Readonly<{ api: string }>) {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const [kept, setKept] = useState<Permissions>(operator);
  const [draft, setDraft] = useState<Permissions>(operator);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const edit = (part: Partial<Permissions>) => setDraft((before) => ({ ...before, ...part }));
  const save = async () => {
    const { abilities, canPlay, questIds } = draft;
    const payload = { abilities, canPlay, questIds };
    if ((await change({ method: "PUT", path: `/operators/${operator.id}`, payload })) !== null) {
      setKept(payload);
      setSavedAt(new Date());
    }
  };
  return (
    <Form
      onSubmit={(sent) => {
        sent.preventDefault();
        void save();
      }}
    >
      <FieldGroup legend={t("operators.abilities")} layout="choices" disabled={busy}>
        {ABILITIES.map((ability) => (
          <Checkbox
            key={ability}
            checked={draft.abilities.includes(ability)}
            onChange={({ target }) =>
              edit({ abilities: withAbility(draft.abilities, ability, target.checked) })
            }
            label={t(abilityKey(ability))}
          />
        ))}
        <Checkbox
          checked={draft.canPlay}
          onChange={({ target }) => edit({ canPlay: target.checked })}
          label={t("operators.canPlay")}
        />
      </FieldGroup>
      <QuestChoice
        language={language}
        stations={stations}
        saved={kept.questIds}
        chosen={draft.questIds}
        change={(questIds) => edit({ questIds })}
      />
      <SaveBar
        language={language}
        unsaved={!samePermissions(draft, kept)}
        saving={busy}
        savedAt={savedAt}
        discard={() => setDraft(kept)}
      />
    </Form>
  );
}

/** The same for an editor, who only reads it. */
export function PermissionsRead({ language, operator, stations }: About) {
  const t = useTranslator(language);
  const { abilities, canPlay, questIds } = operator;
  const limited = (stations ?? []).filter(({ id }) => questIds.includes(id));
  return (
    <>
      <DrawerPart title={t("operators.abilities")}>
        <BulletList>
          {ABILITIES.filter((ability) => abilities.includes(ability)).map((ability) => (
            <li key={ability}>{t(abilityKey(ability))}</li>
          ))}
          {canPlay ? <li>{t("operators.canPlay")}</li> : null}
        </BulletList>
      </DrawerPart>
      <DrawerPart title={t("operators.quests")}>
        <BulletList>
          {questIds.length === 0 ? <li>{t("operators.allQuests")}</li> : null}
          {limited.map(({ id, title }) => (
            <li key={id}>
              <bdi>{title}</bdi>
            </li>
          ))}
          {goneFrom(questIds, stations).length === 0 ? null : (
            <li>{t("players.status.removed")}</li>
          )}
        </BulletList>
      </DrawerPart>
    </>
  );
}
