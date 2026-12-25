"use client";

import { QUEST_TYPE_SWITCHES, type Language, type QuestType } from "@questify/shared";
import { useEffect, useId, useRef } from "react";
import styles from "#src/components/quests/form.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { QUEST_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { KIND_NAMES, KIND_NOTES, kindsByFamily, type Family } from "#src/lib/quest-families.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Button } from "#src/ui/Button.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Titled } from "#src/ui/Titled.tsx";

type Choosing = Readonly<{
  language: Language;
  /** The kind that is chosen already, when somebody changes their mind. */
  current: QuestType | null;
  featureOn: (feature: string) => boolean;
  choose: (kind: QuestType) => void;
}>;

/** One kind as a card: its picture and its name. */
function KindCard({
  language,
  current,
  featureOn,
  choose,
  kind,
}: Choosing & Readonly<{ kind: QuestType }>) {
  const t = useTranslator(language);
  const chosen = kind === current;
  const card = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (chosen) {
      card.current?.focus();
    }
    // Only when the cards appear.
  }, []);
  const feature = QUEST_TYPE_SWITCHES[kind];
  return (
    <button
      ref={card}
      type="button"
      className={styles.kind}
      aria-pressed={current === null ? undefined : chosen}
      onClick={() => choose(kind)}
    >
      <img src={WEB_ART[QUEST_ART[kind]]} alt="" width={76} height={76} />
      <span>{t(KIND_NAMES[kind])}</span>
      {feature === undefined || featureOn(feature) ? null : (
        <Badge tone="warning">{t("editors.lacks.off")}</Badge>
      )}
    </button>
  );
}

function FamilyPart({
  family,
  kinds,
  ...choosing
}: Choosing & Readonly<{ family: Family; kinds: readonly QuestType[] }>) {
  const t = useTranslator(choosing.language);
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.family}>
      <h3 id={id}>{t(`editors.family.${family}`)}</h3>
      <div className={styles.kinds}>
        {kinds.map((kind) => (
          <KindCard key={kind} {...choosing} kind={kind} />
        ))}
      </div>
    </section>
  );
}

/** Every kind a quest can be, in four families by what a player does (OD-30). One press chooses. */
export function KindPicker({
  locationOn,
  ...choosing
}: Choosing &
  Readonly<{
    /** The platform lets quests check in at a spot (ruling R16). */
    locationOn: boolean;
  }>) {
  return (
    <div className={styles.families}>
      {kindsByFamily(locationOn).map(({ family, kinds }) => (
        <FamilyPart key={family} {...choosing} family={family} kinds={kinds} />
      ))}
    </div>
  );
}

/** What kind of quest the form is about, over its fields; a new one can still become another. */
export function KindHead({
  language,
  kind,
  disabled,
  change,
}: Readonly<{
  language: Language;
  kind: QuestType;
  disabled: boolean;
  /** Left out once the quest is saved: its kind stays. */
  change: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const note = KIND_NOTES[kind];
  return (
    <div className={styles.kindHead}>
      <img src={WEB_ART[QUEST_ART[kind]]} alt="" width={52} height={52} />
      <div>
        <Titled info={note && infoTip(t, note)} title={t(KIND_NAMES[kind])}>
          <strong>{t(KIND_NAMES[kind])}</strong>
        </Titled>
      </div>
      {change === undefined ? null : (
        <Button size="sm" disabled={disabled} onClick={change}>
          {t("editors.quest.changeKind")}
        </Button>
      )}
    </div>
  );
}
