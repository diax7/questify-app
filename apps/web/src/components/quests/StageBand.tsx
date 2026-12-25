"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import styles from "#src/components/quests/quests.module.css";
import { headingOf } from "#src/components/quests/StagePicker.tsx";
import { SponsorBadge } from "#src/components/SponsorBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime } from "#src/lib/clock.ts";
import type { Translate } from "#src/lib/language.ts";
import {
  categoryRuleNotes,
  textFor,
  type CategoryRuleNote,
  type CategoryView,
} from "#src/lib/quests.ts";
import { PlaceLink } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** A rule of a stage in a few words. */
function ruleText(note: CategoryRuleNote, t: Translate, language: Language, zone: string): string {
  switch (note.kind) {
    case "inOrder":
      return t("quests.category.inOrder");
    case "opens":
      return t("quests.category.opens", {
        time: dayTime(new Date(note.at), Date.now(), zone, language),
      });
    case "unlockAfter":
      return t("quests.category.unlockAfter", { name: textFor(note.name, language) });
    case "bonus":
      return t("quests.category.bonus", { points: formatNumber(note.points, language) });
    case "resets":
      return t(
        note.refresh === "daily" ? "quests.category.resetsDaily" : "quests.category.resetsWeekly",
      );
    case "hidden":
      return t("quests.category.hidden");
  }
}

/** The way to one more quest at the end of this stage. */
function AddHere({
  language,
  name,
  add,
}: Readonly<{ language: Language; name: string; add: () => void }>) {
  const t = useTranslator(language);
  const label = t("quests.addQuest");
  return (
    <Button changes size="sm" aria-label={`${label}: ${name}`} onClick={add}>
      <Icon name="plus" />
      <span className={styles.addWord}>{label}</span>
    </Button>
  );
}

/** A stage of the trail: its number, its name, its rules, one more quest in it, and the rest in its menu. */
export function StageBand({
  language,
  stage,
  number,
  stages,
  bare,
  href,
  add,
  menu,
}: Readonly<{
  language: Language;
  stage: CategoryView;
  /** Its place on the trail, from 1. */
  number: number;
  stages: readonly CategoryView[];
  /** The page says already that there is no quest yet. */
  bare: boolean;
  /** Opens its settings; left out once nothing about it can change. */
  href: string | undefined;
  add: (() => void) | undefined;
  menu: MenuItems;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const name = textFor(stage.name, language);
  return (
    <li className={styles.stage}>
      <span aria-hidden="true" className={styles.number}>
        {formatNumber(number, language)}
      </span>
      <div className={styles.stageName}>
        <h2 id={headingOf(stage.id)} tabIndex={-1}>
          {href === undefined ? <bdi>{name}</bdi> : <PlaceLink href={href}>{name}</PlaceLink>}
        </h2>
        <div className={styles.rules}>
          {categoryRuleNotes(stage, stages).map((note) => (
            <Badge key={note.kind}>{ruleText(note, t, language, zone)}</Badge>
          ))}
          <SponsorBadge language={language} kind="category" targetId={stage.id} />
          {stage.quests.length > 0 || bare ? null : <Muted as="span">{t("quests.noQuests")}</Muted>}
        </div>
      </div>
      {add === undefined ? null : <AddHere language={language} name={name} add={add} />}
      <RowMenu language={language} title={name} items={menu} />
    </li>
  );
}
